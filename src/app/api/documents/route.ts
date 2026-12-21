import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { PermissionAction } from "@/lib/db-types";
import { connectDB } from "@/lib/mongodb";
import {
  DeliveryMethod,
  DocumentAttachmentModel,
  DocumentMovementLogModel,
  DocumentRegisterType,
  DocumentStatus,
  InwardDocumentModel,
  OutwardDocumentModel,
} from "@/models/document-models";
import { requireApiPermission } from "@/lib/auth-guards";
import {
  generateNextDocumentCode,
  getStartOfToday,
  resolveDocumentRelations,
  saveDocumentUploadFile,
  syncOverdueInwardDocuments,
} from "@/lib/document-helpers";
import { logActivity } from "@/lib/activity-logger";

const inwardCreateSchema = z.object({
  registerType: z.literal("INWARD"),
  clientId: z.string().trim().min(1, "Client is required"),
  documentTitle: z.string().trim().max(200).optional().nullable(),
  documentType: z.string().trim().max(500).optional().nullable(),
  documentTypes: z.array(z.string().trim().min(1).max(120)).optional(),
  serviceId: z.string().trim().optional().nullable(),
  taskId: z.string().trim().optional().nullable(),
  receivedDate: z.string().min(1, "Received date is required"),
  receivedById: z.string().trim().min(1, "Received by is required"),
  isReturnable: z.boolean().default(false),
  expectedReturnDate: z.string().optional().nullable(),
  status: z.enum(["WITH_US", "PENDING"]).optional(),
  remarks: z.string().trim().max(1000).optional().nullable(),
});

