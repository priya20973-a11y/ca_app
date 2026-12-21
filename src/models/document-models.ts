import mongoose, { Schema, Model } from "mongoose";

export const DocumentStatus = {
  WITH_US: "WITH_US",
  RETURNED: "RETURNED",
  PENDING: "PENDING",
  OVERDUE: "OVERDUE",
} as const;
export type DocumentStatus = (typeof DocumentStatus)[keyof typeof DocumentStatus];

export const DocumentRegisterType = {
  INWARD: "INWARD",
  OUTWARD: "OUTWARD",
} as const;
export type DocumentRegisterType =
  (typeof DocumentRegisterType)[keyof typeof DocumentRegisterType];

export const DeliveryMethod = {
  HAND_DELIVERY: "HAND_DELIVERY",
  COURIER: "COURIER",
  SPEED_POST: "SPEED_POST",
  REGISTERED_POST: "REGISTERED_POST",
  EMAIL_DIGITAL: "EMAIL_DIGITAL",
  OTHER: "OTHER",
} as const;
export type DeliveryMethod = (typeof DeliveryMethod)[keyof typeof DeliveryMethod];

export interface IInwardDocument {
  _id: mongoose.Types.ObjectId;
  firmId: string;
  registerNo: string;
  clientId: string;
  clientName: string;
  documentTitle: string;
  documentType: string;
  documentTypes: string[];
  serviceId: string | null;
  serviceName: string | null;
  taskId: string | null;
  taskCode: string | null;
  receivedDate: Date;
  receivedById: string;
  receivedByName: string;
  isReturnable: boolean;
  expectedReturnDate: Date | null;
  actualReturnDate: Date | null;
  status: DocumentStatus;
  remarks: string | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

const InwardDocumentSchema = new Schema<IInwardDocument>(
  {
    firmId: { type: String, required: true, index: true },
    registerNo: { type: String, required: true },
    clientId: { type: String, required: true, index: true },
    clientName: { type: String, required: true },
    documentTitle: { type: String, required: true, trim: true },
    documentType: { type: String, required: true, trim: true },
    documentTypes: { type: [String], default: [] },
    serviceId: { type: String, default: null },
    serviceName: { type: String, default: null },
    taskId: { type: String, default: null },
    taskCode: { type: String, default: null },
    receivedDate: { type: Date, required: true, index: true },
    receivedById: { type: String, required: true },
    receivedByName: { type: String, required: true },
    isReturnable: { type: Boolean, default: false },
    expectedReturnDate: { type: Date, default: null },
    actualReturnDate: { type: Date, default: null },
    status: {
      type: String,
      enum: Object.values(DocumentStatus),
      default: DocumentStatus.WITH_US,
      index: true,
    },
    remarks: { type: String, default: null },
    createdById: { type: String, required: true },
  },
  { timestamps: true, collection: "inward_documents" }
);
InwardDocumentSchema.index({ firmId: 1, registerNo: 1 }, { unique: true });
InwardDocumentSchema.index({ firmId: 1, status: 1 });
InwardDocumentSchema.index({ firmId: 1, isReturnable: 1, expectedReturnDate: 1 });

export interface IOutwardDocument {
  _id: mongoose.Types.ObjectId;
  firmId: string;
  outwardNo: string;
  inwardDocumentId: string | null;
  clientId: string;
  clientName: string;
  documentTitle: string;
  documentType: string;
  documentTypes: string[];
  serviceId: string | null;
  serviceName: string | null;
  taskId: string | null;
  taskCode: string | null;
  deliveryDate: Date;
  deliveryMethod: DeliveryMethod;
  deliveredById: string;
  deliveredByName: string;
  acknowledgementText: string | null;
  remarks: string | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

const OutwardDocumentSchema = new Schema<IOutwardDocument>(
  {
    firmId: { type: String, required: true, index: true },
    outwardNo: { type: String, required: true },
    inwardDocumentId: { type: String, default: null, index: true },
    clientId: { type: String, required: true, index: true },
    clientName: { type: String, required: true },
    documentTitle: { type: String, required: true, trim: true },
    documentType: { type: String, required: true, trim: true },
    documentTypes: { type: [String], default: [] },
    serviceId: { type: String, default: null },
    serviceName: { type: String, default: null },
    taskId: { type: String, default: null },
    taskCode: { type: String, default: null },
    deliveryDate: { type: Date, required: true, index: true },
    deliveryMethod: {
      type: String,
      enum: Object.values(DeliveryMethod),
      default: DeliveryMethod.HAND_DELIVERY,
    },
    deliveredById: { type: String, required: true },
    deliveredByName: { type: String, required: true },
    acknowledgementText: { type: String, default: null },
    remarks: { type: String, default: null },
    createdById: { type: String, required: true },
  },
  { timestamps: true, collection: "outward_documents" }
);
OutwardDocumentSchema.index({ firmId: 1, outwardNo: 1 }, { unique: true });

export interface IDocumentAttachment {
  _id: mongoose.Types.ObjectId;
  firmId: string;
  inwardDocumentId: string | null;
  outwardDocumentId: string | null;
  category: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  filePath: string;
  uploadedById: string;
  uploadedByName: string;
  createdAt: Date;
}

const DocumentAttachmentSchema = new Schema<IDocumentAttachment>(
  {
    firmId: { type: String, required: true, index: true },
    inwardDocumentId: { type: String, default: null, index: true },
    outwardDocumentId: { type: String, default: null, index: true },
    category: { type: String, default: "DOCUMENT" },
    fileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    filePath: { type: String, required: true },
    uploadedById: { type: String, required: true },
    uploadedByName: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "document_attachments" }
);

export interface IDocumentMovementLog {
  _id: mongoose.Types.ObjectId;
  firmId: string;
  registerType: DocumentRegisterType;
  inwardDocumentId: string | null;
  outwardDocumentId: string | null;
  action: string;
  description: string;
  performedById: string | null;
  performedByName: string | null;
  createdAt: Date;
}

const DocumentMovementLogSchema = new Schema<IDocumentMovementLog>(
  {
    firmId: { type: String, required: true, index: true },
    registerType: {
      type: String,
      enum: Object.values(DocumentRegisterType),
      required: true,
    },
    inwardDocumentId: { type: String, default: null, index: true },
    outwardDocumentId: { type: String, default: null, index: true },
    action: { type: String, required: true },
    description: { type: String, required: true },
    performedById: { type: String, default: null },
    performedByName: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "document_movement_logs" }
);
DocumentMovementLogSchema.index({ firmId: 1, createdAt: -1 });

export interface IDocumentType {
  _id: mongoose.Types.ObjectId;
  firmId: string;
  name: string;
  normalizedName: string;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const DocumentTypeSchema = new Schema<IDocumentType>(
  {
    firmId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    normalizedName: { type: String, required: true },
    createdById: { type: String, default: null },
  },
  { timestamps: true, collection: "document_types" }
);
DocumentTypeSchema.index({ firmId: 1, normalizedName: 1 }, { unique: true });

export const InwardDocumentModel: Model<IInwardDocument> =
  mongoose.models.InwardDocument ||
  mongoose.model<IInwardDocument>("InwardDocument", InwardDocumentSchema);

export const OutwardDocumentModel: Model<IOutwardDocument> =
  mongoose.models.OutwardDocument ||
  mongoose.model<IOutwardDocument>("OutwardDocument", OutwardDocumentSchema);

export const DocumentAttachmentModel: Model<IDocumentAttachment> =
  mongoose.models.DocumentAttachment ||
  mongoose.model<IDocumentAttachment>("DocumentAttachment", DocumentAttachmentSchema);

export const DocumentMovementLogModel: Model<IDocumentMovementLog> =
  mongoose.models.DocumentMovementLog ||
  mongoose.model<IDocumentMovementLog>("DocumentMovementLog", DocumentMovementLogSchema);

export const DocumentTypeModel: Model<IDocumentType> =
  mongoose.models.DocumentType ||
  mongoose.model<IDocumentType>("DocumentType", DocumentTypeSchema);
