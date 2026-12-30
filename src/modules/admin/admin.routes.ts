import { Router } from "express";
import { requireAuth } from "../auth/auth.middleware";
import {
  requireActiveUser,
  requireAdmin,
} from "../authorization/authorization.middleware";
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

// Every admin route enforces authentication, active account, and admin role
adminRouter.use(requireAuth, requireActiveUser, requireAdmin);

adminRouter.get("/dashboard", handleAdminDashboard);
adminRouter.get("/users", handleListAdminUsers);
adminRouter.patch("/users/:id/status", handleUpdateUserStatus);
adminRouter.patch("/users/:id/role", handleUpdateUserRole);
adminRouter.get("/requests", handleListAdminRequests);
adminRouter.get("/donations", handleListAdminDonations);
adminRouter.patch("/donations/:id/verification", handleVerifyAdminDonation);
adminRouter.get("/activity-logs", handleListAuditLogs);
adminRouter.get("/payments", handleListAdminPayments);
adminRouter.use("/reports", reportsRouter);

export { adminRouter };
