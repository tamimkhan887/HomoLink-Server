import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createRequestSchema,
  isAllowedStatusTransition,
  listRequestsQuerySchema,
  statusTransitionSchema,
} from "../src/modules/donations/donation-request.validation";

describe("donation request validation & lifecycle", () => {
  it("accepts a valid future donation request", () => {
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const parsed = createRequestSchema.safeParse({
      recipientName: "Nusrat Jahan",
      bloodGroup: "O+",
      unitsRequired: 2,
      hospitalName: "Dhaka Medical College Hospital",
      district: "Dhaka",
      upazila: "Dhanmondi",
      fullAddress: "Ward 4, Dhaka Medical",
      donationDate: tomorrow,
      donationTime: "10:00",
      requestMessage: "Urgent need",
    });
    assert.equal(parsed.success, true);
  });

  it("rejects past donation dates and unknown mass-assignment fields", () => {
    const parsedPast = createRequestSchema.safeParse({
      recipientName: "Test",
      bloodGroup: "A+",
      hospitalName: "Hospital",
      district: "Dhaka",
      upazila: "Mirpur",
      fullAddress: "Road 1",
      donationDate: "2020-01-01",
      donationTime: "10:00",
    });
    assert.equal(parsedPast.success, false);

    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const parsedInjected = createRequestSchema.safeParse({
      recipientName: "Test",
      bloodGroup: "A+",
      hospitalName: "Hospital",
      district: "Dhaka",
      upazila: "Mirpur",
      fullAddress: "Road 1",
      donationDate: tomorrow,
      donationTime: "10:00",
      requesterId: "spoofed-id",
      status: "done",
    });
    assert.equal(parsedInjected.success, false);
  });

  it("enforces valid status transitions only", () => {
    assert.equal(isAllowedStatusTransition("pending", "inprogress"), true);
    assert.equal(isAllowedStatusTransition("pending", "canceled"), true);
    assert.equal(isAllowedStatusTransition("pending", "done"), false);
    assert.equal(isAllowedStatusTransition("inprogress", "done"), true);
    assert.equal(isAllowedStatusTransition("inprogress", "canceled"), true);
    assert.equal(isAllowedStatusTransition("done", "pending"), false);
    assert.equal(isAllowedStatusTransition("canceled", "inprogress"), false);
  });

  it("validates query limits and status enum", () => {
    assert.equal(listRequestsQuerySchema.safeParse({ limit: "51" }).success, false);
    assert.equal(statusTransitionSchema.safeParse({ status: "done" }).success, true);
    assert.equal(statusTransitionSchema.safeParse({ status: "invalid" }).success, false);
  });
});
