import { Router } from "express";
import {
  handleBloodGroupReport,
  handleDistrictReport,
  handleExportReportPdf,
  handleReportsOverview,
  handleStatusBreakdownReport,
  handleTrendsReport,
} from "./reports.controller";

const reportsRouter = Router();

reportsRouter.get("/overview", handleReportsOverview);
reportsRouter.get("/blood-groups", handleBloodGroupReport);
reportsRouter.get("/districts", handleDistrictReport);
reportsRouter.get("/status-breakdown", handleStatusBreakdownReport);
reportsRouter.get("/trends", handleTrendsReport);
reportsRouter.get("/export", handleExportReportPdf);

export { reportsRouter };
