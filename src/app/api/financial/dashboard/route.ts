import { NextResponse } from "next/server";
import { PermissionAction } from "@/lib/db-types";
import { requireApiPermission } from "@/lib/auth-guards";
import {
  FinancialCardKey,
  getFinancialYearForDate,
} from "@/lib/financial-constants";
import {
  computeFinancialReportFromDataset,
  getCardDrilldownRows,
  loadFirmFinancialDataset,
} from "@/lib/financial-engine";

function escapeCsv(val: unknown): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(req: Request) {
  const { user, errorResponse } = await requireApiPermission(
    "FINANCIAL_MANAGEMENT",
    PermissionAction.VIEW
  );
  if (errorResponse) return errorResponse;

  const firmId = user.firmId!;
  const { searchParams } = new URL(req.url);
  const financialYear =
    searchParams.get("financialYear") || getFinancialYearForDate(new Date());
  const billingEntityId = searchParams.get("billingEntityId") || undefined;
  const clientId = searchParams.get("clientId") || undefined;
  const clientGroupId = searchParams.get("clientGroupId") || undefined;
  const dateFrom = searchParams.get("dateFrom") || undefined;
  const dateTo = searchParams.get("dateTo") || undefined;
  const includeOlderBillsSegment =
    searchParams.get("includeOlderBillsSegment") === "1";
  const cardKey = searchParams.get("cardKey") as FinancialCardKey | null;
  const exportFormat = searchParams.get("export");

  const dataset = await loadFirmFinancialDataset(firmId);
  const filters = {
    financialYear,
    billingEntityId,
    clientId,
    clientGroupId,
    dateFrom,
    dateTo,
    includeOlderBillsSegment,
  };

  if (cardKey) {
    const rows = getCardDrilldownRows(dataset, cardKey, filters);
    if (exportFormat === "csv") {
      const { errorResponse: exportErr } = await requireApiPermission(
        "FINANCIAL_MANAGEMENT",
        PermissionAction.EXPORT
      );
      if (exportErr) return exportErr;

      const header = [
        "Date",
        "Reference No",
        "Type",
        "Client",
        "Client Group",
        "Billing Entity",
        "Segment",
        "Amount",
        "Tax",
        "TDS",
        "Discount",
        "Notes",
      ];
      const csvLines = [
        header.join(","),
        ...rows.map((r) =>
          [
            r.date.slice(0, 10),
            r.referenceNo,
            r.type,
            r.clientName,
            r.clientGroupName,
            r.billingEntityName,
            r.segment,
            r.amount,
            r.taxAmount ?? 0,
            r.tdsAmount ?? 0,
            r.discountAmount ?? 0,
            r.notes ?? "",
          ]
            .map(escapeCsv)
            .join(",")
        ),
      ];
      return new NextResponse(csvLines.join("\n"), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="financial-${cardKey}-${financialYear}.csv"`,
        },
      });
    }
    return NextResponse.json({ cardKey, rows });
  }

  const report = computeFinancialReportFromDataset(dataset, filters);

  if (exportFormat === "csv") {
    const { errorResponse: exportErr } = await requireApiPermission(
      "FINANCIAL_MANAGEMENT",
      PermissionAction.EXPORT
    );
    if (exportErr) return exportErr;

    const lines = [
      "Section,Metric / Item,Value",
      ...Object.entries(report.summary).map(([k, v]) =>
        ["Summary", k, v].map(escapeCsv).join(",")
      ),
      "",
      "Ageing Bucket,Count,Amount",
      ...report.ageing.map((a) =>
        [a.bucket, a.count, a.amount].map(escapeCsv).join(",")
      ),
      "",
      "Top Outstanding Client Group,Total Billing,Collection,Outstanding",
      ...report.topOutstandingClients.map((c) =>
        [c.clientGroupName, c.totalBilling, c.collection, c.outstanding]
          .map(escapeCsv)
          .join(",")
      ),
    ];

    return new NextResponse(lines.join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="financial-report-${financialYear}.csv"`,
      },
    });
  }

  return NextResponse.json({
    report,
    meta: {
      billingEntities: dataset.billingEntities,
      clientGroups: dataset.clientGroups,
    },
  });
}
