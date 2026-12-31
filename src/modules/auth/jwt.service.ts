import crypto from "node:crypto";
import { env } from "../../config/env";
import { AppError } from "../../utils/appError";

export interface JwtPayload {
  sub: string;
  email: string;
  name: string;
  iat: number;
  exp: number;
}

const DEFAULT_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + "=".repeat(padLen), "base64");
}

function getSigningSecret(): string {
  const secret = env.jwtSecret || env.betterAuthSecret;
  if (!secret || secret.length < 16) {
    throw new AppError(
      "JWT signing secret is not configured on the server.",
      503
    );
  }
  return secret;
}

/**
 * Signs a standard RFC 7519 HS256 JWT using Node's built-in crypto module.
 * Role/status are intentionally NOT trusted from the token — `requireActiveUser`
 * always loads fresh authorization data from MongoDB.
 */
export function signAccessToken(
  user: { id: string; email: string; name: string },
  ttlSeconds: number = DEFAULT_TTL_SECONDS,
  overrideSecret?: string
): { token: string; expiresIn: number } {
  const secret = overrideSecret ?? getSigningSecret();
  const now = Math.floor(Date.now() / 1000);

  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      name: user.name,
      iat: now,
      exp: now + ttlSeconds,
    } satisfies JwtPayload)
  );

  const signingInput = `${header}.${payload}`;
  const signature = crypto
    .createHmac("sha256", secret)
    .update(signingInput)
    .digest();

  return {
    token: `${signingInput}.${base64UrlEncode(signature)}`,
    expiresIn: ttlSeconds,
  };
}

/**
 * Verifies an HS256 JWT strictly:
 * - Rejects malformed tokens
 * - Rejects non-HS256 algorithms (prevents alg: "none" downgrade attacks)
 * - Uses constant-time HMAC comparison (`timingSafeEqual`)
 * - Rejects expired tokens
 */
export function verifyAccessToken(
  token: string,
  overrideSecret?: string
): JwtPayload {
  const secret = overrideSecret ?? getSigningSecret();
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new AppError("Invalid authentication token.", 401);
  }

  const [headerPart, payloadPart, signaturePart] = parts;
  if (!headerPart || !payloadPart || !signaturePart) {
    throw new AppError("Invalid authentication token.", 401);
  }

  let header: { alg?: string; typ?: string };
  try {
    header = JSON.parse(base64UrlDecode(headerPart).toString("utf8")) as {
      alg?: string;
      typ?: string;
    };
  } catch {
    throw new AppError("Invalid authentication token header.", 401);
  }

  if (header.alg !== "HS256") {
    throw new AppError("Unsupported authentication token algorithm.", 401);
  }

  const signingInput = `${headerPart}.${payloadPart}`;
  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(signingInput)
    .digest();
  const actualSig = base64UrlDecode(signaturePart);

  if (
    expectedSig.length !== actualSig.length ||
    !crypto.timingSafeEqual(expectedSig, actualSig)
  ) {
    throw new AppError("Invalid authentication token signature.", 401);
  }

  let payload: Partial<JwtPayload>;
  try {
    payload = JSON.parse(
      base64UrlDecode(payloadPart).toString("utf8")
    ) as Partial<JwtPayload>;
  } catch {
    throw new AppError("Invalid authentication token payload.", 401);
  }

  if (
    typeof payload.sub !== "string" ||
    !payload.sub ||
    typeof payload.email !== "string" ||
    typeof payload.name !== "string" ||
    typeof payload.iat !== "number" ||
    typeof payload.exp !== "number"
  ) {
    throw new AppError("Invalid authentication token claims.", 401);
  }

  const now = Math.floor(Date.now() / 1000);
  if (payload.exp <= now) {
    throw new AppError("Authentication token has expired.", 401);
  }

  return payload as JwtPayload;
}
