import { Router } from "express";
import { requireAuth } from "../auth/auth.middleware";
import {
  requireActiveUser,
  requireAdmin,
  requireRoles,
} from "../authorization/authorization.middleware";
import { USER_ROLES } from "../authorization/authorization.constants";
import { handleListAdminPayments } from "../payment/payment.controller";
import { reportsRouter } from "../reports/reports.routes";
import {
  handleAdminDashboard,
  handleListAdminDonations,
  handleListAdminRequests,
  handleListAdminUsers,
  handleListAuditLogs,
  handleUpdateUserRole,
  handleUpdateUserStatus,
  handleVerifyAdminDonation,
} from "./admin.controller";

const adminRouter = Router();

// Every route under /api/admin requires an authenticated active account
adminRouter.use(requireAuth, requireActiveUser);

// Staff route: both admins and volunteers can view all blood donation requests
adminRouter.get(
  "/requests",
  requireRoles(USER_ROLES.ADMIN, USER_ROLES.VOLUNTEER),
  handleListAdminRequests
);

// All remaining routes strictly require admin role
adminRouter.use(requireAdmin);

adminRouter.get("/dashboard", handleAdminDashboard);
adminRouter.get("/users", handleListAdminUsers);
adminRouter.patch("/users/:id/status", handleUpdateUserStatus);
adminRouter.patch("/users/:id/role", handleUpdateUserRole);
adminRouter.get("/donations", handleListAdminDonations);
adminRouter.patch("/donations/:id/verification", handleVerifyAdminDonation);
adminRouter.get("/activity-logs", handleListAuditLogs);
adminRouter.get("/payments", handleListAdminPayments);
adminRouter.use("/reports", reportsRouter);

export { adminRouter };
