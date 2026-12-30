import { z } from "zod";
import { BLOOD_GROUPS } from "../../constants/blood-groups";
import {
  USER_ROLE_VALUES,
  USER_STATUS_VALUES,
} from "../authorization/authorization.constants";
import { VERIFICATION_STATUS_VALUES } from "../donation-history/donation-record.model";
import { REQUEST_STATUS_VALUES } from "../donations/donation-request.model";

export const listUsersQuerySchema = z.object({
  search: z.string().trim().max(80).optional(),
  role: z.enum(USER_ROLE_VALUES).optional(),
  status: z.enum(USER_STATUS_VALUES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});

export const updateUserStatusSchema = z
  .object({
    status: z.enum(USER_STATUS_VALUES),
    reason: z.string().trim().max(300).optional().default(""),
  })
  .strict();

export const updateUserRoleSchema = z
  .object({
    role: z.enum(USER_ROLE_VALUES),
    reason: z.string().trim().max(300).optional().default(""),
  })
  .strict();

export const listAdminRequestsQuerySchema = z.object({
  status: z.enum(REQUEST_STATUS_VALUES).optional(),
  bloodGroup: z.enum(BLOOD_GROUPS).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});

export const listAdminDonationsQuerySchema = z.object({
  verificationStatus: z.enum(VERIFICATION_STATUS_VALUES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});

export const verifyDonationBodySchema = z
  .object({
    verificationStatus: z.enum(["verified", "rejected"]),
    reason: z.string().trim().max(300).optional().default(""),
  })
  .strict();

export const listAuditLogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export function escapeAdminRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
