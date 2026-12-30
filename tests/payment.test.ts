import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_CONTRIBUTION_PURPOSE,
  MAX_CONTRIBUTION_BDT,
  MIN_CONTRIBUTION_BDT,
} from "../src/modules/payment/payment.types";
import {
  initiatePaymentSchema,
  listPaymentsQuerySchema,
  listPublicContributionsQuerySchema,
} from "../src/modules/payment/payment.validation";
import {
  verifyGatewayMatch,
  type SSLCommerzValidationResult,
} from "../src/modules/payment/sslcommerz.service";

describe("payment validation & gateway verification", () => {
  it("accepts valid contribution amount and applies default purpose", () => {
    const parsed = initiatePaymentSchema.safeParse({ amount: 500 });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.amount, 500);
      assert.equal(parsed.data.purpose, DEFAULT_CONTRIBUTION_PURPOSE);
    }
  });

  it("rejects amounts below minimum or above maximum", () => {
    assert.equal(
      initiatePaymentSchema.safeParse({ amount: MIN_CONTRIBUTION_BDT - 1 })
        .success,
      false
    );
    assert.equal(
      initiatePaymentSchema.safeParse({ amount: MAX_CONTRIBUTION_BDT + 1 })
        .success,
      false
    );
    assert.equal(initiatePaymentSchema.safeParse({ amount: -100 }).success, false);
    assert.equal(initiatePaymentSchema.safeParse({ amount: 0 }).success, false);
  });

  it("rejects amounts with more than two decimal places", () => {
    assert.equal(
      initiatePaymentSchema.safeParse({ amount: 100.555 }).success,
      false
    );
    assert.equal(
      initiatePaymentSchema.safeParse({ amount: 100.5 }).success,
      true
    );
  });

  it("validates pagination query bounds", () => {
    const pub = listPublicContributionsQuerySchema.safeParse({
      page: "2",
      limit: "6",
    });
    assert.equal(pub.success, true);
    if (pub.success) {
      assert.equal(pub.data.page, 2);
      assert.equal(pub.data.limit, 6);
    }

    assert.equal(
      listPaymentsQuerySchema.safeParse({ status: "INVALID" }).success,
      false
    );
    assert.equal(
      listPaymentsQuerySchema.safeParse({ status: "SUCCESS", limit: "20" })
        .success,
      true
    );
  });

  it("verifies gateway match strictly on status, tran_id, currency, and amount", () => {
    const expected = {
      transactionId: "HL-123-ABC",
      amount: 500,
      currency: "BDT",
    };

    const valid: SSLCommerzValidationResult = {
      isValid: true,
      status: "VALID",
      transactionId: "HL-123-ABC",
      validationId: "VAL-1",
      bankTransactionId: "BANK-1",
      amount: 500,
      currency: "BDT",
      paymentMethod: "VISA",
    };
    assert.equal(verifyGatewayMatch(expected, valid), true);

    assert.equal(
      verifyGatewayMatch(expected, { ...valid, isValid: false }),
      false
    );
    assert.equal(
      verifyGatewayMatch(expected, { ...valid, transactionId: "HL-OTHER" }),
      false
    );
    assert.equal(
      verifyGatewayMatch(expected, { ...valid, currency: "USD" }),
      false
    );
    assert.equal(
      verifyGatewayMatch(expected, { ...valid, amount: 499 }),
      false
    );
  });
});
