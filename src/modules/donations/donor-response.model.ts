import mongoose, { Schema, type InferSchemaType } from "mongoose";

export const RESPONSE_STATUSES = [
  "accepted",
  "declined",
  "withdrawn",
] as const;

export type ResponseStatus = (typeof RESPONSE_STATUSES)[number];

const donorResponseSchema = new Schema(
  {
    requestId: {
      type: Schema.Types.ObjectId,
      ref: "BloodDonationRequest",
      required: true,
    },
    donorId: { type: String, required: true, trim: true },
    donorName: { type: String, required: true, trim: true, maxlength: 120 },
    status: {
      type: String,
      required: true,
      enum: RESPONSE_STATUSES,
      default: "accepted",
    },
  },
  {
    timestamps: true,
    collection: "donor_responses",
    strict: true,
  }
);

// Atomic uniqueness: prevents duplicate responses from the same donor
donorResponseSchema.index({ requestId: 1, donorId: 1 }, { unique: true });
donorResponseSchema.index({ donorId: 1, createdAt: -1 });

export type DonorResponseDoc = InferSchemaType<typeof donorResponseSchema>;

export const DonorResponseModel =
  (mongoose.models.DonorResponse as
    | mongoose.Model<DonorResponseDoc>
    | undefined) ??
  mongoose.model<DonorResponseDoc>("DonorResponse", donorResponseSchema);
