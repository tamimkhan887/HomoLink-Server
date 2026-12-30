import mongoose, { Schema, type InferSchemaType } from "mongoose";
import { BLOOD_GROUPS } from "../../constants/blood-groups";

export const REQUEST_STATUSES = {
  PENDING: "pending",
  IN_PROGRESS: "inprogress",
  DONE: "done",
  CANCELED: "canceled",
} as const;

export const REQUEST_STATUS_VALUES = [
  REQUEST_STATUSES.PENDING,
  REQUEST_STATUSES.IN_PROGRESS,
  REQUEST_STATUSES.DONE,
  REQUEST_STATUSES.CANCELED,
] as const;

export type RequestStatus = (typeof REQUEST_STATUS_VALUES)[number];

const statusHistoryEntrySchema = new Schema(
  {
    status: { type: String, enum: REQUEST_STATUS_VALUES, required: true },
    changedBy: { type: String, required: true },
    changedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false }
);

const bloodDonationRequestSchema = new Schema(
  {
    requesterId: { type: String, required: true, trim: true, index: true },
    requesterName: { type: String, required: true, trim: true, maxlength: 120 },
    requesterEmail: { type: String, required: true, trim: true, maxlength: 200 },
    recipientName: { type: String, required: true, trim: true, maxlength: 120 },
    bloodGroup: { type: String, required: true, enum: BLOOD_GROUPS },
    unitsRequired: { type: Number, required: true, min: 1, max: 10, default: 1 },
    hospitalName: { type: String, required: true, trim: true, maxlength: 200 },
    district: { type: String, required: true, trim: true, maxlength: 100 },
    upazila: { type: String, required: true, trim: true, maxlength: 100 },
    fullAddress: { type: String, required: true, trim: true, maxlength: 300 },
    donationDate: { type: Date, required: true },
    donationTime: { type: String, required: true, trim: true, maxlength: 20 },
    requestMessage: { type: String, trim: true, maxlength: 1000, default: "" },
    status: {
      type: String,
      required: true,
      enum: REQUEST_STATUS_VALUES,
      default: REQUEST_STATUSES.PENDING,
    },
    donorId: { type: String, trim: true, default: null },
    donorName: { type: String, trim: true, default: null },
    donorEmail: { type: String, trim: true, default: null },
    statusHistory: {
      type: [statusHistoryEntrySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: "donation_requests",
    strict: true,
  }
);

bloodDonationRequestSchema.index({
  status: 1,
  bloodGroup: 1,
  district: 1,
  createdAt: -1,
});
bloodDonationRequestSchema.index({ requesterId: 1, createdAt: -1 });
bloodDonationRequestSchema.index({ donorId: 1, createdAt: -1 });

export type BloodDonationRequestDoc = InferSchemaType<
  typeof bloodDonationRequestSchema
>;

export const BloodDonationRequestModel =
  (mongoose.models.BloodDonationRequest as
    | mongoose.Model<BloodDonationRequestDoc>
    | undefined) ??
  mongoose.model<BloodDonationRequestDoc>(
    "BloodDonationRequest",
    bloodDonationRequestSchema
  );
