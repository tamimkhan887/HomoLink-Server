import type { RequestHandler } from "express";
import type { ApiSuccessResponse } from "../../types/api";
import { AppError } from "../../utils/appError";
import { catchAsync } from "../../utils/catchAsync";
import {
  getMyDonorProfile,
  updateMyAvailability,
  upsertMyDonorProfile,
  type DonorProfileDTO,
} from "./donor.service";
import {
  updateAvailabilitySchema,
  upsertDonorSchema,
} from "./donor.validation";

export const handleGetMyDonorProfile: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) {
      throw new AppError("Authentication required", 401);
    }

    const donorProfile = await getMyDonorProfile(userId);
    const response: ApiSuccessResponse<DonorProfileDTO | null> = {
      success: true,
      message: donorProfile
        ? "Donor profile retrieved successfully"
        : "Donor profile has not been set up yet",
      data: donorProfile,
    };

    res.status(200).json(response);
  }
);

export const handleUpsertMyDonorProfile: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) {
      throw new AppError("Authentication required", 401);
    }

    const parsed = upsertDonorSchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue =
        parsed.error.issues[0]?.message ?? "Invalid donor profile input.";
      throw new AppError(firstIssue, 400);
    }

    const donorProfile = await upsertMyDonorProfile(userId, parsed.data);
    const response: ApiSuccessResponse<DonorProfileDTO> = {
      success: true,
      message: "Donor profile saved successfully",
      data: donorProfile,
    };

    res.status(200).json(response);
  }
);

export const handleUpdateMyAvailability: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) {
      throw new AppError("Authentication required", 401);
    }

    const parsed = updateAvailabilitySchema.safeParse(req.body);
    if (!parsed.success) {
      const firstIssue =
        parsed.error.issues[0]?.message ?? "Invalid availability value.";
      throw new AppError(firstIssue, 400);
    }

    const donorProfile = await updateMyAvailability(
      userId,
      parsed.data.availability
    );
    const response: ApiSuccessResponse<DonorProfileDTO> = {
      success: true,
      message: "Donation availability updated successfully",
      data: donorProfile,
    };

    res.status(200).json(response);
  }
);
