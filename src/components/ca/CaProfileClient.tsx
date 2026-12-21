"use client";

import { useEffect, useRef, useState } from "react";
import { signOut } from "next-auth/react";
import { Building2, Eye, EyeOff, ImagePlus, KeyRound, Save, Trash2, Upload, X } from "lucide-react";

interface CAProfileData {
  id: string;
  firmName: string;
  contactNumber: string | null;
  email: string | null;
  address: string | null;
  gstin: string | null;
  bankName: string | null;
  bankAccountNo: string | null;
  bankIfsc: string | null;
  bankBranch: string | null;
  invoicePrefix: string | null;
  invoiceNextSeq: number;
  invoiceSeqPadding: number;
  logoUrl: string | null;
}

export function CaProfileClient() {
  const [profile, setProfile] = useState<CAProfileData | null>(null);
  const [firmName, setFirmName] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [gstin, setGstin] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankAccountNo, setBankAccountNo] = useState("");
  const [bankIfsc, setBankIfsc] = useState("");
  const [bankBranch, setBankBranch] = useState("");
  const [invoicePrefix, setInvoicePrefix] = useState("INV");
  const [invoiceNextSeq, setInvoiceNextSeq] = useState(1);
  const [invoiceSeqPadding, setInvoiceSeqPadding] = useState(4);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Change Password State
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [pwBanner, setPwBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/ca/profile")
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) {
          setBanner({ type: "err", text: d.error || "Failed to load CA profile." });
          return;
        }
        if (d.profile) {
          setProfile(d.profile);
          setFirmName(d.profile.firmName || "");
          setContactNumber(d.profile.contactNumber || "");
          setEmail(d.profile.email || "");
          setAddress(d.profile.address || "");
          setGstin(d.profile.gstin || "");
          setBankName(d.profile.bankName || "");
          setBankAccountNo(d.profile.bankAccountNo || "");
          setBankIfsc(d.profile.bankIfsc || "");
          setBankBranch(d.profile.bankBranch || "");
          setInvoicePrefix(d.profile.invoicePrefix ?? "");
          setInvoiceNextSeq(d.profile.invoiceNextSeq ?? 1);
          setInvoiceSeqPadding(d.profile.invoiceSeqPadding ?? 4);
        }
      })
      .catch(() => setBanner({ type: "err", text: "Failed to load CA profile." }));
  }, []);

  async function handleSaveDetails(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      const res = await fetch("/api/ca/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firmName,
          contactNumber: contactNumber || null,
          email: email || null,
          address: address || null,
          gstin: gstin || null,
          bankName: bankName || null,
          bankAccountNo: bankAccountNo || null,
          bankIfsc: bankIfsc || null,
          bankBranch: bankBranch || null,
          invoicePrefix: invoicePrefix.trim() || null,
          invoiceNextSeq: Number(invoiceNextSeq) || 1,
          invoiceSeqPadding: Math.min(10, Math.max(1, Number(invoiceSeqPadding) || 4)),
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: d.error || "Failed to save profile." });
        return;
      }
      setProfile(d.profile);
      setBanner({ type: "ok", text: "CA profile details saved." });
    } finally {
      setSaving(false);
    }
  }

  async function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setBanner(null);
    try {
      const formData = new FormData();
      formData.append("logo", file);
      const res = await fetch("/api/ca/profile/logo", {
        method: "POST",
        body: formData,
      });
      const d = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: d.error || "Failed to upload logo." });
        return;
      }
      setProfile(d.profile);
      setBanner({
        type: "ok",
        text: profile?.logoUrl
          ? "Firm logo replaced. Invoices will automatically use the updated logo."
          : "Firm logo uploaded. Invoices will automatically display this logo.",
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleRemoveLogo() {
    setUploading(true);
    setBanner(null);
    try {
      const res = await fetch("/api/ca/profile/logo", { method: "DELETE" });
      const d = await res.json();
      if (!res.ok) {
        setBanner({ type: "err", text: d.error || "Failed to remove logo." });
        return;
      }
      setProfile(d.profile);
      setBanner({ type: "ok", text: "Firm logo removed." });
    } finally {
      setUploading(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwBanner(null);

    if (newPassword.length < 8) {
      setPwBanner({ type: "err", text: "New password must be at least 8 characters." });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwBanner({ type: "err", text: "New password and confirmation do not match." });
      return;
    }

    setChangingPassword(true);
    try {
      const res = await fetch("/api/ca/profile/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmNewPassword,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setPwBanner({ type: "err", text: d.error || "Failed to update password." });
        return;
      }
      setPwBanner({
        type: "ok",
        text: d.message || "Password updated successfully. Please sign in again.",
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      setTimeout(() => {
        signOut({ callbackUrl: "/login" });
      }, 1500);
    } catch {
      setPwBanner({ type: "err", text: "Failed to update password." });
    } finally {
      setChangingPassword(false);
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">CA Firm Profile</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Manage your firm details and logo used across generated invoices and PDFs.
        </p>
      </div>

      {banner && (
        <div
          className={`px-4 py-3 rounded-lg text-sm flex items-center justify-between ${
            banner.type === "ok"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-red-50 text-red-800 border border-red-200"
          }`}
        >
          <span>{banner.text}</span>
          <button onClick={() => setBanner(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Firm Logo Card */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col items-center text-center space-y-4">
          <div className="w-full flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Firm Logo</h2>
            <span className="text-[11px] text-slate-400">PNG, JPG, WEBP, SVG</span>
          </div>

          <div className="w-44 h-44 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden p-3">
            {profile?.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.logoUrl}
                alt="Firm Logo"
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <div className="text-slate-400 flex flex-col items-center gap-2">
                <ImagePlus className="w-8 h-8" />
                <span className="text-xs">No logo uploaded</span>
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            onChange={handleLogoChange}
            className="hidden"
          />

          <div className="flex flex-wrap justify-center gap-2 w-full">
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              {uploading ? "Uploading..." : profile?.logoUrl ? "Replace Logo" : "Upload Logo"}
            </button>

            {profile?.logoUrl && (
              <button
                type="button"
                disabled={uploading}
                onClick={handleRemoveLogo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            )}
          </div>

          <p className="text-[11px] text-slate-500">
            Displayed in the invoice header and as a subtle transparent watermark on all invoices & PDFs.
          </p>
        </div>

        {/* Profile Details Form */}
        <form
          onSubmit={handleSaveDetails}
          className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Building2 className="w-4 h-4 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-900">Firm Details</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                CA / Firm Name *
              </label>
              <input
                required
                value={firmName}
                onChange={(e) => setFirmName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                placeholder="e.g. Sharma & Associates, Chartered Accountants"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Contact Number
              </label>
              <input
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                placeholder="+91 98765 43210"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                placeholder="office@firm.com"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                GSTIN
              </label>
              <input
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg uppercase"
                placeholder="27ABCDE1234F1Z5"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Office Address
              </label>
              <textarea
                rows={3}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                placeholder="Full office address"
              />
            </div>

            <div className="sm:col-span-2 pt-2 border-t border-slate-100">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Bank Details (Displayed on Invoices)
              </h3>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Bank Name
              </label>
              <input
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                placeholder="e.g. HDFC Bank"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Account Number
              </label>
              <input
                value={bankAccountNo}
                onChange={(e) => setBankAccountNo(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                placeholder="e.g. 50200012345678"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                IFSC Code
              </label>
              <input
                value={bankIfsc}
                onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg uppercase"
                placeholder="e.g. HDFC0001234"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Branch
              </label>
              <input
                value={bankBranch}
                onChange={(e) => setBankBranch(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                placeholder="e.g. Nariman Point, Mumbai"
              />
            </div>

            <div className="sm:col-span-2 pt-2 border-t border-slate-100 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Invoice Numbering Configuration
              </h3>
              <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded bg-indigo-50 text-indigo-700">
                Preview:{" "}
                {(() => {
                  const p = invoicePrefix.trim().toUpperCase();
                  const seq = String(Math.max(1, invoiceNextSeq)).padStart(
                    Math.min(10, Math.max(1, invoiceSeqPadding || 4)),
                    "0"
                  );
                  return p ? `${p}-${seq}` : seq;
                })()}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Invoice Prefix (Optional)
              </label>
              <input
                value={invoicePrefix}
                onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg uppercase"
                placeholder="Optional (e.g. INV)"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Starting / Min Sequence #
              </label>
              <input
                type="number"
                min={1}
                value={invoiceNextSeq}
                onChange={(e) => setInvoiceNextSeq(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Sequence Digits (Padding)
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={invoiceSeqPadding}
                onChange={(e) => setInvoiceSeqPadding(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                placeholder="4"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : "Save Profile"}
            </button>
          </div>
        </form>
      </div>

      {/* Change Password Section */}
      <form
        onSubmit={handleChangePassword}
        className="bg-white rounded-xl border border-slate-200 p-6 space-y-4"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <KeyRound className="w-4 h-4 text-indigo-600" />
          <h2 className="text-sm font-bold text-slate-900">Change Password</h2>
        </div>

        {pwBanner && (
          <div
            className={`px-4 py-3 rounded-lg text-sm flex items-center justify-between ${
              pwBanner.type === "ok"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-red-50 text-red-800 border border-red-200"
            }`}
          >
            <span>{pwBanner.text}</span>
            <button type="button" onClick={() => setPwBanner(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Current Password *
            </label>
            <div className="relative">
              <input
                type={showCurrentPw ? "text" : "password"}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full pl-3 pr-9 py-2 text-sm border border-slate-200 rounded-lg"
                placeholder="Enter current password"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPw((v) => !v)}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                aria-label="Toggle current password visibility"
              >
                {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              New Password *
            </label>
            <div className="relative">
              <input
                type={showNewPw ? "text" : "password"}
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full pl-3 pr-9 py-2 text-sm border border-slate-200 rounded-lg"
                placeholder="Min 8 characters"
              />
              <button
                type="button"
                onClick={() => setShowNewPw((v) => !v)}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                aria-label="Toggle new password visibility"
              >
                {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Confirm New Password *
            </label>
            <div className="relative">
              <input
                type={showConfirmPw ? "text" : "password"}
                required
                minLength={8}
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                className="w-full pl-3 pr-9 py-2 text-sm border border-slate-200 rounded-lg"
                placeholder="Re-enter new password"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPw((v) => !v)}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                aria-label="Toggle confirm password visibility"
              >
                {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-slate-500">
            After changing your password, you will be signed out and asked to log in again.
          </p>
          <button
            type="submit"
            disabled={changingPassword}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50"
          >
            <KeyRound className="w-4 h-4" />
            {changingPassword ? "Updating..." : "Update Password"}
          </button>
        </div>
      </form>
    </div>
  );
}
