import { Router } from "express";
import type { ApiSuccessResponse } from "../../types/api";
import { requireActiveUser } from "../authorization/authorization.middleware";
import type { UserRole, UserStatus } from "../authorization/authorization.constants";
import {
  getPermissionsForRole,
  type Permission,
} from "../authorization/permissions";
import { requireAuth } from "./auth.middleware";
import type { AuthenticatedUser } from "./auth.types";
import { signAccessToken } from "./jwt.service";

interface AuthenticatedContextPayload extends AuthenticatedUser {
  image: string | null;
  role: UserRole;
  status: UserStatus;
  permissions: readonly Permission[];
}

const authRouter = Router();

/**
 * Application-owned protected endpoint to verify Better Auth sessions.
 * Returns only safe, non-sensitive user fields.
 */
authRouter.get("/me", requireAuth, (req, res) => {
  const user = req.auth?.user;

  if (!user) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return;
  }

  const response: ApiSuccessResponse<AuthenticatedUser> = {
    success: true,
    message: "Authenticated user retrieved successfully",
    data: {
      id: user.id,
      name: user.name,
      email: user.email,
    },
  };

  res.status(200).json(response);
});

/**
 * Trusted server-side authorization context for the frontend dashboard.
 * Always fetches fresh role & status from MongoDB via `requireActiveUser`.
 */
authRouter.get("/context", requireAuth, requireActiveUser, (req, res) => {
  const user = req.auth?.user;
  const authorization = req.authorization;

  if (!user || !authorization) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return;
  }

  const response: ApiSuccessResponse<AuthenticatedContextPayload> = {
    success: true,
    message: "Authorization context retrieved successfully",
    data: {
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image ?? null,
      role: authorization.role,
      status: authorization.status,
      permissions: getPermissionsForRole(authorization.role),
    },
  };

  res.status(200).json(response);
});

/**
 * Issues a signed HS256 JWT access token for an already-authenticated, active user.
 * Clients can pass `Authorization: Bearer <token>` on private API requests.
 */
authRouter.post("/jwt", requireAuth, requireActiveUser, (req, res) => {
  const user = req.auth?.user;
  if (!user) {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return;
  }

  const { token, expiresIn } = signAccessToken({
    id: user.id,
    email: user.email,
    name: user.name,
  });

  res.status(200).json({
    success: true,
    message: "JWT access token issued successfully",
    data: {
      token,
      tokenType: "Bearer",
      expiresIn,
    },
  });
});

export { authRouter };
