import type { RequestHandler } from "express";
import { AppError } from "../../utils/appError";
import { catchAsync } from "../../utils/catchAsync";
import {
  getAdminDashboardStats,
  listAdminDonations,
  listAdminRequests,
  listAdminUsers,
  listAuditLogs,
  updateAdminUserRole,
  updateAdminUserStatus,
  verifyAdminDonation,
} from "./admin.service";
import {
  listAdminDonationsQuerySchema,
  listAdminRequestsQuerySchema,
  listAuditLogsQuerySchema,
  listUsersQuerySchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
  verifyDonationBodySchema,
} from "./admin.validation";

export const handleAdminDashboard: RequestHandler = catchAsync(
  async (_req, res) => {
    const data = await getAdminDashboardStats();
    res.status(200).json({
      success: true,
      message: "Admin dashboard statistics retrieved successfully",
      data,
    });
  }
);

export const handleListAdminUsers: RequestHandler = catchAsync(
  async (req, res) => {
    const parsed = listUsersQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid user query.",
        400
      );
    }
    const result = await listAdminUsers(parsed.data);
    res.status(200).json({
      success: true,
      message: "Users retrieved successfully",
      data: result.data,
      meta: result.meta,
    });
  }
);

export const handleUpdateUserStatus: RequestHandler = catchAsync(
  async (req, res) => {
    const adminId = req.auth?.user.id;
    if (!adminId) throw new AppError("Authentication required", 401);

    const parsed = updateUserStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid status update payload.",
        400
      );
    }

    const targetId = typeof req.params.id === "string" ? req.params.id : "";
    const data = await updateAdminUserStatus(
      adminId,
      targetId,
      parsed.data.status,
      parsed.data.reason
    );
    res.status(200).json({
      success: true,
      message: "User status updated successfully",
      data,
    });
  }
);

export const handleUpdateUserRole: RequestHandler = catchAsync(
  async (req, res) => {
    const adminId = req.auth?.user.id;
    if (!adminId) throw new AppError("Authentication required", 401);

    const parsed = updateUserRoleSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid role update payload.",
        400
      );
    }

    const targetId = typeof req.params.id === "string" ? req.params.id : "";
    const data = await updateAdminUserRole(
      adminId,
      targetId,
      parsed.data.role,
      parsed.data.reason
    );
    res.status(200).json({
      success: true,
      message: "User role updated successfully",
      data,
    });
  }
);

export const handleListAdminRequests: RequestHandler = catchAsync(
  async (req, res) => {
    const parsed = listAdminRequestsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError("Invalid request query parameters.", 400);
    }
    const result = await listAdminRequests(parsed.data);
    res.status(200).json({
      success: true,
      message: "All donation requests retrieved successfully",
      data: result.data,
      meta: result.meta,
    });
  }
);

export const handleListAdminDonations: RequestHandler = catchAsync(
  async (req, res) => {
    const parsed = listAdminDonationsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError("Invalid donation query parameters.", 400);
    }
    const result = await listAdminDonations(parsed.data);
    res.status(200).json({
      success: true,
      message: "Donation records retrieved successfully",
      data: result.data,
      meta: result.meta,
    });
  }
);

export const handleVerifyAdminDonation: RequestHandler = catchAsync(
  async (req, res) => {
    const adminId = req.auth?.user.id;
    if (!adminId) throw new AppError("Authentication required", 401);

    const parsed = verifyDonationBodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError("Invalid verification payload.", 400);
    }

    const id = typeof req.params.id === "string" ? req.params.id : "";
    const data = await verifyAdminDonation(
      adminId,
      id,
      parsed.data.verificationStatus,
      parsed.data.reason
    );
    res.status(200).json({
      success: true,
      message: "Donation verification updated successfully",
      data,
    });
  }
);

export const handleListAuditLogs: RequestHandler = catchAsync(
  async (req, res) => {
    const parsed = listAuditLogsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError("Invalid audit log query.", 400);
    }
    const result = await listAuditLogs(parsed.data);
    res.status(200).json({
      success: true,
      message: "Audit logs retrieved successfully",
      data: result.data,
      meta: result.meta,
    });
  }
);
