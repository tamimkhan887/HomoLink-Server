import type { RequestHandler } from "express";
import { AppError } from "../../utils/appError";
import { catchAsync } from "../../utils/catchAsync";
import { getAuthorizationContext } from "../authorization/authorization.service";
import {
  createDonationRequest,
  getRequestById,
  listMyRequests,
  listMyResponses,
  listPublicRequests,
  respondToRequest,
  transitionRequestStatus,
  updateDonationRequest,
} from "./donation-request.service";
import {
  createRequestSchema,
  listRequestsQuerySchema,
  statusTransitionSchema,
  updateRequestSchema,
} from "./donation-request.validation";

export const handleCreateRequest: RequestHandler = catchAsync(
  async (req, res) => {
    const user = req.auth?.user;
    if (!user) throw new AppError("Authentication required", 401);

    const parsed = createRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid donation request data.",
        400
      );
    }

    const created = await createDonationRequest(
      { id: user.id, name: user.name, email: user.email },
      parsed.data
    );

    res.status(201).json({
      success: true,
      message: "Donation request created successfully",
      data: created,
    });
  }
);

export const handleListPublicRequests: RequestHandler = catchAsync(
  async (req, res) => {
    const parsed = listRequestsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid query parameters.",
        400
      );
    }

    const result = await listPublicRequests(parsed.data);
    res.status(200).json({
      success: true,
      message: "Donation requests retrieved successfully",
      data: result.data,
      meta: result.meta,
    });
  }
);

export const handleListMyRequests: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) throw new AppError("Authentication required", 401);

    const parsed = listRequestsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid query parameters.",
        400
      );
    }

    const result = await listMyRequests(userId, parsed.data);
    res.status(200).json({
      success: true,
      message: "Your donation requests retrieved successfully",
      data: result.data,
      meta: result.meta,
    });
  }
);

export const handleListMyResponses: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) throw new AppError("Authentication required", 401);

    const data = await listMyResponses(userId);
    res.status(200).json({
      success: true,
      message: "Your donor responses retrieved successfully",
      data,
    });
  }
);

export const handleGetRequestById: RequestHandler = catchAsync(
  async (req, res) => {
    const id = typeof req.params.id === "string" ? req.params.id : "";
    let viewer: { id: string; role: "donor" | "volunteer" | "admin" } | null =
      null;

    // Optional session inspection to decide whether to include private fields
    try {
      const [{ fromNodeHeaders }, { getAuth }] = await Promise.all([
        import("better-auth/node"),
        import("../../config/auth.js"),
      ]);
      const auth = await getAuth();
      const session = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
      });
      if (session?.user?.id) {
        const ctx = await getAuthorizationContext(session.user.id);
        if (ctx && ctx.status === "active") {
          viewer = { id: ctx.userId, role: ctx.role };
        }
      }
    } catch {
      viewer = null;
    }

    const data = await getRequestById(id, viewer);
    res.status(200).json({
      success: true,
      message: "Donation request retrieved successfully",
      data,
    });
  }
);

export const handleUpdateRequest: RequestHandler = catchAsync(
  async (req, res) => {
    const user = req.auth?.user;
    const authorization = req.authorization;
    if (!user || !authorization) {
      throw new AppError("Authentication required", 401);
    }

    const parsed = updateRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid update payload.",
        400
      );
    }

    const id = typeof req.params.id === "string" ? req.params.id : "";
    const updated = await updateDonationRequest(
      id,
      { id: user.id, role: authorization.role },
      parsed.data
    );

    res.status(200).json({
      success: true,
      message: "Donation request updated successfully",
      data: updated,
    });
  }
);

export const handleStatusTransition: RequestHandler = catchAsync(
  async (req, res) => {
    const user = req.auth?.user;
    const authorization = req.authorization;
    if (!user || !authorization) {
      throw new AppError("Authentication required", 401);
    }

    const parsed = statusTransitionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid status value.",
        400
      );
    }

    const id = typeof req.params.id === "string" ? req.params.id : "";
    const updated = await transitionRequestStatus(
      id,
      { id: user.id, role: authorization.role },
      parsed.data.status
    );

    res.status(200).json({
      success: true,
      message: "Donation request status updated successfully",
      data: updated,
    });
  }
);

export const handleRespondToRequest: RequestHandler = catchAsync(
  async (req, res) => {
    const user = req.auth?.user;
    if (!user) throw new AppError("Authentication required", 401);

    const id = typeof req.params.id === "string" ? req.params.id : "";
    const updated = await respondToRequest(id, {
      id: user.id,
      name: user.name,
      email: user.email,
    });

    res.status(200).json({
      success: true,
      message: "Thank you for responding to this donation request",
      data: updated,
    });
  }
);
