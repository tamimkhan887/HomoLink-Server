import { fromNodeHeaders } from "better-auth/node";
import type { RequestHandler } from "express";
import { getAuth } from "../../config/auth";
import type { ApiErrorResponse } from "../../types/api";
import { catchAsync } from "../../utils/catchAsync";

/**
 * Validates the Better Auth session from request headers.
 * Never manually parses cookies or trusts client-supplied user IDs.
 */
export const requireAuth: RequestHandler = catchAsync(async (req, res, next) => {
  const auth = await getAuth();
  const headers = fromNodeHeaders(req.headers);
  const result = await auth.api.getSession({ headers });

  if (!result || !result.session || !result.user) {
    const response: ApiErrorResponse = {
      success: false,
      message: "Authentication required",
    };
    res.status(401).json(response);
    return;
  }

  req.auth = {
    user: result.user,
    session: result.session,
  };

  next();
});
