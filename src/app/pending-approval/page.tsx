import Link from "next/link";
import { Clock, ArrowLeft } from "lucide-react";

export default async function PendingApprovalPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const params = await searchParams;

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 px-4 py-12">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-8 text-center">
        <div className="w-14 h-14 rounded-full bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center mx-auto mb-5">
          <Clock className="w-7 h-7" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900">Pending Super Admin Approval</h1>
        <p className="mt-3 text-sm text-slate-600 leading-relaxed">
          Your CA firm registration request{" "}
          {params.email ? (
            <>
              for <span className="font-semibold text-slate-900">{params.email}</span>
            </>
          ) : null}{" "}
          has been saved with <span className="font-semibold text-amber-700">PENDING</span>{" "}
          status.
        </p>
        <p className="mt-2 text-sm text-slate-500">
          You will be able to sign in only after Bharatgodam Solutions Super Admin reviews
          and approves your firm account.
        </p>

        <div className="mt-8 flex flex-col gap-3">
          <Link
            href="/login"
            className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors"
          >
            Go to Login
          </Link>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-1.5 text-sm text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
