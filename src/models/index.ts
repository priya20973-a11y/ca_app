import mongoose, { Schema, Model } from "mongoose";
import {
  Role,
  AccountStatus,
  ApplicationStatus,
  PermissionAction,
  ClientType,
  BillingType,
  AssignmentStatus,
} from "@/lib/db-types";

export interface IFirm {
  _id: mongoose.Types.ObjectId;
  firmId: string;
  name: string;
  ownerName: string;
  email: string;
  mobile: string;
  address: string;
  status: AccountStatus;
  createdAt: Date;
  updatedAt: Date;
}

const FirmSchema = new Schema<IFirm>(
  {
    firmId: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    ownerName: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    mobile: { type: String, required: true },
    address: { type: String, required: true },
    status: {
      type: String,
      enum: Object.values(AccountStatus),
      default: AccountStatus.ACTIVE,
      index: true,
    },
  },
  { timestamps: true }
);

export interface ICAApplication {
  _id: mongoose.Types.ObjectId;
  firmName: string;
  ownerName: string;
  email: string;
  mobile: string;
  passwordHash: string;
  firmAddress: string;
  status: ApplicationStatus;
  rejectionReason: string | null;
  reviewedById: mongoose.Types.ObjectId | null;
  reviewedAt: Date | null;
  approvedFirmId: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const CAApplicationSchema = new Schema<ICAApplication>(
  {
    firmName: { type: String, required: true },
    ownerName: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    mobile: { type: String, required: true },
    passwordHash: { type: String, required: true },
    firmAddress: { type: String, required: true },
    status: {
      type: String,
      enum: Object.values(ApplicationStatus),
      default: ApplicationStatus.PENDING,
      index: true,
    },
    rejectionReason: { type: String, default: null },
    reviewedById: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    approvedFirmId: { type: Schema.Types.ObjectId, ref: "Firm", default: null },
  },
  { timestamps: true }
);
CAApplicationSchema.index({ createdAt: -1 });

export interface IUser {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  mobile: string | null;
  passwordHash: string;
  role: Role;
  status: AccountStatus;
  firmId: mongoose.Types.ObjectId | null;
  createdById: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    mobile: { type: String, default: null },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: Object.values(Role), required: true, index: true },
    status: {
      type: String,
      enum: Object.values(AccountStatus),
      default: AccountStatus.ACTIVE,
    },
    firmId: { type: Schema.Types.ObjectId, ref: "Firm", default: null },
    createdById: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);
UserSchema.index({ firmId: 1, role: 1 });
UserSchema.index({ firmId: 1, status: 1 });

export interface IPermission {
  _id: mongoose.Types.ObjectId;
  module: string;
  action: PermissionAction;
  code: string;
  description: string | null;
  createdAt: Date;
}

