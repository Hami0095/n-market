import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { StorefrontModule } from "../storefront/storefront.module";
import { OnboardingController } from "./onboarding.controller";
import { OnboardingService } from "./onboarding.service";

@Module({
  imports: [AuthModule, StorefrontModule],
  controllers: [OnboardingController],
  providers: [OnboardingService],
})
export class OnboardingModule {}
