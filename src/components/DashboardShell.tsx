"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  LayoutDashboard,
  Users,
  UserCheck,
  ShieldCheck,
  Building2,
  ClipboardList,
  LogOut,
  Menu,
  X,
  ShieldAlert,
  Briefcase,
  Layers,
  FolderKanban,
  BarChart3,
  CheckSquare,
  ListTodo,
  Repeat,
  Clock,
  FileSpreadsheet,
  FileText,
  Receipt,
  IndianRupee,
  UserCircle,
} from "lucide-react";
import type { Role } from "@/lib/db-types";
import { ROLE_LABELS } from "@/lib/auth-constants";
import { NotificationBell } from "@/components/tasks/NotificationBell";

interface NavItem {
  label: string;
  href: string;
  icon:
    | "dashboard"
    | "requests"
    | "firms"
    | "managers"
    | "staff"
    | "permissions"
    | "clients"
    | "services"
    | "categories"
    | "reports"
    | "mywork"
    | "tasks"
    | "recurring"
    | "activity"
    | "taskreports"
    | "documents"
    | "invoices"
    | "financials"
    | "profile";
}

const ROLE_NAV: Record<Role, NavItem[]> = {
  SUPER_ADMIN: [
    { label: "Overview", href: "/super-admin/dashboard", icon: "dashboard" },
    { label: "CA Requests", href: "/super-admin/ca-requests", icon: "requests" },
    { label: "CA Accounts & Users", href: "/super-admin/ca-accounts", icon: "firms" },
  ],
  CA_ADMIN: [
    { label: "Dashboard", href: "/ca/dashboard", icon: "dashboard" },
    { label: "My Work", href: "/tasks/my-work", icon: "mywork" },
    { label: "Tasks", href: "/tasks", icon: "tasks" },
    { label: "Staff Activity", href: "/tasks/activity", icon: "activity" },
    { label: "Recurring Tasks", href: "/tasks/recurring", icon: "recurring" },
    { label: "Task Reports", href: "/tasks/reports", icon: "taskreports" },
    { label: "Clients", href: "/clients", icon: "clients" },
    { label: "Services", href: "/services", icon: "services" },
    { label: "Categories", href: "/service-categories", icon: "categories" },
    { label: "Documents", href: "/documents", icon: "documents" },
    { label: "Invoices", href: "/invoices", icon: "invoices" },
    { label: "Financials", href: "/financials", icon: "financials" },
    { label: "Reports", href: "/ca/reports", icon: "reports" },
    { label: "Managers", href: "/ca/managers", icon: "managers" },
    { label: "Staff", href: "/ca/staff", icon: "staff" },
    { label: "Permissions", href: "/ca/permissions", icon: "permissions" },
    { label: "Profile", href: "/ca/profile", icon: "profile" },
  ],
  MANAGER: [
    { label: "Dashboard", href: "/manager/dashboard", icon: "dashboard" },
    { label: "My Work", href: "/tasks/my-work", icon: "mywork" },
    { label: "Tasks", href: "/tasks", icon: "tasks" },
    { label: "Staff Activity", href: "/tasks/activity", icon: "activity" },
    { label: "Recurring Tasks", href: "/tasks/recurring", icon: "recurring" },
    { label: "Task Reports", href: "/tasks/reports", icon: "taskreports" },
    { label: "Clients", href: "/clients", icon: "clients" },
    { label: "Services", href: "/services", icon: "services" },
    { label: "Categories", href: "/service-categories", icon: "categories" },
    { label: "Documents", href: "/documents", icon: "documents" },
    { label: "Invoices", href: "/invoices", icon: "invoices" },
    { label: "Financials", href: "/financials", icon: "financials" },
    { label: "Assigned Staff", href: "/manager/staff", icon: "staff" },
    { label: "Permissions", href: "/manager/permissions", icon: "permissions" },
  ],
  STAFF: [
    { label: "Dashboard", href: "/staff/dashboard", icon: "dashboard" },
    { label: "My Work", href: "/tasks/my-work", icon: "mywork" },
    { label: "My Tasks", href: "/tasks", icon: "tasks" },
    { label: "My Activity", href: "/tasks/activity", icon: "activity" },
    { label: "Task Reports", href: "/tasks/reports", icon: "taskreports" },
    { label: "Clients", href: "/clients", icon: "clients" },
    { label: "Services", href: "/services", icon: "services" },
    { label: "Categories", href: "/service-categories", icon: "categories" },
    { label: "Documents", href: "/documents", icon: "documents" },
    { label: "Invoices", href: "/invoices", icon: "invoices" },
    { label: "Financials", href: "/financials", icon: "financials" },
  ],
};

