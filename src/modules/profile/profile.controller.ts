import type { RequestHandler } from "express";
import type { ApiSuccessResponse } from "../../types/api";
import { AppError } from "../../utils/appError";
import { catchAsync } from "../../utils/catchAsync";
import { uploadImageToImgbb } from "../upload/upload.service";
import {
  getMyProfile,
  updateMyProfile,
  updateMyProfileImage,
  type ProfileDTO,
} from "./profile.service";
import { updateProfileSchema } from "./profile.validation";

export const handleGetMyProfile: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) {
      throw new AppError("Authentication required", 401);
    }

    const profile = await getMyProfile(userId);
    const response: ApiSuccessResponse<ProfileDTO | null> = {
      success: true,
      message: profile
        ? "Profile retrieved successfully"
        : "Profile has not been completed yet",
      data: profile,
    };

    res.status(200).json(response);
  }
);

export const handleUpdateMyProfile: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) {
      throw new AppError("Authentication required", 401);
    }

    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? "Invalid profile input.";
      throw new AppError(firstIssue, 400);
    }

    const profile = await updateMyProfile(userId, parsed.data);
    const response: ApiSuccessResponse<ProfileDTO> = {
      success: true,
      message: "Profile updated successfully",
      data: profile,
    };

    res.status(200).json(response);
  }
);

export const handleUploadMyAvatar: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) {
      throw new AppError("Authentication required", 401);
    }

    if (!req.file) {
      throw new AppError("Please attach an image file under the 'avatar' field.", 400);
    }

    const imageUrl = await uploadImageToImgbb(
      req.file.buffer,
      req.file.originalname
    );

    const profile = await updateMyProfileImage(userId, imageUrl);
    const response: ApiSuccessResponse<ProfileDTO> = {
      success: true,
      message: "Profile avatar updated successfully",
      data: profile,
    };

    res.status(200).json(response);
  }
);
