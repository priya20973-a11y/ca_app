import { config } from "dotenv";
config({ path: ".env.local" });
config();

import assert from "node:assert/strict";
import mongoose from "mongoose";
import { connectDB } from "../lib/mongodb";
import {
  UserModel,
  FirmModel,
  CAApplicationModel,
  UserPermissionModel,
  RolePermissionModel,
  ManagerStaffModel,
  ActivityLogModel,
} from "../models";

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";

class CookieClient {
  private cookies = new Map<string, string>();

  private updateCookies(res: Response) {
    const setCookies =
      typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : [];
    for (const raw of setCookies) {
      const [pair] = raw.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) {
        const name = pair.slice(0, eq).trim();
        const val = pair.slice(eq + 1).trim();
        if (val === "" || val === "deleted") {
          this.cookies.delete(name);
        } else {
          this.cookies.set(name, val);
        }
      }
    }
  }

  private cookieHeader(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }

  async fetch(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    const cookieStr = this.cookieHeader();
    if (cookieStr) headers.set("cookie", cookieStr);
    const res = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers,
      redirect: "manual",
    });
    this.updateCookies(res);
    return res;
  }

  async login(email: string, password: string, loginType: "standard" | "super-admin") {
    const csrfRes = await this.fetch("/api/auth/csrf");
    assert.equal(csrfRes.status, 200, "CSRF endpoint should return 200");
    const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };

    const body = new URLSearchParams({
      csrfToken,
      email,
      password,
      loginType,
      json: "true",
    });

    const res = await this.fetch("/api/auth/callback/credentials", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });

    return res;
  }

  async logout() {
    const csrfRes = await this.fetch("/api/auth/csrf");
    const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
    const body = new URLSearchParams({ csrfToken, json: "true" });
    return this.fetch("/api/auth/signout", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
  }
}

