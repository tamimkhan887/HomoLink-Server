import { Router, type Request, type Response } from "express";
import type { ApiSuccessResponse } from "../../types/api";
import { requireAuth } from "../auth/auth.middleware";
import { USER_ROLES } from "./authorization.constants";
import { requireActiveUser, requireRoles } from "./authorization.middleware";
import type { AuthorizationContext } from "./authorization.types";

const authorizationRouter = Router();

function sendVerified(req: Request, res: Response): void {
  const authorization = req.authorization;

  if (!authorization) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return;
  }

  const response: ApiSuccessResponse<AuthorizationContext> = {
    success: true,
    message: "Authorization verified successfully",
    data: {
      userId: authorization.userId,
      role: authorization.role,
      status: authorization.status,
    },
  };

  res.status(200).json(response);
}

// Development/test verification routes:
// requireAuth -> requireActiveUser -> requireRoles(...)
authorizationRouter.get("/me", requireAuth, requireActiveUser, sendVerified);

authorizationRouter.get(
  "/donor-check",
  requireAuth,
  requireActiveUser,
  requireRoles(USER_ROLES.DONOR),
  sendVerified
);

authorizationRouter.get(
  "/volunteer-check",
  requireAuth,
  requireActiveUser,
  requireRoles(USER_ROLES.VOLUNTEER),
  sendVerified
);

authorizationRouter.get(
  "/admin-check",
  requireAuth,
  requireActiveUser,
  requireRoles(USER_ROLES.ADMIN),
  sendVerified
);

authorizationRouter.get(
  "/staff-check",
  requireAuth,
  requireActiveUser,
  requireRoles(USER_ROLES.VOLUNTEER, USER_ROLES.ADMIN),
  sendVerified
);

export { authorizationRouter };
