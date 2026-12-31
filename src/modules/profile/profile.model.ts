import mongoose, { Schema, type InferSchemaType } from "mongoose";
import { BLOOD_GROUPS } from "../../constants/blood-groups";

const applicationProfileSchema = new Schema(
  {
    userId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 30,
    },
    city: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    district: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    upazila: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    bloodGroup: {
      type: String,
      enum: [...BLOOD_GROUPS, ""],
      trim: true,
    },
    address: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    imageUrl: {
      type: String,
      trim: true,
      maxlength: 500,
    },
  },
  {
    timestamps: true,
    collection: "user_profiles",
    strict: true,
  }
);

applicationProfileSchema.index({ district: 1 });

export type ApplicationProfileDoc = InferSchemaType<
  typeof applicationProfileSchema
>;

export const ApplicationProfileModel =
  (mongoose.models.ApplicationProfile as
    | mongoose.Model<ApplicationProfileDoc>
    | undefined) ??
  mongoose.model<ApplicationProfileDoc>(
    "ApplicationProfile",
    applicationProfileSchema
  );
