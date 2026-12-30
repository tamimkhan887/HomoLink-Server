import mongoose, { Schema, type InferSchemaType } from "mongoose";
import {
  BLOOD_GROUPS,
  DONOR_AVAILABILITY,
  DONOR_AVAILABILITY_VALUES,
} from "../../constants/blood-groups";

const donorProfileSchema = new Schema(
  {
    userId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    bloodGroup: {
      type: String,
      required: true,
      enum: BLOOD_GROUPS,
    },
    availability: {
      type: String,
      required: true,
      enum: DONOR_AVAILABILITY_VALUES,
      default: DONOR_AVAILABILITY.AVAILABLE,
    },
    lastDonationDate: {
      type: Date,
    },
  },
  {
    timestamps: true,
    collection: "donor_profiles",
    strict: true,
  }
);

donorProfileSchema.index({ bloodGroup: 1, availability: 1, updatedAt: -1 });

export type DonorProfileDoc = InferSchemaType<typeof donorProfileSchema>;

export const DonorProfileModel =
  (mongoose.models.DonorProfile as
    | mongoose.Model<DonorProfileDoc>
    | undefined) ??
  mongoose.model<DonorProfileDoc>("DonorProfile", donorProfileSchema);
