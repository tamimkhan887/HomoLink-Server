export const BLOOD_GROUPS = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
] as const;

export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const DONOR_AVAILABILITY = {
  AVAILABLE: "available",
  UNAVAILABLE: "unavailable",
} as const;

export const DONOR_AVAILABILITY_VALUES = [
  DONOR_AVAILABILITY.AVAILABLE,
  DONOR_AVAILABILITY.UNAVAILABLE,
] as const;

export type DonorAvailability =
  (typeof DONOR_AVAILABILITY)[keyof typeof DONOR_AVAILABILITY];
