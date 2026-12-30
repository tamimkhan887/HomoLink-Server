import type { RequestHandler } from "express";
import { AppError } from "../../utils/appError";
import { catchAsync } from "../../utils/catchAsync";
import { USER_ROLES } from "../authorization/authorization.constants";
import {
  createDonationRecord,
  getDonationRecordById,
  getMyDonationStats,
  listMyDonationRecords,
  updateDonationRecord,
  verifyDonationRecordAsAdmin,
} from "./donation-record.service";
import {
  adminVerifyDonationSchema,
  createDonationRecordSchema,
  listDonationHistoryQuerySchema,
  updateDonationRecordSchema,
} from "./donation-record.validation";

export const handleListMyDonations: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) throw new AppError("Authentication required", 401);

    const parsed = listDonationHistoryQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid query parameters.",
        400
      );
    }

    const result = await listMyDonationRecords(userId, parsed.data);
    res.status(200).json({
      success: true,
      message: "Donation history retrieved successfully",
      data: result.data,
      meta: result.meta,
    });
  }
);

export const handleGetMyDonationStats: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) throw new AppError("Authentication required", 401);

    const stats = await getMyDonationStats(userId);
    res.status(200).json({
      success: true,
      message: "Donation statistics retrieved successfully",
      data: stats,
    });
  }
);

export const handleGetDonationById: RequestHandler = catchAsync(
  async (req, res) => {
    const user = req.auth?.user;
    const authorization = req.authorization;
    if (!user || !authorization) {
      throw new AppError("Authentication required", 401);
    }

    const id = typeof req.params.id === "string" ? req.params.id : "";
    const record = await getDonationRecordById(id, {
      id: user.id,
      role: authorization.role,
    });
    res.status(200).json({
      success: true,
      message: "Donation record retrieved successfully",
      data: record,
    });
  }
);

export const handleCreateDonation: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) throw new AppError("Authentication required", 401);

    const parsed = createDonationRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid donation record payload.",
        400
      );
    }

    const created = await createDonationRecord(userId, parsed.data);
    res.status(201).json({
      success: true,
      message: "Donation record submitted for verification",
      data: created,
    });
  }
);

export const handleUpdateDonation: RequestHandler = catchAsync(
  async (req, res) => {
    const user = req.auth?.user;
    const authorization = req.authorization;
    if (!user || !authorization) {
      throw new AppError("Authentication required", 401);
    }

    const id = typeof req.params.id === "string" ? req.params.id : "";

    // Admins may verify/reject; donors can only edit pending details
    if (
      authorization.role === USER_ROLES.ADMIN &&
      typeof req.body === "object" &&
      req.body !== null &&
      "verificationStatus" in req.body
    ) {
      const verifyParsed = adminVerifyDonationSchema.safeParse(req.body);
      if (!verifyParsed.success) {
        throw new AppError("Invalid verification status.", 400);
      }
      const verified = await verifyDonationRecordAsAdmin(
        id,
        user.id,
        verifyParsed.data.verificationStatus
      );
      res.status(200).json({
        success: true,
        message: "Donation verification status updated",
        data: verified,
      });
      return;
    }

    const parsed = updateDonationRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid update payload.",
        400
      );
    }

    const updated = await updateDonationRecord(
      id,
      { id: user.id, role: authorization.role },
      parsed.data
    );
    res.status(200).json({
      success: true,
      message: "Donation record updated successfully",
      data: updated,
    });
  }
);
