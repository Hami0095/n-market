import { Injectable, InternalServerErrorException } from "@nestjs/common";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const VERSION = "v1";

/**
 * Encrypts provider credentials at rest.
 *
 * Instagram access tokens are the one secret in this system that a seller
 * hands us and cannot rotate easily, so they are never stored as plaintext
 * and never returned by any endpoint. AES-256-GCM is authenticated: a row
 * tampered with in the database fails to decrypt rather than yielding a
 * silently wrong token.
 *
 * The key comes from `CREDENTIAL_ENCRYPTION_KEY`. There is no default and no
 * fallback — an API configured without one refuses to store a token instead of
 * storing it weakly.
 */
@Injectable()
export class SecretCipherService {
  /** True when a usable key is configured, so callers can degrade honestly. */
  get configured() {
    return this.readKey() !== null;
  }

  encrypt(plaintext: string): string {
    const key = this.requireKey();
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, key, iv);
    const ciphertext = Buffer.concat([
      cipher.update(plaintext, "utf8"),
      cipher.final(),
    ]);
    return [
      VERSION,
      iv.toString("base64"),
      ciphertext.toString("base64"),
      cipher.getAuthTag().toString("base64"),
    ].join(".");
  }

  decrypt(payload: string): string {
    const key = this.requireKey();
    const parts = payload.split(".");
    if (parts.length !== 4 || parts[0] !== VERSION) {
      throw new InternalServerErrorException(
        "Stored credential is unreadable.",
      );
    }
    const iv = Buffer.from(parts[1], "base64");
    const ciphertext = Buffer.from(parts[2], "base64");
    const tag = Buffer.from(parts[3], "base64");
    if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
      throw new InternalServerErrorException(
        "Stored credential is unreadable.",
      );
    }

    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);
    try {
      return Buffer.concat([
        decipher.update(ciphertext),
        decipher.final(),
      ]).toString("utf8");
    } catch {
      // An auth-tag failure means the row was altered or the key changed.
      throw new InternalServerErrorException(
        "Stored credential could not be verified.",
      );
    }
  }

  /**
   * Compares two secrets without leaking their length difference through
   * timing. Used for the OAuth `state` check.
   */
  static safeEqual(a: string, b: string) {
    const left = createHash("sha256").update(a).digest();
    const right = createHash("sha256").update(b).digest();
    return timingSafeEqual(left, right);
  }

  private requireKey(): Buffer {
    const key = this.readKey();
    if (!key) {
      throw new InternalServerErrorException(
        "Credential encryption is not configured on this server.",
      );
    }
    return key;
  }

  /**
   * Accepts a 32-byte key as base64 or hex. A short or malformed value is
   * treated as absent rather than padded into something that looks valid.
   */
  private readKey(): Buffer | null {
    const raw = process.env.CREDENTIAL_ENCRYPTION_KEY?.trim();
    if (!raw) return null;
    const decoded = /^[0-9a-f]{64}$/i.test(raw)
      ? Buffer.from(raw, "hex")
      : Buffer.from(raw, "base64");
    return decoded.length === 32 ? decoded : null;
  }
}
