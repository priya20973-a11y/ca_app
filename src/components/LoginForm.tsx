"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn, getSession } from "next-auth/react";
import { Shield, Lock, Mail, AlertCircle, Loader2 } from "lucide-react";
import { ROLE_DASHBOARDS } from "@/lib/auth-constants";

const ERROR_MESSAGES: Record<string, string> = {
  PENDING_APPROVAL:
    "Your CA firm registration is still pending Super Admin approval. You will be able to sign in once approved.",
  APPLICATION_REJECTED:
    "Your CA firm registration request was rejected. Please contact Bharatgodam Solutions.",
  ACCOUNT_SUSPENDED:
    "Your account has been suspended. Please contact your administrator.",
  ACCOUNT_INACTIVE:
    "Your account has been deactivated. Please contact your administrator.",
  FIRM_SUSPENDED:
    "Your CA firm account has been suspended by Bharatgodam Solutions.",
  FIRM_INACTIVE:
    "Your CA firm account has been deactivated.",
  SUPER_ADMIN_ONLY:
    "This portal is restricted to Bharatgodam Solutions Super Admins.",
  USE_SUPER_ADMIN_PORTAL:
    "Super Admins must sign in through the dedicated Super Admin portal.",
  DATABASE_ERROR:
    "Unable to connect to the database. Verify DATABASE_URL in .env and ensure schema/seed are applied.",
  INVALID_CREDENTIALS: "Invalid email or password.",
};

interface LoginFormProps {
  mode: "standard" | "super-admin";
}

export function LoginForm({ mode }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isSuperAdmin = mode === "super-admin";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const result = await signIn("credentials", {
        email: email.trim().toLowerCase(),
        password,
        loginType: mode,
        redirect: false,
      });

      if (result?.error) {
        const code = result.code || result.error;
        setError(ERROR_MESSAGES[code] ?? "Invalid email or password.");
        setLoading(false);
        return;
      }

      const session = await getSession();
      const role = session?.user?.role;
      if (role && ROLE_DASHBOARDS[role]) {
        router.push(ROLE_DASHBOARDS[role]);
        router.refresh();
      } else {
        router.push(isSuperAdmin ? "/super-admin/dashboard" : "/ca/dashboard");
        router.refresh();
      }
    } catch {
      setError("An unexpected error occurred while signing in.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 px-4 py-12">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
        <div className="flex flex-col items-center text-center mb-8">
          <div
            className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 ${
              isSuperAdmin
                ? "bg-slate-900 text-indigo-400"
                : "bg-indigo-600 text-white"
            }`}
          >
            <Shield className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isSuperAdmin ? "Super Admin Portal" : "Sign in to CA Portal"}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {isSuperAdmin
              ? "Bharatgodam Solutions — Platform Control"
              : "CA Admin, Manager & Staff Authentication"}
          </p>
        </div>

        {error && (
          <div className="mb-6 flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={isSuperAdmin ? "superadmin@bharatgodam.com" : "you@cafirm.com"}
                className="w-full pl-9 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-9 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`w-full py-2.5 px-4 rounded-lg text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors disabled:opacity-60 ${
              isSuperAdmin
                ? "bg-slate-900 hover:bg-slate-800"
                : "bg-indigo-600 hover:bg-indigo-700"
            }`}
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        {!isSuperAdmin ? (
          <div className="mt-6 pt-6 border-t border-slate-200 text-center space-y-2 text-sm text-slate-600">
            <p>
              New CA Firm?{" "}
              <Link
                href="/register"
                className="font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Register your firm
              </Link>
            </p>
            <p className="text-xs text-slate-400">
              Platform Administrator?{" "}
              <Link href="/super-admin/login" className="underline hover:text-slate-600">
                Super Admin Login
              </Link>
            </p>
          </div>
        ) : (
          <div className="mt-6 pt-6 border-t border-slate-200 text-center text-xs text-slate-500">
            <Link href="/login" className="underline hover:text-slate-700">
              Back to CA / Manager / Staff Login
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
