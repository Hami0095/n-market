import { BadRequestException, ConflictException } from "@nestjs/common";
import { ContactType, Prisma } from "@prisma/client";
import {
  createHash,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";

export function normalizeEmail(value: string) {
  const normalized = value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new BadRequestException("Enter a valid email address.");
  }
  return normalized;
}

export function normalizePhone(value: string) {
  let normalized = value.trim().replace(/[\s()-]/g, "");
  if (/^03\d{9}$/.test(normalized)) normalized = `+92${normalized.slice(1)}`;
  else if (/^92\d{10}$/.test(normalized)) normalized = `+${normalized}`;
  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    throw new BadRequestException(
      "Enter a valid phone number in international format.",
    );
  }
  return normalized;
}

export function normalizeContact(type: ContactType, value: string) {
  return type === ContactType.EMAIL
    ? normalizeEmail(value)
    : normalizePhone(value);
}

export function inferContactType(value: string) {
  return value.includes("@") ? ContactType.EMAIL : ContactType.PHONE;
}

export function hashSecret(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function safeHashEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

export function createVerificationCode(type: ContactType) {
  return type === ContactType.PHONE
    ? String(randomInt(100_000, 1_000_000))
    : randomBytes(32).toString("base64url");
}

export function isUniqueViolation(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export function throwContactConflict(error: unknown): never {
  if (isUniqueViolation(error)) {
    throw new ConflictException(
      "An account already uses one of those contact details.",
    );
  }
  throw error;
}
