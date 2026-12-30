import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BLOOD_GROUPS } from "../src/constants/blood-groups";
import {
  donorIdParamSchema,
  escapeRegex,
  publicDonorQuerySchema,
} from "../src/modules/donor/donor.validation";

describe("publicDonorQuerySchema", () => {
  it("accepts defaults when query is empty", () => {
    const parsed = publicDonorQuerySchema.safeParse({});
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.page, 1);
      assert.equal(parsed.data.limit, 12);
    }
  });

  it("accepts every supported blood group including positive signs", () => {
    for (const group of BLOOD_GROUPS) {
      const parsed = publicDonorQuerySchema.safeParse({ bloodGroup: group });
      assert.equal(parsed.success, true, `Expected ${group} to be valid`);
      if (parsed.success) {
        assert.equal(parsed.data.bloodGroup, group);
      }
    }
  });

  it("parses combined filters and boolean availability", () => {
    const parsed = publicDonorQuerySchema.safeParse({
      search: "Rahim",
      bloodGroup: "O+",
      district: "Dhaka",
      available: "true",
      page: "2",
      limit: "24",
    });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.deepEqual(parsed.data, {
        search: "Rahim",
        bloodGroup: "O+",
        district: "Dhaka",
        available: true,
        page: 2,
        limit: 24,
      });
    }
  });

  it("rejects invalid blood group, page, limit > 50, and availability", () => {
    assert.equal(
      publicDonorQuerySchema.safeParse({ bloodGroup: "Z+" }).success,
      false
    );
    assert.equal(
      publicDonorQuerySchema.safeParse({ page: "0" }).success,
      false
    );
    assert.equal(
      publicDonorQuerySchema.safeParse({ limit: "51" }).success,
      false
    );
    assert.equal(
      publicDonorQuerySchema.safeParse({ available: "maybe" }).success,
      false
    );
  });
});

describe("donorIdParamSchema and escapeRegex", () => {
  it("validates safe donor IDs and rejects malformed ones", () => {
    assert.equal(donorIdParamSchema.safeParse("abc_123-XYZ").success, true);
    assert.equal(donorIdParamSchema.safeParse("").success, false);
    assert.equal(donorIdParamSchema.safeParse("$ne:null").success, false);
    assert.equal(donorIdParamSchema.safeParse("../admin").success, false);
  });

  it("escapes regex metacharacters safely", () => {
    const escaped = escapeRegex("Dhaka.*(O+)?[test]");
    assert.equal(escaped, "Dhaka\\.\\*\\(O\\+\\)\\?\\[test\\]");
  });
});
