import type { RequestHandler } from "express";
import type { ApiErrorResponse } from "../../types/api";
import { catchAsync } from "../../utils/catchAsync";
import { USER_ROLES, USER_STATUSES, type UserRole } from "./authorization.constants";
import { getAuthorizationContext } from "./authorization.service";
import type { UserAuthLookup } from "./authorization.types";

export function createRequireActiveUser(lookup?: UserAuthLookup): RequestHandler {
  return catchAsync(async (req, res, next) => {
    const userId = req.auth?.user.id;

    if (!userId) {
      const response: ApiErrorResponse = {
        success: false,
        message: "Authentication required",
      };
      res.status(401).json(response);
      return;
    }

    const context = await getAuthorizationContext(userId, lookup);

    if (!context) {
      const response: ApiErrorResponse = {
        success: false,
        message: "Authentication required",
      };
      res.status(401).json(response);
      return;
    }

    if (context.status === USER_STATUSES.BLOCKED) {
      const response: ApiErrorResponse = {
        success: false,
        message: "Your account has been blocked. Please contact support.",
      };
      res.status(403).json(response);
      return;
    }

    req.authorization = context;
    next();
  });
}

/**
 * Default middleware requiring fresh active account status from MongoDB.
 * Must run after `requireAuth`.
 */
export const requireActiveUser: RequestHandler = createRequireActiveUser();

/**
 * Role guard middleware.
 * - Fails closed when `allowedRoles` is empty.
 * - Verifies `req.authorization` exists and is active.
 * - Must run after `requireAuth` and `requireActiveUser`.
 */
export function requireRoles(...allowedRoles: readonly UserRole[]): RequestHandler {
  return (req, res, next) => {
    const context = req.authorization;

    if (!context) {
      const response: ApiErrorResponse = {
        success: false,
        message: "Authentication required",
      };
      res.status(401).json(response);
      return;
    }

    if (context.status === USER_STATUSES.BLOCKED) {
      const response: ApiErrorResponse = {
        success: false,
        message: "Your account has been blocked. Please contact support.",
      };
      res.status(403).json(response);
      return;
    }

    if (allowedRoles.length === 0 || !allowedRoles.includes(context.role)) {
      const response: ApiErrorResponse = {
        success: false,
        message: "You do not have permission to access this resource",
      };
      res.status(403).json(response);
      return;
    }

    next();
  };
}

export const requireDonor: RequestHandler = requireRoles(USER_ROLES.DONOR);
export const requireVolunteer: RequestHandler = requireRoles(USER_ROLES.VOLUNTEER);
export const requireAdmin: RequestHandler = requireRoles(USER_ROLES.ADMIN);