function NavIcon({ name }: { name: NavItem["icon"] }) {
  switch (name) {
    case "dashboard":
      return <LayoutDashboard className="w-4 h-4" />;
    case "requests":
      return <ClipboardList className="w-4 h-4" />;
    case "firms":
      return <Building2 className="w-4 h-4" />;
    case "managers":
      return <UserCheck className="w-4 h-4" />;
    case "staff":
      return <Users className="w-4 h-4" />;
    case "permissions":
      return <ShieldCheck className="w-4 h-4" />;
    case "clients":
      return <Briefcase className="w-4 h-4" />;
    case "services":
      return <Layers className="w-4 h-4" />;
    case "categories":
      return <FolderKanban className="w-4 h-4" />;
    case "reports":
      return <BarChart3 className="w-4 h-4" />;
    case "mywork":
      return <CheckSquare className="w-4 h-4" />;
    case "tasks":
      return <ListTodo className="w-4 h-4" />;
    case "recurring":
      return <Repeat className="w-4 h-4" />;
    case "activity":
      return <Clock className="w-4 h-4" />;
    case "taskreports":
      return <FileSpreadsheet className="w-4 h-4" />;
    case "documents":
      return <FileText className="w-4 h-4" />;
    case "invoices":
      return <Receipt className="w-4 h-4" />;
    case "financials":
      return <IndianRupee className="w-4 h-4" />;
    case "profile":
      return <UserCircle className="w-4 h-4" />;
  }
}

interface DashboardShellProps {
  user: {
    name: string;
    email: string;
    role: Role;
    firmCode: string | null;
    firmName: string | null;
  };
  children: React.ReactNode;
}

export function DashboardShell({ user, children }: DashboardShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const navItems = ROLE_NAV[user.role] ?? [];
  const isSuperAdmin = user.role === "SUPER_ADMIN";

  useEffect(() => {
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, []);

  async function handleSignOut() {
    setSigningOut(true);
    await signOut({
      callbackUrl: isSuperAdmin ? "/super-admin/login" : "/login",
    });
  }

  return (
    <div className="h-screen w-full overflow-hidden flex bg-slate-50">
      {/* Sidebar */}
      <aside
        className={`max-lg:fixed max-lg:inset-y-0 max-lg:left-0 z-40 w-64 h-screen overflow-y-auto overscroll-contain shrink-0 bg-slate-900 text-slate-100 flex flex-col transition-transform duration-200 lg:sticky lg:top-0 lg:translate-x-0 print:hidden ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="px-5 py-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              {isSuperAdmin ? (
                <ShieldAlert className="w-5 h-5 text-indigo-400" />
              ) : (
                <Building2 className="w-5 h-5 text-indigo-400" />
              )}
              <span className="font-semibold text-sm tracking-tight text-white">
                Bharatgodam CA
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1 truncate max-w-[180px]">
              {isSuperAdmin
                ? "Platform Administration"
                : user.firmName || "CA Firm Workspace"}
            </p>
            {user.firmCode && (
              <span className="inline-block mt-1.5 text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-indigo-300 border border-slate-700">
                {user.firmCode}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? "bg-indigo-600 text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <NavIcon name={item.icon} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800">
          <div className="mb-3">
            <p className="text-xs font-medium text-indigo-300 uppercase tracking-wider">
              {ROLE_LABELS[user.role]}
            </p>
            <p className="text-sm font-medium text-white truncate mt-0.5">{user.name}</p>
            <p className="text-xs text-slate-400 truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors disabled:opacity-60"
          >
            <LogOut className="w-4 h-4" />
            {signingOut ? "Signing out..." : "Sign Out"}
          </button>
        </div>
      </aside>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto overscroll-contain">
        <header className="shrink-0 bg-white border-b border-slate-200 px-4 lg:px-8 py-2.5 flex items-center justify-between print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-semibold text-slate-900">
              {ROLE_LABELS[user.role]} Portal
            </span>
          </div>
          {!isSuperAdmin && <NotificationBell />}
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
