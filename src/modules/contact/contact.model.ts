import mongoose, { Schema, type InferSchemaType } from "mongoose";

const contactMessageSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, maxlength: 200 },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    status: {
      type: String,
      enum: ["new", "reviewed"],
      default: "new",
      required: true,
    },
  },
  {
    timestamps: true,
    collection: "contact_messages",
    strict: true,
  }
);

contactMessageSchema.index({ status: 1, createdAt: -1 });

export type ContactMessageDoc = InferSchemaType<typeof contactMessageSchema>;

export const ContactMessageModel =
  (mongoose.models.ContactMessage as
    | mongoose.Model<ContactMessageDoc>
    | undefined) ??
  mongoose.model<ContactMessageDoc>("ContactMessage", contactMessageSchema);
