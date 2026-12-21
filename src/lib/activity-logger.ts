import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { ActivityLogModel } from "@/models";

export interface ActivityLogInput {
  userId?: string | null;
  firmId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}

export async function logActivity(input: ActivityLogInput): Promise<void> {
  try {
    await connectDB();
    await ActivityLogModel.create({
      userId:
        input.userId && mongoose.isValidObjectId(input.userId)
          ? new mongoose.Types.ObjectId(input.userId)
          : null,
      firmId:
        input.firmId && mongoose.isValidObjectId(input.firmId)
          ? new mongoose.Types.ObjectId(input.firmId)
          : null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      details: input.details ?? null,
      ipAddress: input.ipAddress ?? null,
    });
  } catch (err) {
    console.error("[ActivityLog] Failed to record activity:", err);
  }
}
