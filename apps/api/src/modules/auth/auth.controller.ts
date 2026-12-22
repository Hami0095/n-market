import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { ContactType } from "@prisma/client";
import type { Request, Response } from "express";
import {
  identifierSchema,
  loginSchema,
  passwordResetSchema,
  registrationSchema,
  verificationSchema,
  type IdentifierInput,
  type LoginInput,
  type PasswordResetInput,
  type RegistrationInput,
  type VerificationInput,
} from "@marketplace/validation";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { readCookie } from "../../common/auth/access-token.guard";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { AuthService } from "./auth.service";

const ACCESS_COOKIE = "access_token";
const REFRESH_COOKIE = "refresh_token";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("register")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  register(
    @Body(new ZodValidationPipe(registrationSchema)) input: RegistrationInput,
  ) {
    return this.auth.register(input);
  }

  @Post("login")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async login(
    @Body(new ZodValidationPipe(loginSchema)) input: LoginInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.login(input, request.headers["user-agent"]);
    setAuthCookies(
      response,
      result.accessToken,
      result.accessExpiresAt,
      result.refreshToken,
      result.refreshExpiresAt,
    );
    return { user: result.user };
  }

  @Post("google")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async googleAuth(
    @Body() body: { token: string },
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.googleAuth(
      body.token,
      request.headers["user-agent"],
    );
    setAuthCookies(
      response,
      result.accessToken,
      result.accessExpiresAt,
      result.refreshToken,
      result.refreshExpiresAt,
    );
    return { user: result.user };
  }

  @Post("refresh")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.refresh(
      readCookie(request.headers.cookie, REFRESH_COOKIE),
    );
    setAuthCookies(
      response,
      result.accessToken,
      result.accessExpiresAt,
      result.refreshToken,
      result.refreshExpiresAt,
    );
    return { user: result.user };
  }

  @Post("logout")
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.auth.logout(
      readCookie(request.headers.cookie, REFRESH_COOKIE),
    );
    clearAuthCookies(response);
    return result;
  }

  @Post("verify-email")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  verifyEmail(
    @Body(new ZodValidationPipe(verificationSchema)) input: VerificationInput,
  ) {
    return this.auth.verifyContact(ContactType.EMAIL, input);
  }

  @Post("verify-phone")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  verifyPhone(
    @Body(new ZodValidationPipe(verificationSchema)) input: VerificationInput,
  ) {
    return this.auth.verifyContact(ContactType.PHONE, input);
  }

  @Post("resend-verification")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  resendVerification(
    @Body(new ZodValidationPipe(identifierSchema))
    input: IdentifierInput,
  ) {
    return this.auth.resendVerification(input.identifier);
  }

  @Post("forgot-password")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  forgotPassword(
    @Body(new ZodValidationPipe(identifierSchema)) input: IdentifierInput,
  ) {
    return this.auth.forgotPassword(input.identifier);
  }

  @Post("reset-password")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  resetPassword(
    @Body(new ZodValidationPipe(passwordResetSchema))
    input: PasswordResetInput,
  ) {
    return this.auth.resetPassword(
      input.identifier,
      input.code,
      input.password,
    );
  }

  @Get("me")
  @UseGuards(AccessTokenGuard)
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.auth.getMe(user.userId);
  }
}

function cookieOptions(maxAge?: number) {
  return {
    httpOnly: true,
    secure:
      process.env.COOKIE_SECURE === "true" ||
      process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    path: "/",
    ...(maxAge === undefined ? {} : { maxAge }),
  };
}

function setAuthCookies(
  response: Response,
  accessToken: string,
  accessExpiresAt: Date,
  refreshToken: string,
  refreshExpiresAt: Date,
) {
  response.cookie(
    ACCESS_COOKIE,
    accessToken,
    cookieOptions(Math.max(0, accessExpiresAt.getTime() - Date.now())),
  );
  response.cookie(
    REFRESH_COOKIE,
    refreshToken,
    cookieOptions(Math.max(0, refreshExpiresAt.getTime() - Date.now())),
  );
}

function clearAuthCookies(response: Response) {
  const options = cookieOptions();
  response.clearCookie(ACCESS_COOKIE, options);
  response.clearCookie(REFRESH_COOKIE, options);
}
