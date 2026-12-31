import { Router } from "express";
import { z } from "zod";
import { connectDB } from "../../config/database";
import { AppError } from "../../utils/appError";
import { catchAsync } from "../../utils/catchAsync";
import { requireAuth } from "../auth/auth.middleware";
import {
  requireActiveUser,
  requireAdmin,
} from "../authorization/authorization.middleware";
import { ContactMessageModel } from "./contact.model";

const createContactSchema = z
  .object({
    name: z.string().trim().min(1, "Please enter your full name.").max(120),
    email: z.string().trim().email("Please enter a valid email address.").max(200),
    subject: z.string().trim().min(1, "Please add a short subject.").max(200),
    message: z
      .string()
      .trim()
      .min(10, "Please enter at least 10 characters.")
      .max(3000),
  })
  .strict();

const contactRouter = Router();

contactRouter.post(
  "/",
  catchAsync(async (req, res) => {
    const parsed = createContactSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        parsed.error.issues[0]?.message ?? "Invalid contact form input.",
        400
      );
    }

    await connectDB();
    const created = await ContactMessageModel.create(parsed.data);

    res.status(201).json({
      success: true,
      message: "Your message has been received. Our team will get back to you soon.",
      data: {
        id: String(created._id),
        createdAt: created.createdAt.toISOString(),
      },
    });
  })
);

contactRouter.get(
  "/",
  requireAuth,
  requireActiveUser,
  requireAdmin,
  catchAsync(async (_req, res) => {
    await connectDB();
    const messages = await ContactMessageModel.find()
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.status(200).json({
      success: true,
      message: "Contact messages retrieved successfully.",
      data: messages.map((m) => ({
        id: String(m._id),
        name: m.name,
        email: m.email,
        subject: m.subject,
        message: m.message,
        status: m.status,
        createdAt: m.createdAt.toISOString(),
      })),
    });
  })
);

export { contactRouter };
