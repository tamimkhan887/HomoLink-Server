import { Router } from "express";
import { requireAuth } from "../auth/auth.middleware";
import { requireActiveUser } from "../authorization/authorization.middleware";
import { uploadAvatarMiddleware } from "../upload/upload.service";
import {
  handleGetMyProfile,
  handleUpdateMyProfile,
  handleUploadMyAvatar,
} from "./profile.controller";

const profileRouter = Router();

profileRouter.get("/me", requireAuth, requireActiveUser, handleGetMyProfile);
profileRouter.patch(
  "/me",
  requireAuth,
  requireActiveUser,
  handleUpdateMyProfile
);
profileRouter.post(
  "/me/avatar",
  requireAuth,
  requireActiveUser,
  uploadAvatarMiddleware,
  handleUploadMyAvatar
);

export { profileRouter };
