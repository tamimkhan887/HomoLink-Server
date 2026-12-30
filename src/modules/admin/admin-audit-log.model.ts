import mongoose, { Schema, type InferSchemaType } from "mongoose";

export const ADMIN_ACTIONS = [
  "USER_BLOCKED",
  "USER_UNBLOCKED",
  "USER_ROLE_CHANGED",
  "DONATION_VERIFIED",
  "DONATION_REJECTED",
] as const;

export type AdminAction = (typeof ADMIN_ACTIONS)[number];

const adminAuditLogSchema = new Schema(
  {
    adminId: { type: String, required: true, trim: true, index: true },
    action: { type: String, required: true, enum: ADMIN_ACTIONS },
    targetType: {
      type: String,
      required: true,
      enum: ["user", "donation_record", "donation_request"],
    },
    targetId: { type: String, required: true, trim: true },
    reason: { type: String, trim: true, maxlength: 300, default: "" },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  {
    timestamps: true,
    collection: "admin_audit_logs",
    strict: true,
  }
);

adminAuditLogSchema.index({ createdAt: -1 });
adminAuditLogSchema.index({ targetType: 1, targetId: 1 });

export type AdminAuditLogDoc = InferSchemaType<typeof adminAuditLogSchema>;

export const AdminAuditLogModel =
  (mongoose.models.AdminAuditLog as
    | mongoose.Model<AdminAuditLogDoc>
    | undefined) ??
  mongoose.model<AdminAuditLogDoc>("AdminAuditLog", adminAuditLogSchema);
