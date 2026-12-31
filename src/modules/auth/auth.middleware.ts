import type { RequestHandler } from "express";
import { ObjectId } from "mongodb";
import { connectDB } from "../../config/database";
import type { ApiErrorResponse } from "../../types/api";
import { catchAsync } from "../../utils/catchAsync";
import { verifyAccessToken } from "./jwt.service";

function extractBearerToken(authHeader?: string): string | null {
  if (!authHeader) return null;
  const trimmed = authHeader.trim();
  if (!trimmed.toLowerCase().startsWith("bearer ")) return null;
  const token = trimmed.slice(7).trim();
  return token.length > 0 ? token : null;
}

/**
 * Validates authentication from EITHER:
 * 1. `Authorization: Bearer <JWT>` (verified with HS256 + timingSafeEqual), OR
 * 2. Better Auth session cookie (`auth.api.getSession`).
 *
 * If a Bearer header is present but invalid/expired, fails closed with 401
 * rather than silently falling back. Role & status are always loaded fresh
 * from MongoDB by `requireActiveUser`.
 */
export const requireAuth: RequestHandler = catchAsync(async (req, res, next) => {
  const bearerToken = extractBearerToken(req.headers.authorization);

  if (bearerToken) {
    const claims = verifyAccessToken(bearerToken);
    const conn = await connectDB();
    const db = conn.connection.db;
    if (!db) {
      const response: ApiErrorResponse = {
        success: false,
        message: "Database unavailable",
      };
      res.status(503).json(response);
      return;
    }

    const filter = ObjectId.isValid(claims.sub)
      ? { $or: [{ _id: new ObjectId(claims.sub) }, { id: claims.sub }] }
      : { id: claims.sub };

    const userDoc = await db.collection("user").findOne(filter, {
      projection: {
        _id: 1,
        id: 1,
        name: 1,
        email: 1,
        image: 1,
        role: 1,
        status: 1,
        emailVerified: 1,
        createdAt: 1,
        updatedAt: 1,
      },
    });

    if (!userDoc) {
      const response: ApiErrorResponse = {
        success: false,
        message: "Authentication required",
      };
      res.status(401).json(response);
      return;
    }

    const resolvedId =
      typeof userDoc.id === "string" && userDoc.id.length > 0
        ? userDoc.id
        : String(userDoc._id);

    req.auth = {
      user: {
        id: resolvedId,
        name: typeof userDoc.name === "string" ? userDoc.name : claims.name,
        email: typeof userDoc.email === "string" ? userDoc.email : claims.email,
        image: typeof userDoc.image === "string" ? userDoc.image : null,
        role: typeof userDoc.role === "string" ? userDoc.role : null,
        status: typeof userDoc.status === "string" ? userDoc.status : null,
        emailVerified: Boolean(userDoc.emailVerified),
        createdAt:
          userDoc.createdAt instanceof Date ? userDoc.createdAt : new Date(),
        updatedAt:
          userDoc.updatedAt instanceof Date ? userDoc.updatedAt : new Date(),
      },
      session: {
        id: `jwt:${resolvedId}`,
        userId: resolvedId,
        token: bearerToken,
        expiresAt: new Date(claims.exp * 1000),
        createdAt: new Date(claims.iat * 1000),
        updatedAt: new Date(claims.iat * 1000),
      },
    };

    next();
    return;
  }

  const [{ fromNodeHeaders }, { getAuth }] = await Promise.all([
    import("better-auth/node"),
    import("../../config/auth.js"),
  ]);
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