const outwardCreateSchema = z.object({
  registerType: z.literal("OUTWARD"),
  inwardDocumentId: z.string().trim().optional().nullable(),
  clientId: z.string().trim().min(1, "Client is required"),
  documentTitle: z.string().trim().max(200).optional().nullable(),
  documentType: z.string().trim().min(1, "Document type is required").max(120),
  serviceId: z.string().trim().optional().nullable(),
  taskId: z.string().trim().optional().nullable(),
  deliveryDate: z.string().min(1, "Delivery date is required"),
  deliveryMethod: z
    .enum(["HAND_DELIVERY", "COURIER", "SPEED_POST", "REGISTERED_POST", "EMAIL_DIGITAL", "OTHER"])
    .default(DeliveryMethod.HAND_DELIVERY),
  deliveredById: z.string().trim().min(1, "Delivered by is required"),
  acknowledgementText: z.string().trim().max(500).optional().nullable(),
  remarks: z.string().trim().max(1000).optional().nullable(),
});

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "DOCUMENT_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const firmId = user.firmId!;
  try {
    await connectDB();
    await syncOverdueInwardDocuments(firmId);

    const { searchParams } = new URL(req.url);
    const search = (searchParams.get("search") || "").trim();
    const clientId = searchParams.get("clientId") || "";
    const status = searchParams.get("status") || "";
    const dateFrom = searchParams.get("dateFrom") || "";
    const dateTo = searchParams.get("dateTo") || "";

    const inwardQuery: Record<string, unknown> = { firmId };
    const outwardQuery: Record<string, unknown> = { firmId };

    if (clientId) {
      inwardQuery.clientId = clientId;
      outwardQuery.clientId = clientId;
    }

    if (status && Object.values(DocumentStatus).includes(status as DocumentStatus)) {
      inwardQuery.status = status;
    }

    if (dateFrom || dateTo) {
      const dateFilter: Record<string, Date> = {};
      if (dateFrom) dateFilter.$gte = new Date(dateFrom);
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        dateFilter.$lte = end;
      }
      inwardQuery.receivedDate = dateFilter;
      outwardQuery.deliveryDate = dateFilter;
    }

    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      inwardQuery.$or = [
        { registerNo: regex },
        { documentTitle: regex },
        { documentType: regex },
        { clientName: regex },
        { receivedByName: regex },
      ];
      outwardQuery.$or = [
        { outwardNo: regex },
        { documentTitle: regex },
        { documentType: regex },
        { clientName: regex },
        { deliveredByName: regex },
        { acknowledgementText: regex },
      ];
    }

    const [
      inwardCount,
      outwardCount,
      pendingReturnsCount,
      overdueCount,
      inwardDocs,
      outwardDocs,
      returnableOpenDocs,
    ] = await Promise.all([
      InwardDocumentModel.countDocuments({ firmId }),
      OutwardDocumentModel.countDocuments({ firmId }),
      InwardDocumentModel.countDocuments({
        firmId,
        isReturnable: true,
        status: { $in: [DocumentStatus.WITH_US, DocumentStatus.PENDING, DocumentStatus.OVERDUE] },
      }),
      InwardDocumentModel.countDocuments({ firmId, status: DocumentStatus.OVERDUE }),
      InwardDocumentModel.find(inwardQuery)
        .sort({ receivedDate: -1, createdAt: -1 })
        .limit(200)
        .lean(),
      OutwardDocumentModel.find(outwardQuery)
        .sort({ deliveryDate: -1, createdAt: -1 })
        .limit(200)
        .lean(),
      InwardDocumentModel.find({
        firmId,
        isReturnable: true,
        status: { $ne: DocumentStatus.RETURNED },
      })
        .select("registerNo clientId clientName documentTitle documentType serviceId taskId status expectedReturnDate")
        .sort({ expectedReturnDate: 1 })
        .lean(),
    ]);

    const inwardIds = inwardDocs.map((d) => d._id.toString());
    const outwardIds = outwardDocs.map((d) => d._id.toString());
    const linkedInwardIds = Array.from(
      new Set(
        outwardDocs
          .map((d) => d.inwardDocumentId)
          .filter((id): id is string => Boolean(id && mongoose.isValidObjectId(id)))
      )
    );

    const [attachments, linkedInwards] = await Promise.all([
      inwardIds.length > 0 || outwardIds.length > 0
        ? DocumentAttachmentModel.find({
            firmId,
            $or: [
              ...(inwardIds.length > 0 ? [{ inwardDocumentId: { $in: inwardIds } }] : []),
              ...(outwardIds.length > 0 ? [{ outwardDocumentId: { $in: outwardIds } }] : []),
            ],
          })
            .sort({ createdAt: -1 })
            .lean()
        : Promise.resolve([]),
      linkedInwardIds.length > 0
        ? InwardDocumentModel.find({ _id: { $in: linkedInwardIds }, firmId })
            .select("registerNo documentTitle")
            .lean()
        : Promise.resolve([]),
    ]);

    const linkedInwardMap = new Map(
      linkedInwards.map((d) => [
        d._id.toString(),
        { id: d._id.toString(), registerNo: d.registerNo, documentTitle: d.documentTitle },
      ])
    );

    return NextResponse.json({
      summary: {
        inwardCount,
        outwardCount,
        pendingReturnsCount,
        overdueCount,
      },
      inwardDocuments: inwardDocs.map((d) => {
        const id = d._id.toString();
        const docTypes =
          Array.isArray(d.documentTypes) && d.documentTypes.length > 0
            ? d.documentTypes
            : d.documentType
            ? [d.documentType]
            : [];
        return {
          ...d,
          id,
          documentTypes: docTypes,
          attachments: attachments
            .filter((a) => a.inwardDocumentId === id)
            .map((a) => ({
              id: a._id.toString(),
              category: a.category,
              fileName: a.fileName,
              fileSize: a.fileSize,
              createdAt: a.createdAt,
            })),
        };
      }),
      outwardDocuments: outwardDocs.map((d) => {
        const id = d._id.toString();
        return {
          ...d,
          id,
          inwardDocument: d.inwardDocumentId
            ? linkedInwardMap.get(d.inwardDocumentId) ?? null
            : null,
          attachments: attachments
            .filter((a) => a.outwardDocumentId === id)
            .map((a) => ({
              id: a._id.toString(),
              category: a.category,
              fileName: a.fileName,
              fileSize: a.fileSize,
              createdAt: a.createdAt,
            })),
        };
      }),
      returnableOpen: returnableOpenDocs.map((d) => ({
        ...d,
        id: d._id.toString(),
      })),
    });
  } catch (err) {
    console.error("[GET /api/documents] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load documents." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "DOCUMENT_MANAGEMENT",
    PermissionAction.CREATE
  );
  if (errorResponse) return errorResponse;

  const firmId = user.firmId!;
  const contentType = req.headers.get("content-type") || "";

  let rawPayload: Record<string, unknown> = {};
  let docFile: File | null = null;
  let ackFile: File | null = null;

  try {
    if (contentType.includes("multipart/form-data")) {
      const fd = await req.formData();
      const rawDocTypes = fd.get("documentTypes");
      let parsedDocTypes: string[] | undefined;
      if (typeof rawDocTypes === "string" && rawDocTypes.trim()) {
        try {
          const arr = JSON.parse(rawDocTypes);
          if (Array.isArray(arr)) {
            parsedDocTypes = arr.map((x) => String(x).trim()).filter(Boolean);
          }
        } catch {
          parsedDocTypes = rawDocTypes
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean);
        }
      }
      rawPayload = {
        registerType: fd.get("registerType"),
        inwardDocumentId: fd.get("inwardDocumentId") || null,
        clientId: fd.get("clientId"),
        documentTitle: fd.get("documentTitle"),
        documentType: fd.get("documentType"),
        documentTypes: parsedDocTypes,
        serviceId: fd.get("serviceId") || null,
        taskId: fd.get("taskId") || null,
        receivedDate: fd.get("receivedDate"),
        receivedById: fd.get("receivedById"),
        isReturnable: fd.get("isReturnable") === "true",
        expectedReturnDate: fd.get("expectedReturnDate") || null,
        status: fd.get("status") || undefined,
        deliveryDate: fd.get("deliveryDate"),
        deliveryMethod: fd.get("deliveryMethod") || undefined,
        deliveredById: fd.get("deliveredById"),
        acknowledgementText: fd.get("acknowledgementText") || null,
        remarks: fd.get("remarks") || null,
      };
      const maybeDoc = fd.get("attachment");
      if (maybeDoc instanceof File && maybeDoc.size > 0) docFile = maybeDoc;
      const maybeAck = fd.get("acknowledgementFile");
      if (maybeAck instanceof File && maybeAck.size > 0) ackFile = maybeAck;
    } else {
      rawPayload = await req.json();
    }

    await connectDB();

    if (rawPayload.registerType === "INWARD") {
      const parsed = inwardCreateSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Validation failed." },
          { status: 400 }
        );
      }
      const data = parsed.data;
      const selectedTypes = Array.from(
        new Set(
          (data.documentTypes && data.documentTypes.length > 0
            ? data.documentTypes
            : data.documentType
            ? [data.documentType]
            : []
          )
            .map((t) => t.trim())
            .filter(Boolean)
        )
      );
      if (selectedTypes.length === 0) {
        return NextResponse.json(
          { error: "At least one document type is required." },
          { status: 400 }
        );
      }
      const joinedDocType = selectedTypes.join(", ");

      const receivedDate = new Date(data.receivedDate);
      if (Number.isNaN(receivedDate.getTime())) {
        return NextResponse.json({ error: "Invalid received date." }, { status: 400 });
      }

      let expectedReturnDate: Date | null = null;
      if (data.isReturnable && data.expectedReturnDate) {
        expectedReturnDate = new Date(data.expectedReturnDate);
        if (Number.isNaN(expectedReturnDate.getTime())) {
          return NextResponse.json({ error: "Invalid expected return date." }, { status: 400 });
        }
      }

      const relations = await resolveDocumentRelations({
        firmId,
        clientId: data.clientId,
        serviceId: data.serviceId,
        taskId: data.taskId,
        personUserId: data.receivedById,
      });
      if ("error" in relations) {
        return NextResponse.json({ error: relations.error }, { status: relations.status });
      }

      let uploadedDoc:
        | { fileName: string; mimeType: string; fileSize: number; filePath: string }
        | null = null;
      if (docFile) {
        const saved = await saveDocumentUploadFile({ firmId, subDir: "inward", file: docFile });
        if ("error" in saved) {
          return NextResponse.json({ error: saved.error }, { status: saved.status });
        }
        uploadedDoc = saved;
      }

      const startOfToday = getStartOfToday();
      const initialStatus: DocumentStatus =
        data.isReturnable && expectedReturnDate && expectedReturnDate < startOfToday
          ? DocumentStatus.OVERDUE
          : data.status === "PENDING"
          ? DocumentStatus.PENDING
          : DocumentStatus.WITH_US;

      const registerNo = await generateNextDocumentCode(firmId, "INWARD");
      const documentTitle = data.documentTitle || joinedDocType;

      const created = await InwardDocumentModel.create({
        firmId,
        registerNo,
        clientId: relations.client.id,
        clientName: relations.client.name,
        documentTitle,
        documentType: joinedDocType,
        documentTypes: selectedTypes,
        serviceId: relations.service?.id ?? null,
        serviceName: relations.service?.name ?? null,
        taskId: relations.task?.id ?? null,
        taskCode: relations.task?.taskCode ?? null,
        receivedDate,
        receivedById: relations.person.id,
        receivedByName: relations.person.name,
        isReturnable: data.isReturnable,
        expectedReturnDate,
        status: initialStatus,
        remarks: data.remarks || null,
        createdById: user.id,
      });

      const docId = created._id.toString();

      if (uploadedDoc) {
        await DocumentAttachmentModel.create({
          firmId,
          inwardDocumentId: docId,
          category: "DOCUMENT",
          ...uploadedDoc,
          uploadedById: user.id,
          uploadedByName: user.name,
        });
      }

      await DocumentMovementLogModel.create({
        firmId,
        registerType: DocumentRegisterType.INWARD,
        inwardDocumentId: docId,
        action: "INWARD_RECEIVED",
        description: `Received "${documentTitle}" (${joinedDocType}) from ${relations.client.name} by ${relations.person.name}${
          data.isReturnable ? " [Returnable]" : ""
        }.`,
        performedById: user.id,
        performedByName: user.name,
      });

      await logActivity({
        userId: user.id,
        firmId,
        action: "INWARD_DOCUMENT_CREATED",
        entityType: "InwardDocument",
        entityId: docId,
        details: { registerNo, clientName: relations.client.name, documentTitle },
      });

      return NextResponse.json({ document: { id: docId, ...created.toObject() } }, { status: 201 });
    }

    if (rawPayload.registerType === "OUTWARD") {
      const parsed = outwardCreateSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Validation failed." },
          { status: 400 }
        );
      }
      const data = parsed.data;
      const deliveryDate = new Date(data.deliveryDate);
      if (Number.isNaN(deliveryDate.getTime())) {
        return NextResponse.json({ error: "Invalid delivery date." }, { status: 400 });
      }

      if (data.inwardDocumentId) {
        if (!mongoose.isValidObjectId(data.inwardDocumentId)) {
          return NextResponse.json({ error: "Invalid linked inward document ID." }, { status: 400 });
        }
        const inward = await InwardDocumentModel.findOne({
          _id: data.inwardDocumentId,
          firmId,
        })
          .select("_id")
          .lean();
        if (!inward) {
          return NextResponse.json(
            { error: "Linked inward document not found in your firm." },
            { status: 404 }
          );
        }
      }

      const relations = await resolveDocumentRelations({
        firmId,
        clientId: data.clientId,
        serviceId: data.serviceId,
        taskId: data.taskId,
        personUserId: data.deliveredById,
      });
      if ("error" in relations) {
        return NextResponse.json({ error: relations.error }, { status: relations.status });
      }

      const uploadedAttachments: Array<{
        category: string;
        fileName: string;
        mimeType: string;
        fileSize: number;
        filePath: string;
      }> = [];

      if (docFile) {
        const saved = await saveDocumentUploadFile({ firmId, subDir: "outward", file: docFile });
        if ("error" in saved) {
          return NextResponse.json({ error: saved.error }, { status: saved.status });
        }
        uploadedAttachments.push({ category: "DOCUMENT", ...saved });
      }

      if (ackFile) {
        const savedAck = await saveDocumentUploadFile({
          firmId,
          subDir: "acknowledgements",
          file: ackFile,
        });
        if ("error" in savedAck) {
          return NextResponse.json({ error: savedAck.error }, { status: savedAck.status });
        }
        uploadedAttachments.push({ category: "ACKNOWLEDGEMENT", ...savedAck });
      }

      const outwardNo = await generateNextDocumentCode(firmId, "OUTWARD");
      const documentTitle = data.documentTitle || data.documentType;

      const created = await OutwardDocumentModel.create({
        firmId,
        outwardNo,
        inwardDocumentId: data.inwardDocumentId || null,
        clientId: relations.client.id,
        clientName: relations.client.name,
        documentTitle,
        documentType: data.documentType,
        serviceId: relations.service?.id ?? null,
        serviceName: relations.service?.name ?? null,
        taskId: relations.task?.id ?? null,
        taskCode: relations.task?.taskCode ?? null,
        deliveryDate,
        deliveryMethod: data.deliveryMethod,
        deliveredById: relations.person.id,
        deliveredByName: relations.person.name,
        acknowledgementText: data.acknowledgementText || null,
        remarks: data.remarks || null,
        createdById: user.id,
      });

      const docId = created._id.toString();

      if (uploadedAttachments.length > 0) {
        await DocumentAttachmentModel.insertMany(
          uploadedAttachments.map((att) => ({
            firmId,
            outwardDocumentId: docId,
            ...att,
            uploadedById: user.id,
            uploadedByName: user.name,
          }))
        );
      }

      await DocumentMovementLogModel.create({
        firmId,
        registerType: DocumentRegisterType.OUTWARD,
        outwardDocumentId: docId,
        action: "OUTWARD_DISPATCHED",
        description: `Sent "${documentTitle}" to ${relations.client.name} via ${data.deliveryMethod.replace(
          /_/g,
          " "
        )} (Delivered by ${relations.person.name}).`,
        performedById: user.id,
        performedByName: user.name,
      });

      if (data.inwardDocumentId) {
        await InwardDocumentModel.updateOne(
          { _id: data.inwardDocumentId, firmId },
          {
            $set: {
              status: DocumentStatus.RETURNED,
              actualReturnDate: deliveryDate,
            },
          }
        );
        await DocumentMovementLogModel.create({
          firmId,
          registerType: DocumentRegisterType.INWARD,
          inwardDocumentId: data.inwardDocumentId,
          outwardDocumentId: docId,
          action: "MARKED_RETURNED",
          description: `Returned to ${relations.client.name} via Outward ${outwardNo} (${data.deliveryMethod.replace(
            /_/g,
            " "
          )}).`,
          performedById: user.id,
          performedByName: user.name,
        });
      }

      await logActivity({
        userId: user.id,
        firmId,
        action: "OUTWARD_DOCUMENT_CREATED",
        entityType: "OutwardDocument",
        entityId: docId,
        details: { outwardNo, clientName: relations.client.name, documentTitle },
      });

      return NextResponse.json({ document: { id: docId, ...created.toObject() } }, { status: 201 });
    }

    return NextResponse.json(
      { error: "Invalid registerType. Expected INWARD or OUTWARD." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[POST /api/documents] Error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create document record." },
      { status: 500 }
    );
  }
}
