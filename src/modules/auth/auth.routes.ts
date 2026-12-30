import { Router } from "express";
import type { ApiSuccessResponse } from "../../types/api";
import { requireAuth } from "./auth.middleware";
import type { AuthenticatedUser } from "./auth.types";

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

export { authRouter };
