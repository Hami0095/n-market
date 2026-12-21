import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import {
  onboardingProgressSchema,
  type OnboardingProgressInput,
} from "@marketplace/validation/storefront";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { OnboardingService } from "./onboarding.service";

/**
 * Onboarding progress.
 *
 * Authenticated but not role-guarded: a customer part-way through becoming a
 * seller must be able to read and write their own progress.
 */
@Controller("onboarding")
export class OnboardingController {
  constructor(private readonly onboarding: OnboardingService) {}

  @Get()
  @UseGuards(AccessTokenGuard)
  get(@CurrentUser() user: AuthenticatedUser) {
    return this.onboarding.getState(user.userId);
  }

  @Put()
  @UseGuards(AccessTokenGuard)
  save(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(onboardingProgressSchema))
    input: OnboardingProgressInput,
  ) {
    return this.onboarding.save(user.userId, input);
  }
}