async function runTests() {
  const suffix = Date.now();
  const firmAEmail = `ca-firm-a-${suffix}@test.local`;
  const firmBEmail = `ca-firm-b-${suffix}@test.local`;
  const mgrAEmail = `mgr-a-${suffix}@test.local`;
  const staffA1Email = `staff-a1-${suffix}@test.local`;
  const staffA2Email = `staff-a2-${suffix}@test.local`;
  const password = "TestPassword@123";

  console.log("Running 13-step E2E Authentication & RBAC Test Suite against", BASE_URL);

  // 1. Super Admin Login
  const saClient = new CookieClient();
  const saLoginRes = await saClient.login(
    process.env.SUPER_ADMIN_EMAIL || "superadmin@bharatgodam.com",
    process.env.SUPER_ADMIN_PASSWORD || "SuperAdmin@2026!",
    "super-admin"
  );
  assert.ok(saLoginRes.status < 400, "1. Super Admin login should succeed");
  const saOverviewRes = await saClient.fetch("/api/super-admin/overview");
  assert.equal(saOverviewRes.status, 200, "1. Super Admin overview should return 200");
  console.log("✓ 1. Super Admin login & portal access verified");

  // 2. CA Registration + Duplicate Email Check
  const pubClient = new CookieClient();
  const regRes = await pubClient.fetch("/api/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      firmName: `Test CA Firm A ${suffix}`,
      ownerName: "CA Owner A",
      email: firmAEmail,
      mobile: "9876543210",
      password,
      confirmPassword: password,
      firmAddress: "101 Test Plaza, Mumbai",
    }),
  });
  assert.equal(regRes.status, 201, "2. CA registration should return 201");
  const regData = (await regRes.json()) as { application: { id: string; status: string } };
  assert.equal(regData.application.status, "PENDING");

  const dupRes = await pubClient.fetch("/api/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      firmName: "Duplicate Firm",
      ownerName: "Dup",
      email: firmAEmail,
      mobile: "9876543211",
      password,
      confirmPassword: password,
      firmAddress: "Dup Address",
    }),
  });
  assert.equal(dupRes.status, 409, "2. Duplicate email registration must be rejected");
  console.log("✓ 2. CA registration & duplicate email prevention verified");

  // 3. Pending CA Login Restriction
  const pendingLoginClient = new CookieClient();
  const pendingRes = await pendingLoginClient.login(firmAEmail, password, "standard");
  const pendingLoc = pendingRes.headers.get("location") || "";
  assert.ok(
    pendingLoc.includes("PENDING_APPROVAL") || pendingRes.status === 401,
    "3. Pending CA login must be blocked"
  );
  const pendingSessionRes = await pendingLoginClient.fetch("/api/ca/overview");
  assert.equal(pendingSessionRes.status, 401, "3. Pending CA must have no active session");
  console.log("✓ 3. Pending CA login restriction verified");

  // 4. Super Admin Approval (creates Firm + CA_ADMIN)
  const approveRes = await saClient.fetch(
    `/api/super-admin/ca-requests/${regData.application.id}/approve`,
    { method: "POST" }
  );
  assert.equal(approveRes.status, 200, "4. Super Admin approval should return 200");
  const approveData = (await approveRes.json()) as {
    firm: { id: string; firmId: string };
    caUser: { id: string };
  };
  assert.ok(approveData.firm.firmId.startsWith("CA-"), "4. Unique firmId generated");
  console.log("✓ 4. Super Admin approval & Firm/CA_ADMIN creation verified");

  // 5. Approved CA Login
  const caClient = new CookieClient();
  await caClient.login(firmAEmail, password, "standard");
  const caOvRes = await caClient.fetch("/api/ca/overview");
  assert.equal(caOvRes.status, 200, "5. Approved CA should access /api/ca/overview");
  console.log("✓ 5. Approved CA login & dashboard access verified");

  // 6. CA creates Manager
  const mgrRes = await caClient.fetch("/api/ca/managers", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Manager A",
      email: mgrAEmail,
      mobile: "9876500001",
      password,
    }),
  });
  assert.equal(mgrRes.status, 201, "6. CA creates Manager");
  const mgrData = (await mgrRes.json()) as { manager: { id: string } };
  console.log("✓ 6. CA creates Manager verified");

  // 7. CA creates Staff (unassigned to Manager A, to test Manager isolation later)
  const staff1Res = await caClient.fetch("/api/ca/staff", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "CA Direct Staff A1",
      email: staffA1Email,
      mobile: "9876500002",
      password,
    }),
  });
  assert.equal(staff1Res.status, 201, "7. CA creates Staff");
  const staff1Data = (await staff1Res.json()) as { staff: { id: string } };
  console.log("✓ 7. CA creates Staff verified");

  // 8. Manager Login & Manager creates Staff
  const mgrClient = new CookieClient();
  await mgrClient.login(mgrAEmail, password, "standard");
  const staff2Res = await mgrClient.fetch("/api/manager/staff", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Manager Assigned Staff A2",
      email: staffA2Email,
      mobile: "9876500003",
      password,
    }),
  });
  assert.equal(staff2Res.status, 201, "8. Manager creates assigned Staff");
  const staff2Data = (await staff2Res.json()) as { staff: { id: string } };

  // Manager cannot access CA Direct Staff A1
  const unauthStaffPatch = await mgrClient.fetch(`/api/manager/staff/${staff1Data.staff.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Hack" }),
  });
  assert.equal(unauthStaffPatch.status, 403, "8. Manager cannot edit unassigned staff");
  console.log("✓ 8. Manager creates Staff & unassigned staff isolation verified");

  // 9. Manager assigns ONLY authorized permissions
  const caPermsRes = await caClient.fetch("/api/ca/permissions");
  const caPermsData = (await caPermsRes.json()) as {
    permissions: Array<{ id: string; code: string }>;
  };
  const allowedPerm = caPermsData.permissions[0];
  const forbiddenPerm = caPermsData.permissions[1];

  // CA grants only allowedPerm to Manager A
  const grantMgrRes = await caClient.fetch("/api/ca/permissions", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      targetUserId: mgrData.manager.id,
      permissionIds: [allowedPerm.id],
    }),
  });
  assert.equal(grantMgrRes.status, 200);

  // Manager assigns allowedPerm to Staff A2 -> 200
  const mgrAssignOk = await mgrClient.fetch("/api/manager/permissions", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      targetUserId: staff2Data.staff.id,
      permissionIds: [allowedPerm.id],
    }),
  });
  assert.equal(mgrAssignOk.status, 200, "9. Manager can assign CA-authorized permission");

  // Manager tries to assign forbiddenPerm to Staff A2 -> 403
  const mgrAssignFail = await mgrClient.fetch("/api/manager/permissions", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      targetUserId: staff2Data.staff.id,
      permissionIds: [forbiddenPerm.id],
    }),
  });
  assert.equal(mgrAssignFail.status, 403, "9. Manager cannot assign unauthorized permission");
  console.log("✓ 9. Manager permission delegation boundary verified");

  // 10. Staff Login & Permission Restrictions
  const staffClient = new CookieClient();
  await staffClient.login(staffA2Email, password, "standard");
  const staffOvRes = await staffClient.fetch("/api/staff/overview");
  assert.equal(staffOvRes.status, 200);
  const staffOvData = (await staffOvRes.json()) as {
    permissions: Array<{ id: string; code: string }>;
  };
  assert.equal(staffOvData.permissions.length, 1);
  assert.equal(staffOvData.permissions[0].id, allowedPerm.id);

  const staffTryCa = await staffClient.fetch("/api/ca/managers");
  assert.equal(staffTryCa.status, 403, "10. Staff blocked from CA Admin routes");
  const staffTryMgr = await staffClient.fetch("/api/manager/staff");
  assert.equal(staffTryMgr.status, 403, "10. Staff blocked from Manager routes");
  console.log("✓ 10. Staff login & RBAC restrictions verified");

  // 11. Cross-firm Data Isolation (Firm B)
  const regBRes = await pubClient.fetch("/api/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      firmName: `Test CA Firm B ${suffix}`,
      ownerName: "CA Owner B",
      email: firmBEmail,
      mobile: "9876543220",
      password,
      confirmPassword: password,
      firmAddress: "202 Test Plaza, Delhi",
    }),
  });
  const regBData = (await regBRes.json()) as { application: { id: string } };
  const approveBRes = await saClient.fetch(
    `/api/super-admin/ca-requests/${regBData.application.id}/approve`,
    { method: "POST" }
  );
  const approveBData = (await approveBRes.json()) as { firm: { id: string } };

  const caBClient = new CookieClient();
  await caBClient.login(firmBEmail, password, "standard");
  const crossFirmPatch = await caBClient.fetch(`/api/ca/users/${mgrData.manager.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Cross Firm Hack" }),
  });
  assert.equal(crossFirmPatch.status, 404, "11. Cross-firm user modification blocked");
  console.log("✓ 11. Cross-firm data isolation verified");

  // 12. Account Suspension & Deactivation
  const suspendRes = await saClient.fetch(
    `/api/super-admin/ca-accounts/${approveData.firm.id}/status`,
    {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "SUSPENDED" }),
    }
  );
  assert.equal(suspendRes.status, 200);

  // Existing CA session must immediately fail with 401
  const suspendedCaCheck = await caClient.fetch("/api/ca/overview");
  assert.equal(suspendedCaCheck.status, 401, "12. Suspended firm immediately revokes session");

  // Reactivate Firm A and deactivate Staff A2
  await saClient.fetch(`/api/super-admin/ca-accounts/${approveData.firm.id}/status`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status: "ACTIVE" }),
  });
  await caClient.fetch(`/api/ca/users/${staff2Data.staff.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status: "INACTIVE" }),
  });
  const deactivatedStaffCheck = await staffClient.fetch("/api/staff/overview");
  assert.equal(deactivatedStaffCheck.status, 401, "12. Deactivated staff session revoked");
  console.log("✓ 12. Account suspension & deactivation verified");

  // 13. Logout & Session Expiration
  await caClient.logout();
  const afterLogoutRes = await caClient.fetch("/api/ca/overview");
  assert.equal(afterLogoutRes.status, 401, "13. After logout, protected route returns 401");
  console.log("✓ 13. Logout & session invalidation verified");

  // Cleanup test records from MongoDB
  await connectDB();
  const firmIds = [
    new mongoose.Types.ObjectId(approveData.firm.id),
    new mongoose.Types.ObjectId(approveBData.firm.id),
  ];
  await Promise.all([
    ActivityLogModel.deleteMany({ firmId: { $in: firmIds } }),
    ManagerStaffModel.deleteMany({ firmId: { $in: firmIds } }),
    UserPermissionModel.deleteMany({ firmId: { $in: firmIds } }),
    RolePermissionModel.deleteMany({ firmId: { $in: firmIds } }),
    UserModel.deleteMany({ firmId: { $in: firmIds } }),
    FirmModel.deleteMany({ _id: { $in: firmIds } }),
    CAApplicationModel.deleteMany({ email: { $in: [firmAEmail, firmBEmail] } }),
  ]);
  await mongoose.disconnect();

  console.log("\nALL 13 E2E TESTS PASSED!");
}

runTests().catch((err) => {
  console.error("E2E TEST FAILED:", err);
  process.exit(1);
});
