import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  listAdminDonationsQuerySchema,
  listUsersQuerySchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
  verifyDonationBodySchema,
} from "../src/modules/admin/admin.validation";

describe("admin validation schemas", () => {
  it("validates user listing filters and caps limit at 50", () => {
    assert.equal(
      listUsersQuerySchema.safeParse({ role: "volunteer", status: "active" })
        .success,
      true
    );
    assert.equal(
      listUsersQuerySchema.safeParse({ role: "superadmin" }).success,
      false
    );
    assert.equal(
      listUsersQuerySchema.safeParse({ limit: "100" }).success,
      false
    );
  });

  it("validates strict status, role, and donation verification payloads", () => {
    assert.equal(
      updateUserStatusSchema.safeParse({ status: "blocked", reason: "Abuse" })
        .success,
      true
    );
    assert.equal(
      updateUserStatusSchema.safeParse({ status: "deleted" }).success,
      false
    );
    assert.equal(
      updateUserRoleSchema.safeParse({ role: "admin" }).success,
      true
    );
    assert.equal(
      verifyDonationBodySchema.safeParse({ verificationStatus: "verified" })
        .success,
      true
    );
    assert.equal(
      verifyDonationBodySchema.safeParse({
        verificationStatus: "verified",
        donorId: "spoof",
      }).success,
      false
    );
    assert.equal(
      listAdminDonationsQuerySchema.safeParse({
        verificationStatus: "pending",
      }).success,
      true
    );
  });
});
