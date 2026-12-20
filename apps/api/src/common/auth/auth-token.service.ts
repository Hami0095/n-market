import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from "@nestjs/common";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Role } from "@prisma/client";

type AccessClaims = {
  sub: string;
  sid: string;
  roles: Role[];
  iat: number;
  exp: number;
};

const encode = (value: string | Buffer) =>
  Buffer.from(value).toString("base64url");

@Injectable()
export class AuthTokenService {
  private readonly secret: string;
  readonly accessTtlSeconds: number;
  readonly refreshTtlDays: number;

  constructor() {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32 || secret.startsWith("replace-with-")) {
      throw new InternalServerErrorException(
        "JWT_SECRET must be configured with at least 32 random characters.",
      );
    }
    this.secret = secret;
    this.accessTtlSeconds = parseDuration(
      process.env.JWT_EXPIRES_IN ?? "15m",
      900,
    );
    this.refreshTtlDays = parsePositiveInteger(
      process.env.AUTH_REFRESH_TOKEN_TTL_DAYS,
      30,
    );
  }

  createAccessToken(userId: string, sessionId: string, roles: Role[]) {
    const issuedAt = Math.floor(Date.now() / 1000);
    const claims: AccessClaims = {
      sub: userId,
      sid: sessionId,
      roles,
      iat: issuedAt,
      exp: issuedAt + this.accessTtlSeconds,
    };
    const header = encode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const payload = encode(JSON.stringify(claims));
    const content = `${header}.${payload}`;
    return `${content}.${this.sign(content)}`;
  }

  verifyAccessToken(token: string): AccessClaims {
    const parts = token.split(".");
    if (parts.length !== 3) throw new UnauthorizedException("Invalid session.");
    const [header, payload, signature] = parts;
    const content = `${header}.${payload}`;
    const expected = this.sign(content);
    if (!safeEqual(signature, expected)) {
      throw new UnauthorizedException("Invalid session.");
    }
    try {
      const claims = JSON.parse(
        Buffer.from(payload, "base64url").toString("utf8"),
      ) as AccessClaims;
      if (
        typeof claims.sub !== "string" ||
        typeof claims.sid !== "string" ||
        !Array.isArray(claims.roles) ||
        typeof claims.exp !== "number" ||
        claims.exp <= Math.floor(Date.now() / 1000)
      ) {
        throw new UnauthorizedException("Session expired.");
      }
      return claims;
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException("Invalid session.");
    }
  }

  sign(content: string) {
    return createHmac("sha256", this.secret)
      .update(content)
      .digest("base64url");
  }
}

function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

function parseDuration(value: string, fallback: number) {
  const match = /^([1-9]\d*)(s|m|h|d)$/.exec(value);
  if (!match) return fallback;
  const count = Number(match[1]);
  const unit = match[2];
  const multiplier =
    unit === "s" ? 1 : unit === "m" ? 60 : unit === "h" ? 3600 : 86400;
  const result = count * multiplier;
  return Number.isSafeInteger(result) ? result : fallback;
}

function parsePositiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}
