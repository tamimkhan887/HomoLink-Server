import type { RequestHandler } from "express";
import {
  BLOOD_GROUPS,
  DONOR_AVAILABILITY_VALUES,
} from "../../constants/blood-groups";
import type { ApiSuccessResponse } from "../../types/api";
import { AppError } from "../../utils/appError";
import { catchAsync } from "../../utils/catchAsync";
import {
  getMyDonorProfile,
  getPublicDonorById,
  listPublicDonors,
  updateMyAvailability,
  upsertMyDonorProfile,
  type DonorProfileDTO,
  type PublicDonorDTO,
} from "./donor.service";
import {
  donorIdParamSchema,
  publicDonorQuerySchema,
  updateAvailabilitySchema,
  upsertDonorSchema,
} from "./donor.validation";

export const handleGetDonorFilterMeta: RequestHandler = (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Donor filter metadata retrieved successfully",
    data: {
      bloodGroups: BLOOD_GROUPS,
      availabilityOptions: DONOR_AVAILABILITY_VALUES,
    },
  });
};

export const handleListPublicDonors: RequestHandler = catchAsync(
  async (req, res) => {
    const parsed = publicDonorQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      const firstIssue =
        parsed.error.issues[0]?.message ?? "Invalid donor query parameters.";
      throw new AppError(firstIssue, 400);
    }

    const result = await listPublicDonors(parsed.data);
    res.status(200).json({
      success: true,
      message: "Donors retrieved successfully",
      data: result.data,
      meta: result.meta,
    });
  }
);

export const handleGetPublicDonorById: RequestHandler = catchAsync(
  async (req, res) => {
    const parsed = donorIdParamSchema.safeParse(req.params.id);
    if (!parsed.success) {
      throw new AppError("Invalid donor identifier.", 400);
    }

    const donor = await getPublicDonorById(parsed.data);
    if (!donor) {
      throw new AppError("Donor not found.", 404);
    }

    const response: ApiSuccessResponse<PublicDonorDTO> = {
      success: true,
      message: "Donor retrieved successfully",
      data: donor,
    };

    res.status(200).json(response);
  }
);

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
