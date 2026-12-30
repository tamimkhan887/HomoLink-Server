import type { RequestHandler } from "express";
import { AppError } from "../../utils/appError";
import { catchAsync } from "../../utils/catchAsync";
import {
  deleteNotification,
  getNotificationPreferences,
  getUnreadCount,
  getUserNotifications,
  markAllAsRead,
  markAsRead,
  updateNotificationPreferences,
} from "./notification.service";
import {
  listNotificationsQuerySchema,
  updatePreferencesSchema,
} from "./notification.validation";

export const handleListNotifications: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) throw new AppError("Authentication required", 401);

    const parsed = listNotificationsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid query parameters.",
        400
      );
    }

    const result = await getUserNotifications(userId, parsed.data);
    res.status(200).json({
      success: true,
      message: "Notifications retrieved successfully",
      data: result.data,
      meta: result.meta,
    });
  }
);

export const handleGetUnreadCount: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) throw new AppError("Authentication required", 401);

    const unreadCount = await getUnreadCount(userId);
    res.status(200).json({
      success: true,
      message: "Unread count retrieved successfully",
      data: { unreadCount },
    });
  }
);

export const handleMarkAsRead: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) throw new AppError("Authentication required", 401);

    const id = typeof req.params.id === "string" ? req.params.id : "";
    const notification = await markAsRead(userId, id);
    res.status(200).json({
      success: true,
      message: "Notification marked as read",
      data: notification,
    });
  }
);

export const handleMarkAllAsRead: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) throw new AppError("Authentication required", 401);

    const updatedCount = await markAllAsRead(userId);
    res.status(200).json({
      success: true,
      message: "All notifications marked as read",
      data: { updatedCount },
    });
  }
);

export const handleDeleteNotification: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) throw new AppError("Authentication required", 401);

    const id = typeof req.params.id === "string" ? req.params.id : "";
    await deleteNotification(userId, id);
    res.status(200).json({
      success: true,
      message: "Notification deleted successfully",
    });
  }
);

export const handleGetPreferences: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) throw new AppError("Authentication required", 401);

    const preferences = await getNotificationPreferences(userId);
    res.status(200).json({
      success: true,
      message: "Notification preferences retrieved successfully",
      data: preferences,
    });
  }
);

export const handleUpdatePreferences: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) throw new AppError("Authentication required", 401);

    const parsed = updatePreferencesSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid preferences payload.",
        400
      );
    }

    const preferences = await updateNotificationPreferences(
      userId,
      parsed.data
    );
    res.status(200).json({
      success: true,
      message: "Notification preferences updated successfully",
      data: preferences,
    });
  }
);
