import {
  BadRequestException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import {
  ContactType,
  IdentityTokenPurpose,
  Role,
  UserStatus,
} from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { randomBytes, randomUUID } from "node:crypto";
import type {
  LoginInput,
  RegistrationInput,
  VerificationInput,
} from "@marketplace/validation";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { SupabaseService } from "../../infrastructure/supabase/supabase.service";
import {
  IDENTITY_DELIVERY_PROVIDER,
  type IdentityDeliveryProvider,
} from "../../infrastructure/providers/identity-delivery.interface";
import { AuthTokenService } from "../../common/auth/auth-token.service";
import {
  createVerificationCode,
  hashSecret,
  inferContactType,
  normalizeContact,
  normalizeEmail,
  normalizePhone,
  safeHashEqual,
  throwContactConflict,
} from "../identity/identity.utils";
import {
  toUserSummary,
  userSummaryInclude,
  type UserWithIdentity,
} from "../identity/identity.mapper";

const MAX_TOKEN_ATTEMPTS = 5;
const GENERIC_RESET_MESSAGE =
  "If an account with that verified contact exists, instructions will be provided.";

@Injectable()
export class AuthService {
  private readonly dummyPasswordHash: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: AuthTokenService,
    private readonly supabase: SupabaseService,
    @Inject(IDENTITY_DELIVERY_PROVIDER)
    private readonly delivery: IdentityDeliveryProvider,
  ) {
    this.dummyPasswordHash = bcrypt.hash(
      derivePassword(randomBytes(32).toString("hex")),
      12,
    );
  }

  async register(input: RegistrationInput) {
    const email = normalizeEmail(input.email);
    const phone = normalizePhone(input.phone);
    const passwordHash = await hashPassword(input.password);

    let user: UserWithIdentity;
    try {
      user = await this.prisma.user.create({
        data: {
          role: [Role.CUSTOMER],
          status: UserStatus.ACTIVE,
          firstName: input.firstName,
          lastName: input.lastName,
          passwordHash,
          contacts: {
            create: [
              {
                type: ContactType.EMAIL,
                value: email,
                isPrimary: true,
              },
              {
                type: ContactType.PHONE,
                value: phone,
                isPrimary: true,
              },
            ],
          },
        },
        include: userSummaryInclude,
      });
    } catch (error) {
      throwContactConflict(error);
    }

    const delivery = await Promise.all(
      user.contacts.map(async (contact) => ({
        type: contact.type,
        ...(await this.issueToken(
          user.id,
          contact.id,
          contact.type,
          contact.value,
          contact.type === ContactType.EMAIL
            ? IdentityTokenPurpose.EMAIL_VERIFICATION
            : IdentityTokenPurpose.PHONE_VERIFICATION,
        )),
      })),
    );
    return { user: toUserSummary(user), delivery };
  }

  async login(input: LoginInput, userAgent?: string) {
    const type = inferContactType(input.identifier);
    const value = normalizeContact(type, input.identifier);
    const user = await this.prisma.user.findFirst({
      where: {
        contacts: { some: { type, value } },
      },
      include: userSummaryInclude,
    });
    const contact = user?.contacts.find(
      (candidate) =>
        candidate.type === type &&
        candidate.value === value &&
        candidate.verifiedAt !== null,
    );
    const passwordHash = user?.passwordHash ?? (await this.dummyPasswordHash);
    const passwordMatches = await bcrypt.compare(
      derivePassword(input.password),
      passwordHash,
    );

    if (
      !user ||
      !contact ||
      !passwordMatches ||
      user.status !== UserStatus.ACTIVE
    ) {
      throw new UnauthorizedException("Invalid contact or password.");
    }
    return this.createSession(user, userAgent);
  }

  async googleAuth(supabaseToken: string, userAgent?: string) {
    const googleUser = await this.supabase.getUser(supabaseToken);
    if (!googleUser?.email) {
      throw new UnauthorizedException("Google sign-in could not be verified.");
    }

    const email = normalizeEmail(googleUser.email);
    const meta = googleUser.user_metadata as Record<string, string> | undefined;
    const fullName = meta?.full_name ?? meta?.name ?? "";
    const firstName = fullName.split(" ")[0] || null;
    const lastName = fullName.split(" ").slice(1).join(" ") || null;
    const profileImageUrl = meta?.avatar_url ?? meta?.picture ?? null;

    let user = await this.prisma.user.findFirst({
      where: { contacts: { some: { type: ContactType.EMAIL, value: email } } },
      include: userSummaryInclude,
    });

    if (!user) {
      try {
        user = await this.prisma.user.create({
          data: {
            role: [Role.CUSTOMER],
            status: UserStatus.ACTIVE,
            firstName,
            lastName,
            profileImageUrl,
            contacts: {
              create: [
                {
                  type: ContactType.EMAIL,
                  value: email,
                  isPrimary: true,
                  verifiedAt: new Date(),
                },
              ],
            },
          },
          include: userSummaryInclude,
        });
      } catch (error) {
        throwContactConflict(error);
        throw error;
      }
    } else {
      const updates: Record<string, unknown> = {};
      if (!user.profileImageUrl && profileImageUrl) {
        updates.profileImageUrl = profileImageUrl;
      }
      if (Object.keys(updates).length) {
        await this.prisma.user.update({
          where: { id: user.id },
          data: updates,
        });
        user = { ...user, ...updates } as UserWithIdentity;
      }
      const emailContact = user.contacts.find(
        (c) => c.type === ContactType.EMAIL && c.value === email,
      );
      if (emailContact && !emailContact.verifiedAt) {
        await this.prisma.userContact.update({
          where: { id: emailContact.id },
          data: { verifiedAt: new Date() },
        });
      }
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException("This account has been suspended.");
    }

    return this.createSession(user, userAgent);
  }

  async refresh(refreshToken: string | undefined) {
    const parsed = parseRefreshToken(refreshToken);
    if (!parsed) throw new UnauthorizedException("Sign in again to continue.");
    const now = new Date();
    const session = await this.prisma.userSession.findUnique({
      where: { id: parsed.sessionId },
      include: { user: { include: userSummaryInclude } },
    });
    if (
      !session ||
      session.revokedAt ||
      session.expiresAt <= now ||
      session.user.status !== UserStatus.ACTIVE
    ) {
      throw new UnauthorizedException("Sign in again to continue.");
    }

    if (!safeHashEqual(session.tokenHash, hashSecret(parsed.token))) {
      await this.prisma.userSession.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: now },
      });
      throw new UnauthorizedException(
        "This session could not be refreshed. Sign in again.",
      );
    }

    const nextSecret = randomBytes(32).toString("base64url");
    const nextRefreshToken = `${session.id}.${nextSecret}`;
    const nextExpiry = new Date(
      now.getTime() + this.tokens.refreshTtlDays * 24 * 60 * 60 * 1000,
    );
    const rotated = await this.prisma.userSession.updateMany({
      where: {
        id: session.id,
        tokenHash: session.tokenHash,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        tokenHash: hashSecret(nextRefreshToken),
        lastUsedAt: now,
        expiresAt: nextExpiry,
      },
    });
    if (rotated.count !== 1) {
      await this.prisma.userSession.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: now },
      });
      throw new UnauthorizedException(
        "This session could not be refreshed. Sign in again.",
      );
    }

    return {
      user: toUserSummary(session.user),
      accessToken: this.tokens.createAccessToken(
        session.userId,
        session.id,
        session.user.role,
      ),
      accessExpiresAt: new Date(
        now.getTime() + this.tokens.accessTtlSeconds * 1000,
      ),
      refreshToken: nextRefreshToken,
      refreshExpiresAt: nextExpiry,
    };
  }

  async logout(refreshToken?: string) {
    const parsed = parseRefreshToken(refreshToken);
    if (parsed) {
      await this.prisma.userSession.updateMany({
        where: { id: parsed.sessionId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { success: true as const };
  }

  async verifyContact(type: ContactType, input: VerificationInput) {
    const value = normalizeContact(type, input.contact);
    const contact = await this.prisma.userContact.findUnique({
      where: { type_value: { type, value } },
    });
    const purpose =
      type === ContactType.EMAIL
        ? IdentityTokenPurpose.EMAIL_VERIFICATION
        : IdentityTokenPurpose.PHONE_VERIFICATION;
    if (!contact)
      throw new BadRequestException(
        "The verification code is invalid or expired.",
      );
    await this.consumeToken(contact.userId, contact.id, purpose, input.code);
    return { success: true as const };
  }

  async sendContactVerification(userId: string, contactId: string) {
    const contact = await this.prisma.userContact.findFirst({
      where: { id: contactId, userId },
    });
    if (!contact) throw new UnauthorizedException("Contact not found.");
    if (contact.verifiedAt) {
      throw new BadRequestException("This contact is already verified.");
    }
    return this.issueToken(
      userId,
      contact.id,
      contact.type,
      contact.value,
      contact.type === ContactType.EMAIL
        ? IdentityTokenPurpose.EMAIL_VERIFICATION
        : IdentityTokenPurpose.PHONE_VERIFICATION,
    );
  }

  async resendVerification(contactValue: string) {
    const type = inferContactType(contactValue);
    const value = normalizeContact(type, contactValue);
    const contact = await this.prisma.userContact.findUnique({
      where: { type_value: { type, value } },
    });
    if (!contact || contact.verifiedAt) {
      return {
        message: "If verification is needed, instructions will be provided.",
      };
    }
    const result = await this.issueToken(
      contact.userId,
      contact.id,
      type,
      value,
      type === ContactType.EMAIL
        ? IdentityTokenPurpose.EMAIL_VERIFICATION
        : IdentityTokenPurpose.PHONE_VERIFICATION,
    );
    if (
      process.env.NODE_ENV !== "development" &&
      process.env.NODE_ENV !== "test"
    ) {
      return {
        message: "If verification is needed, instructions will be provided.",
      };
    }
    return {
      message: "If verification is needed, instructions will be provided.",
      delivery: { type, ...result },
    };
  }

  async forgotPassword(identifier: string) {
    const type = inferContactType(identifier);
    const value = normalizeContact(type, identifier);
    const contact = await this.prisma.userContact.findUnique({
      where: { type_value: { type, value } },
      include: { user: true },
    });
    let receipt: { status: "mock" | "not_configured"; previewCode?: string } = {
      status: "not_configured",
    };
    if (contact?.verifiedAt && contact.user.status === UserStatus.ACTIVE) {
      receipt = await this.issueToken(
        contact.userId,
        contact.id,
        type,
        value,
        IdentityTokenPurpose.PASSWORD_RESET,
      );
    }
    return {
      message: GENERIC_RESET_MESSAGE,
      delivery: { type, ...receipt },
    };
  }

  async resetPassword(identifier: string, code: string, password: string) {
    const type = inferContactType(identifier);
    const value = normalizeContact(type, identifier);
    const contact = await this.prisma.userContact.findUnique({
      where: { type_value: { type, value } },
    });
    if (!contact?.verifiedAt) {
      throw new BadRequestException("The reset code is invalid or expired.");
    }
    const challenge = await this.findChallenge(
      contact.id,
      IdentityTokenPurpose.PASSWORD_RESET,
    );
    if (!challenge || !safeHashEqual(challenge.tokenHash, hashSecret(code))) {
      if (challenge) {
        await this.prisma.identityToken.update({
          where: { id: challenge.id },
          data: { attempts: { increment: 1 } },
        });
      }
      throw new BadRequestException("The reset code is invalid or expired.");
    }

    const passwordHash = await hashPassword(password);
    const now = new Date();
    const consumed = await this.prisma.$transaction(async (transaction) => {
      const claimed = await transaction.identityToken.updateMany({
        where: {
          id: challenge.id,
          consumedAt: null,
          expiresAt: { gt: now },
          attempts: { lt: MAX_TOKEN_ATTEMPTS },
        },
        data: { consumedAt: now },
      });
      if (claimed.count !== 1) return false;
      await transaction.user.update({
        where: { id: contact.userId },
        data: { passwordHash },
      });
      await transaction.userSession.updateMany({
        where: { userId: contact.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await transaction.identityToken.updateMany({
        where: {
          userId: contact.userId,
          purpose: IdentityTokenPurpose.PASSWORD_RESET,
          consumedAt: null,
        },
        data: { consumedAt: now },
      });
      return true;
    });
    if (!consumed) {
      throw new BadRequestException("The reset code is invalid or expired.");
    }
    return { success: true as const };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: userSummaryInclude,
    });
    if (!user) throw new UnauthorizedException("Sign in to continue.");
    return toUserSummary(user);
  }

  private async createSession(user: UserWithIdentity, userAgent?: string) {
    const sessionId = randomUUID();
    const refreshToken = `${sessionId}.${randomBytes(32).toString("base64url")}`;
    const refreshExpiresAt = new Date(
      Date.now() + this.tokens.refreshTtlDays * 24 * 60 * 60 * 1000,
    );
    await this.prisma.userSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        familyId: sessionId,
        tokenHash: hashSecret(refreshToken),
        expiresAt: refreshExpiresAt,
        userAgent: userAgent?.slice(0, 512),
      },
    });
    return {
      user: toUserSummary(user),
      accessToken: this.tokens.createAccessToken(user.id, sessionId, user.role),
      accessExpiresAt: new Date(
        Date.now() + this.tokens.accessTtlSeconds * 1000,
      ),
      refreshToken,
      refreshExpiresAt,
    };
  }

  private async issueToken(
    userId: string,
    contactId: string,
    type: ContactType,
    value: string,
    purpose: IdentityTokenPurpose,
  ) {
    const code = createVerificationCode(type);
    const expiresAt = new Date(
      Date.now() +
        (purpose === IdentityTokenPurpose.PHONE_VERIFICATION ? 10 : 30) *
          60 *
          1000,
    );
    await this.prisma.$transaction(async (transaction) => {
      await transaction.identityToken.updateMany({
        where: {
          userId,
          contactId,
          purpose,
          consumedAt: null,
        },
        data: { consumedAt: new Date() },
      });
      await transaction.identityToken.create({
        data: {
          userId,
          contactId,
          purpose,
          tokenHash: hashSecret(code),
          expiresAt,
        },
      });
    });
    return this.delivery.deliver({ type, value, code, purpose });
  }

  private async findChallenge(
    contactId: string,
    purpose: IdentityTokenPurpose,
  ) {
    return this.prisma.identityToken.findFirst({
      where: {
        contactId,
        purpose,
        consumedAt: null,
        expiresAt: { gt: new Date() },
        attempts: { lt: MAX_TOKEN_ATTEMPTS },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  private async consumeToken(
    userId: string,
    contactId: string,
    purpose: IdentityTokenPurpose,
    code: string,
  ) {
    const challenge = await this.findChallenge(contactId, purpose);
    if (!challenge || !safeHashEqual(challenge.tokenHash, hashSecret(code))) {
      if (challenge) {
        await this.prisma.identityToken.update({
          where: { id: challenge.id },
          data: { attempts: { increment: 1 } },
        });
      }
      throw new BadRequestException(
        "The verification code is invalid or expired.",
      );
    }

    const now = new Date();
    const consumed = await this.prisma.$transaction(async (transaction) => {
      const claimed = await transaction.identityToken.updateMany({
        where: {
          id: challenge.id,
          userId,
          contactId,
          purpose,
          consumedAt: null,
          expiresAt: { gt: now },
          attempts: { lt: MAX_TOKEN_ATTEMPTS },
        },
        data: { consumedAt: now },
      });
      if (claimed.count !== 1) return false;
      await transaction.userContact.update({
        where: { id: contactId },
        data: { verifiedAt: now },
      });
      return true;
    });
    if (!consumed) {
      throw new BadRequestException(
        "The verification code is invalid or expired.",
      );
    }
  }
}

export function parseRefreshToken(token: string | undefined) {
  if (!token) return undefined;
  const separator = token.indexOf(".");
  if (separator <= 0 || !/^[0-9a-f-]{36}$/i.test(token.slice(0, separator))) {
    return undefined;
  }
  return {
    sessionId: token.slice(0, separator),
    token,
  };
}

export function derivePassword(password: string) {
  return hashSecret(`marketplace-password\0${password}`);
}

export async function hashPassword(password: string) {
  return bcrypt.hash(derivePassword(password), 12);
}
