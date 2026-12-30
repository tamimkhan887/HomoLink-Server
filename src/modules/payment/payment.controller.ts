import type { RequestHandler } from "express";
import { AppError } from "../../utils/appError";
import { catchAsync } from "../../utils/catchAsync";
import {
  getPaymentById,
  getPrimaryFrontendUrl,
  initiatePayment,
  listAdminPayments,
  listMyPayments,
  listPublicContributions,
  markCallbackCancelled,
  markCallbackFailed,
  verifyAndCompleteCallback,
} from "./payment.service";
import {
  initiatePaymentSchema,
  listPaymentsQuerySchema,
  listPublicContributionsQuerySchema,
  sslcommerzCallbackSchema,
} from "./payment.validation";

function readCallbackPayload(body: unknown, query: unknown) {
  const source =
    body && typeof body === "object" && Object.keys(body).length > 0
      ? body
      : query;
  const parsed = sslcommerzCallbackSchema.safeParse(source ?? {});
  return parsed.success ? parsed.data : {};
}

export const handleInitiatePayment: RequestHandler = catchAsync(
  async (req, res) => {
    const authUser = req.auth?.user;
    if (!authUser) {
      throw new AppError("Authentication required.", 401);
    }

    const parsed = initiatePaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid contribution amount.",
        400
      );
    }

    const result = await initiatePayment(
      {
        id: authUser.id,
        name: authUser.name ?? "HemoLink Supporter",
        email: authUser.email,
      },
      parsed.data
    );

    res.status(201).json({
      success: true,
      message: "Voluntary contribution session initiated successfully.",
      data: result,
    });
  }
);

export const handlePaymentSuccess: RequestHandler = catchAsync(
  async (req, res) => {
    const frontendUrl = getPrimaryFrontendUrl();
    const payload = readCallbackPayload(req.body, req.query);
    const result = await verifyAndCompleteCallback(payload);
    const target =
      result.status === "SUCCESS" ? "/payment/success" : "/payment/fail";
    const qs = result.transactionId
      ? `?tran_id=${encodeURIComponent(result.transactionId)}`
      : "";
    res.redirect(303, `${frontendUrl}${target}${qs}`);
  }
);

export const handlePaymentFail: RequestHandler = catchAsync(async (req, res) => {
  const frontendUrl = getPrimaryFrontendUrl();
  const payload = readCallbackPayload(req.body, req.query);
  const result = await markCallbackFailed(payload);
  const qs = result.transactionId
    ? `?tran_id=${encodeURIComponent(result.transactionId)}`
    : "";
  res.redirect(303, `${frontendUrl}/payment/fail${qs}`);
});

export const handlePaymentCancel: RequestHandler = catchAsync(
  async (req, res) => {
    const frontendUrl = getPrimaryFrontendUrl();
    const payload = readCallbackPayload(req.body, req.query);
    const result = await markCallbackCancelled(payload);
    const qs = result.transactionId
      ? `?tran_id=${encodeURIComponent(result.transactionId)}`
      : "";
    res.redirect(303, `${frontendUrl}/payment/cancel${qs}`);
  }
);

export const handlePaymentIpn: RequestHandler = catchAsync(async (req, res) => {
  const payload = readCallbackPayload(req.body, req.query);
  const result = await verifyAndCompleteCallback(payload);
  res.status(200).json({
    success: true,
    message: "IPN processed.",
    data: result,
  });
});

export const handleListPublicContributions: RequestHandler = catchAsync(
  async (req, res) => {
    const parsed = listPublicContributionsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError("Invalid pagination query.", 400);
    }
    const result = await listPublicContributions(parsed.data);
    res.status(200).json({
      success: true,
      message: "Community contributions retrieved successfully.",
      data: result.data,
      meta: result.meta,
    });
  }
);

export const handleListMyPayments: RequestHandler = catchAsync(
  async (req, res) => {
    const userId = req.auth?.user.id;
    if (!userId) throw new AppError("Authentication required.", 401);

    const parsed = listPaymentsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError("Invalid payment query parameters.", 400);
    }
    const result = await listMyPayments(userId, parsed.data);
    res.status(200).json({
      success: true,
      message: "Your payment history retrieved successfully.",
      data: result.data,
      meta: result.meta,
    });
  }
);

export const handleGetPaymentById: RequestHandler = catchAsync(
  async (req, res) => {
    const user = req.auth?.user;
    if (!user) throw new AppError("Authentication required.", 401);

    const id = typeof req.params.id === "string" ? req.params.id.trim() : "";
    if (!id) throw new AppError("Payment identifier is required.", 400);

    const data = await getPaymentById(id, {
      userId: user.id,
      role: user.role ?? "donor",
    });

    res.status(200).json({
      success: true,
      message: "Payment details retrieved successfully.",
      data,
    });
  }
);

export const handleListAdminPayments: RequestHandler = catchAsync(
  async (req, res) => {
    const parsed = listPaymentsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError("Invalid payment query parameters.", 400);
    }
    const result = await listAdminPayments(parsed.data);
    res.status(200).json({
      success: true,
      message: "All payments retrieved successfully.",
      data: result.data,
      meta: result.meta,
    });
  }
);