const PermissionSchema = new Schema<IPermission>(
  {
    module: { type: String, required: true, index: true },
    action: { type: String, enum: Object.values(PermissionAction), required: true },
    code: { type: String, required: true, unique: true },
    description: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
PermissionSchema.index({ module: 1, action: 1 }, { unique: true });

export interface IRolePermission {
  _id: mongoose.Types.ObjectId;
  role: Role;
  firmId: mongoose.Types.ObjectId | null;
  permissionId: mongoose.Types.ObjectId;
  createdAt: Date;
}

const RolePermissionSchema = new Schema<IRolePermission>(
  {
    role: { type: String, enum: Object.values(Role), required: true },
    firmId: { type: Schema.Types.ObjectId, ref: "Firm", default: null },
    permissionId: { type: Schema.Types.ObjectId, ref: "Permission", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
RolePermissionSchema.index({ role: 1, permissionId: 1, firmId: 1 }, { unique: true });
RolePermissionSchema.index({ firmId: 1, role: 1 });

export interface IUserPermission {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  permissionId: mongoose.Types.ObjectId;
  firmId: mongoose.Types.ObjectId;
  grantedById: mongoose.Types.ObjectId | null;
  createdAt: Date;
}

const UserPermissionSchema = new Schema<IUserPermission>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    permissionId: { type: Schema.Types.ObjectId, ref: "Permission", required: true },
    firmId: { type: Schema.Types.ObjectId, ref: "Firm", required: true },
    grantedById: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
UserPermissionSchema.index({ userId: 1, permissionId: 1 }, { unique: true });
UserPermissionSchema.index({ firmId: 1, userId: 1 });

export interface IManagerStaff {
  _id: mongoose.Types.ObjectId;
  managerId: mongoose.Types.ObjectId;
  staffId: mongoose.Types.ObjectId;
  firmId: mongoose.Types.ObjectId;
  assignedById: mongoose.Types.ObjectId | null;
  createdAt: Date;
}

const ManagerStaffSchema = new Schema<IManagerStaff>(
  {
    managerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    staffId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    firmId: { type: Schema.Types.ObjectId, ref: "Firm", required: true },
    assignedById: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
ManagerStaffSchema.index({ managerId: 1, staffId: 1 }, { unique: true });
ManagerStaffSchema.index({ firmId: 1, managerId: 1 });
ManagerStaffSchema.index({ firmId: 1, staffId: 1 });

export interface IActivityLog {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId | null;
  firmId: mongoose.Types.ObjectId | null;
  action: string;
  entityType: string;
  entityId: string | null;
  details: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: Date;
}

const ActivityLogSchema = new Schema<IActivityLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    firmId: { type: Schema.Types.ObjectId, ref: "Firm", default: null },
    action: { type: String, required: true, index: true },
    entityType: { type: String, required: true },
    entityId: { type: String, default: null },
    details: { type: Schema.Types.Mixed, default: null },
    ipAddress: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
ActivityLogSchema.index({ firmId: 1, createdAt: -1 });
ActivityLogSchema.index({ userId: 1, createdAt: -1 });

export const FirmModel: Model<IFirm> =
  mongoose.models.Firm || mongoose.model<IFirm>("Firm", FirmSchema);

export const CAApplicationModel: Model<ICAApplication> =
  mongoose.models.CAApplication ||
  mongoose.model<ICAApplication>("CAApplication", CAApplicationSchema);

export const UserModel: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>("User", UserSchema);

export const PermissionModel: Model<IPermission> =
  mongoose.models.Permission ||
  mongoose.model<IPermission>("Permission", PermissionSchema);

export const RolePermissionModel: Model<IRolePermission> =
  mongoose.models.RolePermission ||
  mongoose.model<IRolePermission>("RolePermission", RolePermissionSchema);

export const UserPermissionModel: Model<IUserPermission> =
  mongoose.models.UserPermission ||
  mongoose.model<IUserPermission>("UserPermission", UserPermissionSchema);

export const ManagerStaffModel: Model<IManagerStaff> =
  mongoose.models.ManagerStaff ||
  mongoose.model<IManagerStaff>("ManagerStaff", ManagerStaffSchema);

export const ActivityLogModel: Model<IActivityLog> =
  mongoose.models.ActivityLog ||
  mongoose.model<IActivityLog>("ActivityLog", ActivityLogSchema);

// ---------------------------------------------------------------------------
// Client Management, Service Categories, Services & Client-Service Mapping
// ---------------------------------------------------------------------------

export interface IClient {
  _id: mongoose.Types.ObjectId;
  firmId: mongoose.Types.ObjectId;
  clientId: string;
  name: string;
  contactPersonName?: string | null;
  clientType: ClientType;
  mobile: string;
  email: string | null;
  pan: string | null;
  gstin: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  assignedManagerIds: mongoose.Types.ObjectId[];
  assignedStaffIds: mongoose.Types.ObjectId[];
  status: AccountStatus;
  createdById: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const ClientSchema = new Schema<IClient>(
  {
    firmId: { type: Schema.Types.ObjectId, ref: "Firm", required: true, index: true },
    clientId: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    contactPersonName: { type: String, default: null, trim: true },
    clientType: { type: String, enum: Object.values(ClientType), required: true },
    mobile: { type: String, required: true, trim: true },
    email: { type: String, default: null, lowercase: true, trim: true },
    pan: { type: String, default: null, uppercase: true, trim: true },
    gstin: { type: String, default: null, uppercase: true, trim: true },
    address: { type: String, default: null },
    city: { type: String, default: null },
    state: { type: String, default: null },
    pincode: { type: String, default: null },
    assignedManagerIds: [{ type: Schema.Types.ObjectId, ref: "User" }],
    assignedStaffIds: [{ type: Schema.Types.ObjectId, ref: "User" }],
    status: {
      type: String,
      enum: [AccountStatus.ACTIVE, AccountStatus.INACTIVE],
      default: AccountStatus.ACTIVE,
      index: true,
    },
    createdById: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);
ClientSchema.index({ firmId: 1, clientId: 1 }, { unique: true });
ClientSchema.index({ firmId: 1, name: 1 });

export interface IClientDocument {
  _id: mongoose.Types.ObjectId;
  firmId: mongoose.Types.ObjectId;
  clientId: mongoose.Types.ObjectId;
  title: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  filePath: string;
  uploadedById: mongoose.Types.ObjectId | null;
  createdAt: Date;
}

const ClientDocumentSchema = new Schema<IClientDocument>(
  {
    firmId: { type: Schema.Types.ObjectId, ref: "Firm", required: true, index: true },
    clientId: { type: Schema.Types.ObjectId, ref: "Client", required: true, index: true },
    title: { type: String, required: true, trim: true },
    fileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    filePath: { type: String, required: true },
    uploadedById: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export interface IServiceCategory {
  _id: mongoose.Types.ObjectId;
  firmId: mongoose.Types.ObjectId;
  name: string;
  description: string | null;
  isActive: boolean;
  createdById: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const ServiceCategorySchema = new Schema<IServiceCategory>(
  {
    firmId: { type: Schema.Types.ObjectId, ref: "Firm", required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: null },
    isActive: { type: Boolean, default: true },
    createdById: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);
ServiceCategorySchema.index({ firmId: 1, name: 1 }, { unique: true });

export interface IService {
  _id: mongoose.Types.ObjectId;
  firmId: mongoose.Types.ObjectId;
  serviceId: string;
  name: string;
  categoryId: mongoose.Types.ObjectId;
  description: string | null;
  defaultFees: number;
  billingType: BillingType;
  dueDateRule: string | null;
  status: AccountStatus;
  createdById: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const ServiceSchema = new Schema<IService>(
  {
    firmId: { type: Schema.Types.ObjectId, ref: "Firm", required: true, index: true },
    serviceId: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "ServiceCategory",
      required: true,
      index: true,
    },
    description: { type: String, default: null },
    defaultFees: { type: Number, required: true, min: 0 },
    billingType: { type: String, enum: Object.values(BillingType), required: true },
    dueDateRule: { type: String, default: null },
    status: {
      type: String,
      enum: [AccountStatus.ACTIVE, AccountStatus.INACTIVE],
      default: AccountStatus.ACTIVE,
      index: true,
    },
    createdById: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);
ServiceSchema.index({ firmId: 1, serviceId: 1 }, { unique: true });
ServiceSchema.index({ firmId: 1, name: 1 });

export interface IClientService {
  _id: mongoose.Types.ObjectId;
  firmId: mongoose.Types.ObjectId;
  clientId: mongoose.Types.ObjectId;
  serviceId: mongoose.Types.ObjectId;
  fees: number;
  billingFrequency: BillingType;
  startDate: Date;
  endDate: Date | null;
  dueDate: Date | null;
  assignedManagerId: mongoose.Types.ObjectId | null;
  assignedStaffId: mongoose.Types.ObjectId | null;
  status: AssignmentStatus;
  notes: string | null;
  createdById: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const ClientServiceSchema = new Schema<IClientService>(
  {
    firmId: { type: Schema.Types.ObjectId, ref: "Firm", required: true, index: true },
    clientId: { type: Schema.Types.ObjectId, ref: "Client", required: true, index: true },
    serviceId: { type: Schema.Types.ObjectId, ref: "Service", required: true, index: true },
    fees: { type: Number, required: true, min: 0 },
    billingFrequency: { type: String, enum: Object.values(BillingType), required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, default: null },
    dueDate: { type: Date, default: null, index: true },
    assignedManagerId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    assignedStaffId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    status: {
      type: String,
      enum: Object.values(AssignmentStatus),
      default: AssignmentStatus.ACTIVE,
      index: true,
    },
    notes: { type: String, default: null },
    createdById: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);
ClientServiceSchema.index({ firmId: 1, clientId: 1, serviceId: 1, status: 1 });

export const ClientModel: Model<IClient> =
  mongoose.models.Client || mongoose.model<IClient>("Client", ClientSchema);

export const ClientDocumentModel: Model<IClientDocument> =
  mongoose.models.ClientDocument ||
  mongoose.model<IClientDocument>("ClientDocument", ClientDocumentSchema);

export const ServiceCategoryModel: Model<IServiceCategory> =
  mongoose.models.ServiceCategory ||
  mongoose.model<IServiceCategory>("ServiceCategory", ServiceCategorySchema);

export const ServiceModel: Model<IService> =
  mongoose.models.Service || mongoose.model<IService>("Service", ServiceSchema);

export const ClientServiceModel: Model<IClientService> =
  mongoose.models.ClientService ||
  mongoose.model<IClientService>("ClientService", ClientServiceSchema);
