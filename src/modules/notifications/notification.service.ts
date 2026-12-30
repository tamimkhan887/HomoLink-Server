import { Types } from "mongoose";
import { connectDB } from "../../config/database";
import { AppError } from "../../utils/appError";
import {
  NOTIFICATION_TYPES,
  NotificationModel,
  NotificationPreferencesModel,
  type NotificationType,
} from "./notification.model";
import type {
  ListNotificationsQuery,
  UpdatePreferencesInput,
} from "./notification.validation";

export interface NotificationDTO {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedRequestId: string | null;
  actionUrl: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPreferencesDTO {
  donorResponses: boolean;
  requestStatusChanges: boolean;
  requestUpdates: boolean;
}

const DEFAULT_PREFERENCES: NotificationPreferencesDTO = {
  donorResponses: true,
  requestStatusChanges: true,
  requestUpdates: true,
};

function toNotificationDTO(doc: {
  _id: unknown;
  type: NotificationType;
  title: string;
  message: string;
  relatedRequestId?: string | null;
  actionUrl?: string | null;
  isRead: boolean;
  readAt?: Date | null;
  createdAt: Date;
}): NotificationDTO {
  return {
    id: String(doc._id),
    type: doc.type,
    title: doc.title,
    message: doc.message,
    relatedRequestId: doc.relatedRequestId ?? null,
    actionUrl: doc.actionUrl ?? null,
    isRead: doc.isRead,
    readAt: doc.readAt ? doc.readAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
  };
}

function isNotificationAllowedByPrefs(
  type: NotificationType,
  prefs: NotificationPreferencesDTO
): boolean {
  switch (type) {
    case NOTIFICATION_TYPES.DONOR_RESPONDED:
      return prefs.donorResponses;
    case NOTIFICATION_TYPES.REQUEST_CANCELLED:
    case NOTIFICATION_TYPES.REQUEST_FULFILLED:
      return prefs.requestStatusChanges;
    case NOTIFICATION_TYPES.REQUEST_UPDATED:
      return prefs.requestUpdates;
  }
}

export async function getNotificationPreferences(
  userId: string
): Promise<NotificationPreferencesDTO> {
  await connectDB();
  const doc = await NotificationPreferencesModel.findOne({ userId }).lean();
  if (!doc) return { ...DEFAULT_PREFERENCES };
  return {
    donorResponses: doc.donorResponses,
    requestStatusChanges: doc.requestStatusChanges,
    requestUpdates: doc.requestUpdates,
  };
}

export async function updateNotificationPreferences(
  userId: string,
  input: UpdatePreferencesInput
): Promise<NotificationPreferencesDTO> {
  await connectDB();
  const setFields: Partial<NotificationPreferencesDTO> = {};
  if (input.donorResponses !== undefined) {
    setFields.donorResponses = input.donorResponses;
  }
  if (input.requestStatusChanges !== undefined) {
    setFields.requestStatusChanges = input.requestStatusChanges;
  }
  if (input.requestUpdates !== undefined) {
    setFields.requestUpdates = input.requestUpdates;
  }

  const doc = await NotificationPreferencesModel.findOneAndUpdate(
    { userId },
    { $set: setFields, $setOnInsert: { userId } },
    { upsert: true, new: true, runValidators: true }
  ).lean();

  return {
    donorResponses: doc.donorResponses,
    requestStatusChanges: doc.requestStatusChanges,
    requestUpdates: doc.requestUpdates,
  };
}

/**
 * Safely creates a persisted notification.
 * - Never notifies an actor about their own action.
 * - Respects recipient preferences.
 * - Deduplicates via optional unique `eventKey`.
 * - Swallows notification persistence errors only after logging error name so
 *   already-committed business events are never rolled back unnecessarily.
 */
export async function createNotification(input: {
  recipientId: string;
  actorId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  relatedRequestId?: string | null;
  actionUrl?: string | null;
  eventKey?: string;
}): Promise<void> {
  if (!input.recipientId) return;
  if (input.actorId && input.actorId === input.recipientId) return;

  try {
    await connectDB();
    const prefs = await getNotificationPreferences(input.recipientId);
    if (!isNotificationAllowedByPrefs(input.type, prefs)) {
      return;
    }

    await NotificationModel.create({
      recipientId: input.recipientId,
      actorId: input.actorId ?? null,
      type: input.type,
      title: input.title,
      message: input.message,
      relatedRequestId: input.relatedRequestId ?? null,
      actionUrl: input.actionUrl ?? null,
      isRead: false,
      readAt: null,
      ...(input.eventKey ? { eventKey: input.eventKey } : {}),
    });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: number }).code === 11000
    ) {
      return; // Duplicate eventKey safely ignored
    }
    const name = error instanceof Error ? error.name : "UnknownError";
    console.error(`[notifications] Failed to persist notification (${name}).`);
  }
}

export async function getUserNotifications(
  userId: string,
  query: ListNotificationsQuery
) {
  await connectDB();
  const filter: Record<string, unknown> = { recipientId: userId };
  if (query.unreadOnly) filter.isRead = false;
  if (query.type) filter.type = query.type;

  const skip = (query.page - 1) * query.limit;
  const [items, total, unreadCount] = await Promise.all([
    NotificationModel.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    NotificationModel.countDocuments(filter),
    NotificationModel.countDocuments({ recipientId: userId, isRead: false }),
  ]);

  return {
    data: items.map(toNotificationDTO),
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: total > 0 ? Math.ceil(total / query.limit) : 0,
      unreadCount,
    },
  };
}

export async function getUnreadCount(userId: string): Promise<number> {
  await connectDB();
  return NotificationModel.countDocuments({
    recipientId: userId,
    isRead: false,
  });
}

export async function markAsRead(
  userId: string,
  notificationId: string
): Promise<NotificationDTO> {
  if (!Types.ObjectId.isValid(notificationId)) {
    throw new AppError("Invalid notification identifier.", 400);
  }
  await connectDB();

  const updated = await NotificationModel.findOneAndUpdate(
    { _id: new Types.ObjectId(notificationId), recipientId: userId },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  ).lean();

  if (!updated) {
    throw new AppError("Notification not found.", 404);
  }

  return toNotificationDTO(updated);
}

export async function markAllAsRead(userId: string): Promise<number> {
  await connectDB();
  const result = await NotificationModel.updateMany(
    { recipientId: userId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return result.modifiedCount ?? 0;
}

export async function deleteNotification(
  userId: string,
  notificationId: string
): Promise<void> {
  if (!Types.ObjectId.isValid(notificationId)) {
    throw new AppError("Invalid notification identifier.", 400);
  }
  await connectDB();

  const deleted = await NotificationModel.findOneAndDelete({
    _id: new Types.ObjectId(notificationId),
    recipientId: userId,
  }).lean();

  if (!deleted) {
    throw new AppError("Notification not found.", 404);
  }
}
