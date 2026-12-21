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
  ClientModel,
  ClientDocumentModel,
  ServiceCategoryModel,
  ServiceModel,
  ClientServiceModel,
} from "../models";

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3056";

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
        if (val === "" || val === "deleted") this.cookies.delete(name);
        else this.cookies.set(name, val);
      }
    }
  }

  async fetch(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    const cookieStr = Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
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
    const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
    const body = new URLSearchParams({
      csrfToken,
      email,
      password,
      loginType,
      json: "true",
    });
    return this.fetch("/api/auth/callback/credentials", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
  }
}

async function runTests() {
  const suffix = Date.now();
  const firmAEmail = `cs-firm-a-${suffix}@test.local`;
  const firmBEmail = `cs-firm-b-${suffix}@test.local`;
  const staffAEmail = `cs-staff-a-${suffix}@test.local`;
  const password = "TestPassword@123";

  console.log("Running Client & Service Management E2E Tests against", BASE_URL);

  const saClient = new CookieClient();
  await saClient.login(
    process.env.SUPER_ADMIN_EMAIL || "superadmin@bharatgodam.com",
    process.env.SUPER_ADMIN_PASSWORD || "SuperAdmin@2026!",
    "super-admin"
  );

  // Register & approve Firm A and Firm B
  const pubClient = new CookieClient();
  const regARes = await pubClient.fetch("/api/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      firmName: `CS Firm A ${suffix}`,
      ownerName: "CA A",
      email: firmAEmail,
      mobile: "9876543210",
      password,
      confirmPassword: password,
      firmAddress: "Mumbai",
    }),
  });
  const regA = (await regARes.json()) as { application: { id: string } };
  const appARes = await saClient.fetch(
    `/api/super-admin/ca-requests/${regA.application.id}/approve`,
    { method: "POST" }
  );
  const appA = (await appARes.json()) as { firm: { id: string } };

  const regBRes = await pubClient.fetch("/api/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      firmName: `CS Firm B ${suffix}`,
      ownerName: "CA B",
      email: firmBEmail,
      mobile: "9876543220",
      password,
      confirmPassword: password,
      firmAddress: "Delhi",
    }),
  });
  const regB = (await regBRes.json()) as { application: { id: string } };
  const appBRes = await saClient.fetch(
    `/api/super-admin/ca-requests/${regB.application.id}/approve`,
    { method: "POST" }
  );
  const appB = (await appBRes.json()) as { firm: { id: string } };

  const caAClient = new CookieClient();
  await caAClient.login(firmAEmail, password, "standard");

  const caBClient = new CookieClient();
  await caBClient.login(firmBEmail, password, "standard");

  // 1. Service Categories auto-seeded + CRUD
  const catRes = await caAClient.fetch("/api/service-categories");
  assert.equal(catRes.status, 200);
  const catData = (await catRes.json()) as {
    categories: Array<{ id: string; name: string }>;
  };
  assert.ok(catData.categories.length >= 8, "1. Default 8 categories auto-seeded");
  const gstCat = catData.categories.find((c) => c.name === "GST")!;

  const newCatRes = await caAClient.fetch("/api/service-categories", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Custom Advisory", description: "Special" }),
  });
  assert.equal(newCatRes.status, 201);
  console.log("✓ 1. Service Categories auto-seeding & CRUD verified");

  // 2. Service Master CRUD + SRV-001 auto-ID
  const srvRes = await caAClient.fetch("/api/services", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Monthly GST Return",
      categoryId: gstCat.id,
      defaultFees: 2500,
      billingType: "MONTHLY",
      dueDateRule: "20th of every month",
    }),
  });
  assert.equal(srvRes.status, 201);
  const srvData = (await srvRes.json()) as {
    service: { id: string; serviceId: string };
  };
  assert.equal(srvData.service.serviceId, "SRV-001");
  console.log("✓ 2. Service Master creation & SRV-001 auto-ID verified");

  // 3. Client Management CRUD + CL-0001 auto-ID
  const cliRes = await caAClient.fetch("/api/clients", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Acme Traders Pvt Ltd",
      clientType: "PRIVATE_LIMITED",
      mobile: "9876500011",
      email: "acme@example.com",
      pan: "ABCDE1234F",
      gstin: "27ABCDE1234F1Z5",
      city: "Mumbai",
      state: "Maharashtra",
      pincode: "400001",
    }),
  });
  assert.equal(cliRes.status, 201);
  const cliData = (await cliRes.json()) as {
    client: { id: string; clientId: string };
  };
  assert.equal(cliData.client.clientId, "CL-0001");
  console.log("✓ 3. Client creation & CL-0001 auto-ID verified");

  // 4. Client-Service Mapping + duplicate active prevention + delete-service protection
  const mapRes = await caAClient.fetch("/api/client-services", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      clientId: cliData.client.id,
      assignments: [
        {
          serviceId: srvData.service.id,
          fees: 3000,
          billingFrequency: "MONTHLY",
          startDate: new Date().toISOString().slice(0, 10),
          dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
          status: "ACTIVE",
        },
      ],
    }),
  });
  assert.equal(mapRes.status, 201, "4. Assign service to client");

  // Duplicate active assignment must fail with 409 unless allowDuplicate=true
  const dupMapRes = await caAClient.fetch("/api/client-services", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      clientId: cliData.client.id,
      assignments: [
        {
          serviceId: srvData.service.id,
          fees: 3000,
          billingFrequency: "MONTHLY",
          startDate: new Date().toISOString().slice(0, 10),
          status: "ACTIVE",
        },
      ],
    }),
  });
  assert.equal(dupMapRes.status, 409, "4. Duplicate active assignment prevented");

  // Deleting an assigned service must fail with 409
  const delSrvFail = await caAClient.fetch(`/api/services/${srvData.service.id}`, {
    method: "DELETE",
  });
  assert.equal(delSrvFail.status, 409, "4. Assigned service deletion blocked");
  console.log("✓ 4. Client-Service Mapping, duplicate block & delete protection verified");

  // 5. CA-only Reports & Staff permission restriction
  const repRes = await caAClient.fetch("/api/ca/reports");
  assert.equal(repRes.status, 200);
  const repData = (await repRes.json()) as {
    kpis: { totalClients: number; activeAssignments: number; upcomingDeadlinesCount: number };
  };
  assert.equal(repData.kpis.totalClients, 1);
  assert.equal(repData.kpis.activeAssignments, 1);
  assert.equal(repData.kpis.upcomingDeadlinesCount, 1);

  // Create Staff without permissions -> blocked from /api/clients and /api/ca/reports
  await caAClient.fetch("/api/ca/staff", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "Staff A",
      email: staffAEmail,
      mobile: "9876500022",
      password,
    }),
  });
  const staffClient = new CookieClient();
  await staffClient.login(staffAEmail, password, "standard");
  const staffCliRes = await staffClient.fetch("/api/clients");
  assert.equal(staffCliRes.status, 403, "5. Staff without permission blocked");
  const staffRepRes = await staffClient.fetch("/api/ca/reports");
  assert.equal(staffRepRes.status, 403, "5. Staff blocked from CA-only reports");
  console.log("✓ 5. CA Reports & RBAC permission enforcement verified");

  // 6. Cross-Firm Isolation (Firm B cannot see or edit Firm A's client/service)
  const crossCliRes = await caBClient.fetch(`/api/clients/${cliData.client.id}`);
  assert.equal(crossCliRes.status, 404, "6. Firm B cannot view Firm A client");
  const crossSrvRes = await caBClient.fetch(`/api/services/${srvData.service.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Hacked" }),
  });
  assert.equal(crossSrvRes.status, 404, "6. Firm B cannot modify Firm A service");
  console.log("✓ 6. Cross-firm data isolation verified");

  // Cleanup test records
  await connectDB();
  const firmIds = [
    new mongoose.Types.ObjectId(appA.firm.id),
    new mongoose.Types.ObjectId(appB.firm.id),
  ];
  await Promise.all([
    ClientServiceModel.deleteMany({ firmId: { $in: firmIds } }),
    ClientDocumentModel.deleteMany({ firmId: { $in: firmIds } }),
    ClientModel.deleteMany({ firmId: { $in: firmIds } }),
    ServiceModel.deleteMany({ firmId: { $in: firmIds } }),
    ServiceCategoryModel.deleteMany({ firmId: { $in: firmIds } }),
    ActivityLogModel.deleteMany({ firmId: { $in: firmIds } }),
    ManagerStaffModel.deleteMany({ firmId: { $in: firmIds } }),
    UserPermissionModel.deleteMany({ firmId: { $in: firmIds } }),
    RolePermissionModel.deleteMany({ firmId: { $in: firmIds } }),
    UserModel.deleteMany({ firmId: { $in: firmIds } }),
    FirmModel.deleteMany({ _id: { $in: firmIds } }),
    CAApplicationModel.deleteMany({ email: { $in: [firmAEmail, firmBEmail] } }),
  ]);
  await mongoose.disconnect();

  console.log("\nALL CLIENT & SERVICE MANAGEMENT E2E TESTS PASSED!");
}

runTests().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
