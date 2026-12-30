import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  listNotificationsQuerySchema,
  updatePreferencesSchema,
} from "../src/modules/notifications/notification.validation";

describe("notification validation", () => {
  it("accepts valid listing query defaults and filters", () => {
    const def = listNotificationsQuerySchema.safeParse({});
    assert.equal(def.success, true);
    if (def.success) {
      assert.equal(def.data.page, 1);
      assert.equal(def.data.limit, 15);
    }

    const filtered = listNotificationsQuerySchema.safeParse({
      page: "2",
      limit: "20",
      unreadOnly: "true",
      type: "DONOR_RESPONDED",
    });
    assert.equal(filtered.success, true);
    if (filtered.success) {
      assert.equal(filtered.data.unreadOnly, true);
      assert.equal(filtered.data.type, "DONOR_RESPONDED");
    }
  });

  it("rejects invalid query limits, types, and empty/unknown preferences", () => {
    assert.equal(
      listNotificationsQuerySchema.safeParse({ limit: "99" }).success,
      false
    );
    assert.equal(
      listNotificationsQuerySchema.safeParse({ type: "FAKE_EVENT" }).success,
      false
    );
    assert.equal(updatePreferencesSchema.safeParse({}).success, false);
    assert.equal(
      updatePreferencesSchema.safeParse({ emailAlerts: true }).success,
      false
    );
    assert.equal(
      updatePreferencesSchema.safeParse({ donorResponses: false }).success,
      true
    );
  });
});
