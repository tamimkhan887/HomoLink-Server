import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  adminVerifyDonationSchema,
  createDonationRecordSchema,
  listDonationHistoryQuerySchema,
  updateDonationRecordSchema,
} from "../src/modules/donation-history/donation-record.validation";

describe("donation history validation", () => {
  it("accepts a valid past or today donation record", () => {
    const today = new Date().toISOString().slice(0, 10);
    const parsed = createDonationRecordSchema.safeParse({
      hospitalName: "Dhaka Medical College Hospital",
      district: "Dhaka",
      donationDate: today,
      unitsDonated: 1,
    });
    assert.equal(parsed.success, true);
  });

  it("rejects future donation dates and self-verification mass assignment", () => {
    const tomorrow = new Date(Date.now() + 86400000 * 2)
      .toISOString()
      .slice(0, 10);
    assert.equal(
      createDonationRecordSchema.safeParse({
        hospitalName: "Hospital",
        district: "Dhaka",
        donationDate: tomorrow,
      }).success,
      false
    );

    const today = new Date().toISOString().slice(0, 10);
    assert.equal(
      createDonationRecordSchema.safeParse({
        hospitalName: "Hospital",
        district: "Dhaka",
        donationDate: today,
        verificationStatus: "verified",
        donorId: "spoofed-id",
      }).success,
      false
    );

    assert.equal(
      updateDonationRecordSchema.safeParse({ verificationStatus: "verified" })
        .success,
      false
    );
  });

  it("validates admin verification enum and listing query limits", () => {
    assert.equal(
      adminVerifyDonationSchema.safeParse({ verificationStatus: "verified" })
        .success,
      true
    );
    assert.equal(
      adminVerifyDonationSchema.safeParse({ verificationStatus: "pending" })
        .success,
      false
    );
    assert.equal(
      listDonationHistoryQuerySchema.safeParse({ limit: "51" }).success,
      false
    );
  });
});
