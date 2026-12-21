import Link from "next/link";
import { redirect } from "next/navigation";
import { Shield, Building2, Users, Lock, ArrowRight } from "lucide-react";
import { getVerifiedSession } from "@/lib/auth-guards";
import { ROLE_DASHBOARDS } from "@/lib/auth-constants";

export default async function HomePage() {
  const user = await getVerifiedSession();
  if (user) {
    redirect(ROLE_DASHBOARDS[user.role]);
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-slate-900 tracking-tight">
                Bharatgodam CA Platform
              </span>
              <p className="text-xs text-slate-500">
                Authentication & Role-Based Access Control
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors"
            >
              Register CA Firm
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-6 py-16 w-full">
        <div className="max-w-2xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
            <Lock className="w-3.5 h-3.5" /> Multi-Tenant CA Firm Security
          </span>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            Enterprise Authentication for Chartered Accountancy Firms
          </h1>
          <p className="mt-4 text-lg text-slate-600">
            Centralized firm onboarding, Super Admin approval workflow, strict cross-firm
            isolation, and granular role-based permissions for CA Admins, Managers, and Staff.
          </p>

          <div className="mt-8 flex flex-wrap gap-4">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors"
            >
              Firm & Team Sign In
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white text-slate-800 border border-slate-300 text-sm font-semibold hover:bg-slate-50 transition-colors"
            >
              Apply as CA Firm
            </Link>
            <Link
              href="/super-admin/login"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors"
            >
              Super Admin Portal
            </Link>
          </div>
        </div>

        <div className="mt-16 grid gap-6 sm:grid-cols-3">
          <div className="bg-white p-6 rounded-xl border border-slate-200">
            <Building2 className="w-6 h-6 text-indigo-600 mb-3" />
            <h2 className="font-semibold text-slate-900">CA Firm Onboarding</h2>
            <p className="mt-2 text-sm text-slate-600">
              CA firms submit registration requests verified and approved by Bharatgodam
              Solutions Super Admin before login access is granted.
            </p>
          </div>
          <div className="bg-white p-6 rounded-xl border border-slate-200">
            <Users className="w-6 h-6 text-indigo-600 mb-3" />
            <h2 className="font-semibold text-slate-900">Hierarchical Team Control</h2>
            <p className="mt-2 text-sm text-slate-600">
              CA Admins manage Managers and Staff within their firm. Managers oversee only
              their assigned Staff.
            </p>
          </div>
          <div className="bg-white p-6 rounded-xl border border-slate-200">
            <Shield className="w-6 h-6 text-indigo-600 mb-3" />
            <h2 className="font-semibold text-slate-900">Granular Permissions</h2>
            <p className="mt-2 text-sm text-slate-600">
              Enforce View, Create, Edit, Delete, Approve, and Export permissions on the
              backend with strict delegation limits.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
