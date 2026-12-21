"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { formatINR } from "@/lib/financial-constants";

interface PrintInvoiceData {
  id: string;
  invoiceNumber: string;
  invoiceType: string;
  isDirectBill: boolean;
  invoiceDate: string;
  dueDate: string;
  financialYear: string;
  clientName: string;
  clientGstin: string | null;
  clientPan: string | null;
  clientAddress: string | null;
  clientState: string | null;
  taskCode: string | null;
  segment: string;
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  taxAmount: number;
  roundOff: number;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  notes: string | null;
  termsAndConditions: string | null;
  billingEntity: {
    name: string;
    gstin: string | null;
    pan: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
    email: string | null;
    phone: string | null;
    bankName: string | null;
    bankAccountNo: string | null;
    bankIfsc: string | null;
    bankBranch: string | null;
  };
  items: Array<{
    id: string;
    serviceName: string;
    description: string | null;
    sacCode: string | null;
    quantity: number;
    rate: number;
    discountAmount: number;
    taxableAmount: number;
    gstRate: number;
    cgstAmount: number;
    sgstAmount: number;
    igstAmount: number;
    taxAmount: number;
    totalAmount: number;
  }>;
}

export function InvoicePrintClient({ invoiceId }: { invoiceId: string }) {
  const [invoice, setInvoice] = useState<PrintInvoiceData | null>(null);
  const [firmLogoUrl, setFirmLogoUrl] = useState<string | null>(null);
  const [profileBank, setProfileBank] = useState<{
    bankName: string | null;
    bankAccountNo: string | null;
    bankIfsc: string | null;
    bankBranch: string | null;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/invoices/${invoiceId}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) setError(data.error);
        else {
          setInvoice(data.invoice);
          setFirmLogoUrl(data.firmLogoUrl ?? null);
          setProfileBank(data.profileBankDetails ?? null);
        }
      })
      .catch(() => setError("Failed to load invoice."));
  }, [invoiceId]);

  if (error) {
    return (
      <div className="p-8 text-center text-red-600">{error}</div>
    );
  }
  if (!invoice) {
    return (
      <div className="p-8 text-center text-slate-500">Loading invoice...</div>
    );
  }

  const ent = invoice.billingEntity;
  const bankName = ent.bankName || profileBank?.bankName || null;
  const bankAccountNo = ent.bankAccountNo || profileBank?.bankAccountNo || null;
  const bankIfsc = ent.bankIfsc || profileBank?.bankIfsc || null;
  const bankBranch = ent.bankBranch || profileBank?.bankBranch || null;

  return (
    <div className="min-h-screen bg-slate-100 py-8 px-4 print:bg-white print:p-0">
      <div className="max-w-4xl mx-auto mb-4 flex items-center justify-between print:hidden">
        <Link
          href="/invoices"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Invoices
        </Link>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
        >
          <Printer className="w-4 h-4" />
          Print / Save PDF
        </button>
      </div>

      <div className="relative overflow-hidden max-w-4xl mx-auto bg-white shadow-sm border border-slate-200 rounded-xl p-8 print:shadow-none print:border-0 print:rounded-none">
        {/* Background Watermark */}
        {firmLogoUrl && (
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-0"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={firmLogoUrl}
              alt=""
              className="max-w-[340px] max-h-[340px] object-contain opacity-[0.06] print:opacity-[0.07]"
            />
          </div>
        )}

        {/* Header */}
        <div className="relative z-10 flex justify-between items-start border-b border-slate-200 pb-6">
          <div className="flex items-start gap-4">
            {firmLogoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={firmLogoUrl}
                alt={ent.name}
                className="max-h-16 max-w-[160px] object-contain shrink-0"
              />
            )}
            <div>
              <h1 className="text-2xl font-bold text-slate-900">{ent.name}</h1>
            <p className="text-xs text-slate-600 mt-1 max-w-md">
              {[ent.address, ent.city, ent.state, ent.pincode].filter(Boolean).join(", ")}
            </p>
            <div className="text-xs text-slate-600 mt-1 space-x-3">
              {ent.gstin && <span>GSTIN: <strong>{ent.gstin}</strong></span>}
              {ent.pan && <span>PAN: <strong>{ent.pan}</strong></span>}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {[ent.email, ent.phone].filter(Boolean).join(" | ")}
            </div>
            </div>
          </div>
          <div className="text-right">
            <div className="inline-block px-3 py-1 rounded bg-indigo-50 text-indigo-700 text-xs font-bold uppercase tracking-wider">
              {invoice.isDirectBill ? "Direct Bill / Tax Invoice" : "Tax Invoice"}
            </div>
            <div className="text-xl font-bold text-slate-900 mt-2">
              {invoice.invoiceNumber}
            </div>
            <div className="text-xs text-slate-600 mt-1">
              Date: {new Date(invoice.invoiceDate).toLocaleDateString("en-IN")}
            </div>
            <div className="text-xs text-slate-600">
              Due Date: {new Date(invoice.dueDate).toLocaleDateString("en-IN")}
            </div>
            <div className="text-xs text-slate-500">FY: {invoice.financialYear}</div>
          </div>
        </div>

        {/* Bill To */}
        <div className="relative z-10 grid grid-cols-2 gap-6 py-5 border-b border-slate-200 text-sm">
          <div>
            <div className="text-xs font-semibold uppercase text-slate-400 mb-1">
              Bill To
            </div>
            <div className="font-semibold text-slate-900">{invoice.clientName}</div>
            {invoice.clientAddress && (
              <div className="text-xs text-slate-600 mt-1">{invoice.clientAddress}</div>
            )}
            <div className="text-xs text-slate-600 mt-1 space-x-3">
              {invoice.clientGstin && <span>GSTIN: {invoice.clientGstin}</span>}
              {invoice.clientPan && <span>PAN: {invoice.clientPan}</span>}
            </div>
          </div>
          <div className="text-right text-xs text-slate-600 space-y-1">
            <div>Segment: <strong>{invoice.segment}</strong></div>
            {invoice.taskCode && <div>Task Ref: <strong>{invoice.taskCode}</strong></div>}
            <div>Paid: <strong>{formatINR(invoice.paidAmount)}</strong></div>
            <div>Balance Due: <strong className="text-slate-900">{formatINR(invoice.outstandingAmount)}</strong></div>
          </div>
        </div>

        {/* Line Items */}
        <table className="relative z-10 w-full text-xs mt-6 border-collapse">
          <thead>
            <tr className="bg-slate-50 border-y border-slate-200 text-slate-600">
              <th className="py-2.5 px-2 text-left">#</th>
              <th className="py-2.5 px-2 text-left">Service / Description</th>
              <th className="py-2.5 px-2 text-left">SAC</th>
              <th className="py-2.5 px-2 text-right">Qty</th>
              <th className="py-2.5 px-2 text-right">Rate</th>
              <th className="py-2.5 px-2 text-right">Discount</th>
              <th className="py-2.5 px-2 text-right">Taxable</th>
              <th className="py-2.5 px-2 text-right">GST %</th>
              <th className="py-2.5 px-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item, idx) => (
              <tr key={item.id} className="border-b border-slate-100">
                <td className="py-2.5 px-2 text-slate-500">{idx + 1}</td>
                <td className="py-2.5 px-2">
                  <div className="font-medium text-slate-900">{item.serviceName}</div>
                  {item.description && (
                    <div className="text-slate-500 text-[11px]">{item.description}</div>
                  )}
                </td>
                <td className="py-2.5 px-2 text-slate-600">{item.sacCode || "-"}</td>
                <td className="py-2.5 px-2 text-right">{Number(item.quantity)}</td>
                <td className="py-2.5 px-2 text-right">{formatINR(Number(item.rate))}</td>
                <td className="py-2.5 px-2 text-right">{formatINR(Number(item.discountAmount))}</td>
                <td className="py-2.5 px-2 text-right">{formatINR(Number(item.taxableAmount))}</td>
                <td className="py-2.5 px-2 text-right">{Number(item.gstRate)}%</td>
                <td className="py-2.5 px-2 text-right font-medium text-slate-900">
                  {formatINR(Number(item.totalAmount))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals & Bank */}
        <div className="relative z-10 grid grid-cols-2 gap-8 mt-6 pt-4">
          <div className="text-xs text-slate-600 space-y-2">
            {(bankName || bankAccountNo || bankIfsc) && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="font-semibold text-slate-800 mb-1">Bank Details</div>
                {bankName && <div>Bank: {bankName}</div>}
                {bankAccountNo && <div>A/C No: {bankAccountNo}</div>}
                {bankIfsc && <div>IFSC: {bankIfsc}</div>}
                {bankBranch && <div>Branch: {bankBranch}</div>}
              </div>
            )}
            {invoice.notes && (
              <div>
                <div className="font-semibold text-slate-700">Notes</div>
                <p>{invoice.notes}</p>
              </div>
            )}
            {invoice.termsAndConditions && (
              <div>
                <div className="font-semibold text-slate-700">Terms & Conditions</div>
                <p>{invoice.termsAndConditions}</p>
              </div>
            )}
          </div>

          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatINR(invoice.subtotal)}</span>
            </div>
            {invoice.discountAmount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Discount</span>
                <span>-{formatINR(invoice.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Taxable Value</span>
              <span>{formatINR(invoice.taxableAmount)}</span>
            </div>
            {invoice.cgstAmount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>CGST</span>
                <span>{formatINR(invoice.cgstAmount)}</span>
              </div>
            )}
            {invoice.sgstAmount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>SGST</span>
                <span>{formatINR(invoice.sgstAmount)}</span>
              </div>
            )}
            {invoice.igstAmount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>IGST</span>
                <span>{formatINR(invoice.igstAmount)}</span>
              </div>
            )}
            {invoice.roundOff !== 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Round Off</span>
                <span>{formatINR(invoice.roundOff)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-slate-900 border-t border-slate-300 pt-2 mt-2">
              <span>Grand Total</span>
              <span>{formatINR(invoice.totalAmount)}</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-12 pt-6 border-t border-slate-200 flex justify-between text-xs text-slate-500">
          <span>This is a computer-generated invoice.</span>
          <span>For {ent.name} — Authorized Signatory</span>
        </div>
      </div>
    </div>
  );
}
