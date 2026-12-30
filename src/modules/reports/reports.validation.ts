import { z } from "zod";
import { BLOOD_GROUPS } from "../../constants/blood-groups";
import { REQUEST_STATUS_VALUES } from "../donations/donation-request.model";

export const REPORT_CATEGORIES = [
  "overview",
  "donors",
  "requests",
  "donations",
  "blood-groups",
] as const;

export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

const isoDateString = z
  .string()
  .trim()
  .refine(
    (value) => !Number.isNaN(Date.parse(value)),
    "Date must be a valid ISO date string (YYYY-MM-DD)."
  );

export const reportFilterSchema = z
  .object({
    startDate: isoDateString.optional(),
    endDate: isoDateString.optional(),
    bloodGroup: z.enum(BLOOD_GROUPS).optional(),
    district: z.string().trim().max(100).optional(),
    status: z.enum(REQUEST_STATUS_VALUES).optional(),
  })
  .refine(
    (data) => {
      if (data.startDate && data.endDate) {
        return new Date(data.startDate) <= new Date(data.endDate);
      }
      return true;
    },
    {
      message: "Start date must be on or before end date.",
      path: ["startDate"],
    }
  );

export const exportReportQuerySchema = reportFilterSchema.safeExtend({
  category: z.enum(REPORT_CATEGORIES).default("overview"),
});

export type ReportFilterInput = z.infer<typeof reportFilterSchema>;
export type ExportReportQueryInput = z.infer<typeof exportReportQuerySchema>;
