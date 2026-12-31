import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  signAccessToken,
  verifyAccessToken,
} from "../src/modules/auth/jwt.service";

const TEST_SECRET = "test-jwt-secret-key-with-sufficient-entropy-12345";

describe("JWT token signing and verification", () => {
  it("signs and verifies a valid HS256 JWT token", () => {
    const { token, expiresIn } = signAccessToken(
      { id: "user-123", email: "donor@example.com", name: "Nadia Rahman" },
      3600,
      TEST_SECRET
    );

    assert.equal(expiresIn, 3600);
    assert.equal(token.split(".").length, 3);

    const claims = verifyAccessToken(token, TEST_SECRET);
    assert.equal(claims.sub, "user-123");
    assert.equal(claims.email, "donor@example.com");
    assert.equal(claims.name, "Nadia Rahman");
    assert.ok(claims.exp > claims.iat);
  });

  it("rejects tokens signed with a different secret or tampered payload", () => {
    const { token } = signAccessToken(
      { id: "user-123", email: "donor@example.com", name: "Nadia" },
      3600,
      TEST_SECRET
    );

    assert.throws(() => verifyAccessToken(token, "wrong-secret-key-value-99999"));

    const [h, p, s] = token.split(".");
    const tampered = `${h}.${Buffer.from(
      JSON.stringify({
        sub: "admin-1",
        email: "admin@example.com",
        name: "Evil",
        iat: 1,
        exp: 9999999999,
      })
    ).toString("base64url")}.${s}`;
    assert.throws(() => verifyAccessToken(tampered, TEST_SECRET));
    assert.ok(p);
  });

  it("rejects expired tokens and alg:none downgrade attempts", () => {
    const { token: expired } = signAccessToken(
      { id: "user-123", email: "donor@example.com", name: "Nadia" },
      -10,
      TEST_SECRET
    );
    assert.throws(() => verifyAccessToken(expired, TEST_SECRET), /expired/i);

    const noneHeader = Buffer.from(
      JSON.stringify({ alg: "none", typ: "JWT" })
    ).toString("base64url");
    const payload = Buffer.from(
      JSON.stringify({
        sub: "user-123",
        email: "donor@example.com",
        name: "Nadia",
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
      })
    ).toString("base64url");
    assert.throws(
      () => verifyAccessToken(`${noneHeader}.${payload}.sig`, TEST_SECRET),
      /algorithm/i
    );
  });

  it("rejects malformed token strings", () => {
    assert.throws(() => verifyAccessToken("not-a-jwt", TEST_SECRET));
    assert.throws(() => verifyAccessToken("a.b", TEST_SECRET));
  });
});
