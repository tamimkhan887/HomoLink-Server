import { Router } from "express";
import { requireAuth } from "../auth/auth.middleware";
import { requireActiveUser } from "../authorization/authorization.middleware";
import {
  handleDeleteNotification,
  handleGetPreferences,
  handleGetUnreadCount,
  handleListNotifications,
  handleMarkAllAsRead,
  handleMarkAsRead,
  handleUpdatePreferences,
} from "./notification.controller";

const notificationRouter = Router();

// All notification routes require active authentication
notificationRouter.use(requireAuth, requireActiveUser);

notificationRouter.get("/", handleListNotifications);
notificationRouter.get("/unread-count", handleGetUnreadCount);
notificationRouter.patch("/read-all", handleMarkAllAsRead);
notificationRouter.get("/preferences", handleGetPreferences);
notificationRouter.patch("/preferences", handleUpdatePreferences);
notificationRouter.patch("/:id/read", handleMarkAsRead);
notificationRouter.delete("/:id", handleDeleteNotification);

export { notificationRouter };
