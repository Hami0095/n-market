import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Role } from "@prisma/client";
import type {
  SellerOnboardingInput,
  StoreSettingsInput,
} from "@marketplace/validation";
import {
  sellerOnboardingSchema,
  storeSettingsSchema,
} from "@marketplace/validation";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { Roles } from "../../common/auth/roles.decorator";
import { RolesGuard } from "../../common/auth/roles.guard";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { SellersService } from "./sellers.service";

@Controller("seller")
export class SellersController {
  constructor(private readonly sellers: SellersService) {}

  @Post("onboarding")
  @UseGuards(AccessTokenGuard)
  onboard(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(sellerOnboardingSchema))
    input: SellerOnboardingInput,
  ) {
    return this.sellers.onboard(user.userId, input);
  }

  @Get("me")
  @UseGuards(AccessTokenGuard, RolesGuard)
  @Roles(Role.SELLER)
  getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.sellers.getMe(user.userId);
  }

  @Patch("store")
  @UseGuards(AccessTokenGuard, RolesGuard)
  @Roles(Role.SELLER)
  updateStore(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(storeSettingsSchema))
    input: StoreSettingsInput,
  ) {
    return this.sellers.updateStore(user.userId, input);
  }

  @Post("store/logo")
  @UseGuards(AccessTokenGuard, RolesGuard)
  @Roles(Role.SELLER)
  @UseInterceptors(
    FileInterceptor("file", { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  uploadLogo(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.sellers.uploadLogo(user.userId, file);
  }

  // A separate route rather than a `:kind` parameter: the kind decides where
  // the bytes are filed, and a path segment the caller fills in is one typo
  // away from a namespace nobody meant.
  @Post("store/cover")
  @UseGuards(AccessTokenGuard, RolesGuard)
  @Roles(Role.SELLER)
  @UseInterceptors(
    FileInterceptor("file", { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  uploadCover(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.sellers.uploadCover(user.userId, file);
  }
}
