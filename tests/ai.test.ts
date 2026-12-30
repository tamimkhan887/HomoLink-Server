import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  extractBloodGroupFromText,
  extractDistrictFromText,
} from "../src/modules/ai/ai-context.service";
import {
  AI_LIMITS,
  HEMOLINK_SYSTEM_INSTRUCTION,
} from "../src/modules/ai/ai.types";
import {
  chatRequestSchema,
  createConversationSchema,
  listConversationsQuerySchema,
} from "../src/modules/ai/ai.validation";

describe("AI assistant validation and context extraction", () => {
  it("accepts a valid chat message and optional conversationId", () => {
    const parsed = chatRequestSchema.safeParse({
      message: "How can I find an O+ donor in Dhaka?",
      conversationId: "507f1f77bcf86cd799439011",
    });
    assert.equal(parsed.success, true);
  });

  it("rejects empty messages and messages exceeding max length", () => {
    assert.equal(chatRequestSchema.safeParse({ message: "   " }).success, false);
    assert.equal(
      chatRequestSchema.safeParse({
        message: "a".repeat(AI_LIMITS.MAX_MESSAGE_LENGTH + 1),
      }).success,
      false
    );
  });

  it("validates conversation creation and listing pagination", () => {
    const created = createConversationSchema.safeParse({});
    assert.equal(created.success, true);
    if (created.success) {
      assert.equal(created.data.title, "New conversation");
    }
    assert.equal(
      listConversationsQuerySchema.safeParse({ page: "1", limit: "20" })
        .success,
      true
    );
    assert.equal(
      listConversationsQuerySchema.safeParse({ limit: "99" }).success,
      false
    );
  });

  it("extracts blood groups and districts accurately without false positives", () => {
    assert.equal(
      extractBloodGroupFromText("I need O+ blood urgently in Dhaka"),
      "O+"
    );
    assert.equal(extractBloodGroupFromText("Looking for AB- donor"), "AB-");
    assert.equal(extractDistrictFromText("Any donors in Chittagong?"), "Chattogram");
    assert.equal(extractDistrictFromText("Help in Sylhet"), "Sylhet");
    assert.equal(extractDistrictFromText("What is blood donation?"), null);
  });

  it("system instruction enforces medical safety and anti-hallucination boundaries", () => {
    assert.match(HEMOLINK_SYSTEM_INSTRUCTION, /NOT a medical professional/i);
    assert.match(HEMOLINK_SYSTEM_INSTRUCTION, /Never diagnose/i);
    assert.match(HEMOLINK_SYSTEM_INSTRUCTION, /Never invent donor records/i);
    assert.match(HEMOLINK_SYSTEM_INSTRUCTION, /emergency medical services/i);
  });
});
