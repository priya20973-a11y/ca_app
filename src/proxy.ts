import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import type { Role } from "@/lib/db-types";
import { ROLE_DASHBOARDS } from "@/lib/auth-constants";

const AUTH_PAGES = ["/login", "/register", "/super-admin/login"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow API auth and public endpoints through (API routes enforce their own RBAC)
  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  const token = await getToken({
    req: request,
    secret: process.env.AUTH_SECRET,
  });

  const role = token?.role as Role | undefined;

  // Redirect authenticated users away from login/register pages to their dashboard
  if (token && role && AUTH_PAGES.includes(pathname)) {
    return NextResponse.redirect(new URL(ROLE_DASHBOARDS[role], request.url));
  }

  // Protected route prefixes
  if (pathname.startsWith("/super-admin") && pathname !== "/super-admin/login") {
    if (!token || !role) {
      return NextResponse.redirect(new URL("/super-admin/login", request.url));
    }
    if (role !== "SUPER_ADMIN") {
      return NextResponse.redirect(new URL(ROLE_DASHBOARDS[role], request.url));
    }
  }

  if (pathname.startsWith("/ca")) {
    if (!token || !role) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (role !== "CA_ADMIN") {
      return NextResponse.redirect(new URL(ROLE_DASHBOARDS[role], request.url));
    }
  }

  if (pathname.startsWith("/manager")) {
    if (!token || !role) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (role !== "MANAGER") {
      return NextResponse.redirect(new URL(ROLE_DASHBOARDS[role], request.url));
    }
  }

  if (pathname.startsWith("/staff")) {
    if (!token || !role) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (role !== "STAFF") {
      return NextResponse.redirect(new URL(ROLE_DASHBOARDS[role], request.url));
    }
  }

  if (
    pathname.startsWith("/clients") ||
    pathname.startsWith("/services") ||
    pathname.startsWith("/service-categories")
  ) {
    if (!token || !role) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (role === "SUPER_ADMIN") {
      return NextResponse.redirect(new URL(ROLE_DASHBOARDS[role], request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
