import mongoose, { Schema, type InferSchemaType } from "mongoose";

export const NOTIFICATION_TYPES = {
  DONOR_RESPONDED: "DONOR_RESPONDED",
  REQUEST_CANCELLED: "REQUEST_CANCELLED",
  REQUEST_FULFILLED: "REQUEST_FULFILLED",
  REQUEST_UPDATED: "REQUEST_UPDATED",
} as const;

export const NOTIFICATION_TYPE_VALUES = [
  NOTIFICATION_TYPES.DONOR_RESPONDED,
  NOTIFICATION_TYPES.REQUEST_CANCELLED,
  NOTIFICATION_TYPES.REQUEST_FULFILLED,
  NOTIFICATION_TYPES.REQUEST_UPDATED,
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPE_VALUES)[number];

const notificationSchema = new Schema(
  {
    recipientId: { type: String, required: true, trim: true },
    actorId: { type: String, trim: true, default: null },
    type: { type: String, required: true, enum: NOTIFICATION_TYPE_VALUES },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    message: { type: String, required: true, trim: true, maxlength: 400 },
    relatedRequestId: { type: String, trim: true, default: null },
    actionUrl: { type: String, trim: true, default: null, maxlength: 300 },
    isRead: { type: Boolean, required: true, default: false },
    readAt: { type: Date, default: null },
    eventKey: { type: String, trim: true },
  },
  {
    timestamps: true,
    collection: "notifications",
    strict: true,
  }
);

notificationSchema.index({ recipientId: 1, createdAt: -1 });
notificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ eventKey: 1 }, { unique: true, sparse: true });

const notificationPreferencesSchema = new Schema(
  {
    userId: { type: String, required: true, unique: true, trim: true },
    donorResponses: { type: Boolean, required: true, default: true },
    requestStatusChanges: { type: Boolean, required: true, default: true },
    requestUpdates: { type: Boolean, required: true, default: true },
  },
  {
    timestamps: true,
    collection: "notification_preferences",
    strict: true,
  }
);

export type NotificationDoc = InferSchemaType<typeof notificationSchema>;
export type NotificationPreferencesDoc = InferSchemaType<
  typeof notificationPreferencesSchema
>;

export const NotificationModel =
  (mongoose.models.Notification as
    | mongoose.Model<NotificationDoc>
    | undefined) ??
  mongoose.model<NotificationDoc>("Notification", notificationSchema);

export const NotificationPreferencesModel =
  (mongoose.models.NotificationPreferences as
    | mongoose.Model<NotificationPreferencesDoc>
    | undefined) ??
  mongoose.model<NotificationPreferencesDoc>(
    "NotificationPreferences",
    notificationPreferencesSchema
  );
