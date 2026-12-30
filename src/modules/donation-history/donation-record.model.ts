import mongoose, { Schema, type InferSchemaType } from "mongoose";

export const VERIFICATION_STATUSES = {
  PENDING: "pending",
  VERIFIED: "verified",
  REJECTED: "rejected",
} as const;

export const VERIFICATION_STATUS_VALUES = [
  VERIFICATION_STATUSES.PENDING,
  VERIFICATION_STATUSES.VERIFIED,
  VERIFICATION_STATUSES.REJECTED,
] as const;

export type VerificationStatus =
  (typeof VERIFICATION_STATUS_VALUES)[number];

const donationRecordSchema = new Schema(
  {
    donorId: { type: String, required: true, trim: true, index: true },
    requestId: { type: String, trim: true },
    hospitalName: { type: String, required: true, trim: true, maxlength: 200 },
    district: { type: String, required: true, trim: true, maxlength: 100 },
    donationDate: { type: Date, required: true },
    unitsDonated: { type: Number, required: true, min: 1, max: 5, default: 1 },
    verificationStatus: {
      type: String,
      required: true,
      enum: VERIFICATION_STATUS_VALUES,
      default: VERIFICATION_STATUSES.PENDING,
    },
    verifiedBy: { type: String, trim: true, default: null },
    verifiedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: "donation_records",
    strict: true,
  }
);

donationRecordSchema.index({ donorId: 1, donationDate: -1 });
donationRecordSchema.index({
  donorId: 1,
  verificationStatus: 1,
  donationDate: -1,
});
donationRecordSchema.index({ requestId: 1 }, { unique: true, sparse: true });

export type DonationRecordDoc = InferSchemaType<typeof donationRecordSchema>;

export const DonationRecordModel =
  (mongoose.models.DonationRecord as
    | mongoose.Model<DonationRecordDoc>
    | undefined) ??
  mongoose.model<DonationRecordDoc>("DonationRecord", donationRecordSchema);
