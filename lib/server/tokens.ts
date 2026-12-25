import "server-only";
import { createHash, randomBytes } from "node:crypto";

/** 256 random bits, safe to use in a URL. */
export function createToken(): string {
  return randomBytes(32).toString("base64url");
}

export function isToken(value: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(value);
}

/** Only this hash is stored. Tokens are random, so they need no salt. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
