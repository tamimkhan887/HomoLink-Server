import type { RequestHandler } from "express";
import { AppError } from "../../utils/appError";
import { catchAsync } from "../../utils/catchAsync";
import {
  generateReportPdf,
  getBloodGroupAnalytics,
  getDistrictAnalytics,
  getMonthlyTrends,
  getReportsOverview,
  getRequestStatusBreakdown,
} from "./reports.service";
import {
  exportReportQuerySchema,
  reportFilterSchema,
} from "./reports.validation";

function parseFilters(query: unknown) {
  const parsed = reportFilterSchema.safeParse(query ?? {});
  if (!parsed.success) {
    throw new AppError(
      parsed.error.issues[0]?.message ?? "Invalid report filter parameters.",
      400
    );
  }
  return parsed.data;
}

export const handleReportsOverview: RequestHandler = catchAsync(
  async (req, res) => {
    const filters = parseFilters(req.query);
    const data = await getReportsOverview(filters);
    res.status(200).json({
      success: true,
      message: "Reports overview retrieved successfully.",
      data,
    });
  }
);

export const handleBloodGroupReport: RequestHandler = catchAsync(
  async (req, res) => {
    const filters = parseFilters(req.query);
    const data = await getBloodGroupAnalytics(filters);
    res.status(200).json({
      success: true,
      message: "Blood group report retrieved successfully.",
      data,
    });
  }
);

export const handleDistrictReport: RequestHandler = catchAsync(
  async (req, res) => {
    const filters = parseFilters(req.query);
    const data = await getDistrictAnalytics(filters);
    res.status(200).json({
      success: true,
      message: "District report retrieved successfully.",
      data,
    });
  }
);

export const handleStatusBreakdownReport: RequestHandler = catchAsync(
  async (req, res) => {
    const filters = parseFilters(req.query);
    const data = await getRequestStatusBreakdown(filters);
    res.status(200).json({
      success: true,
      message: "Request status breakdown retrieved successfully.",
      data,
    });
  }
);

export const handleTrendsReport: RequestHandler = catchAsync(
  async (req, res) => {
    const filters = parseFilters(req.query);
    const data = await getMonthlyTrends(filters);
    res.status(200).json({
      success: true,
      message: "Monthly trends retrieved successfully.",
      data,
    });
  }
);

export const handleExportReportPdf: RequestHandler = catchAsync(
  async (req, res) => {
    const parsed = exportReportQuerySchema.safeParse(req.query ?? {});
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid export parameters.",
        400
      );
    }

    const { category, ...filters } = parsed.data;
    const { buffer, filename } = await generateReportPdf(category, filters);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Content-Length", String(buffer.length));
    res.status(200).send(buffer);
  }
);
