import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { DelegatedPermission } from "@prisma/client";
import {
  storefrontHomepageSchema,
  storefrontThemeSchema,
  type StorefrontHomepageInput,
  type StorefrontThemeInput,
} from "@marketplace/validation/storefront";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { StoreAccessService } from "../delegation/store-access.service";
import { StorefrontService } from "./storefront.service";

/**
 * Storefront configuration.
 *
 * Every write resolves access through StoreAccessService, so the same endpoint
 * serves a seller editing their own store and an admin editing it under a
 * grant — with the admin's reach checked per permission and every assisted
 * action audited. `onBehalfOf` is a seller profile id; omitting it means "my
 * own store".
 */
@Controller("storefront")
export class StorefrontController {
  constructor(
    private readonly storefront: StorefrontService,
    private readonly access: StoreAccessService,
  ) {}

  @Get("config")
  @UseGuards(AccessTokenGuard)
  async getConfig(
    @CurrentUser() user: AuthenticatedUser,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.STORE_THEME_MANAGE,
      onBehalfOf,
    );
    const state = await this.storefront.getState(access.storeId);
    return { ...state, assisted: access.assisted };
  }

  @Put("config/theme")
  @UseGuards(AccessTokenGuard)
  async saveTheme(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(storefrontThemeSchema))
    theme: StorefrontThemeInput,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.STORE_THEME_MANAGE,
      onBehalfOf,
    );
    const state = await this.storefront.saveDraftTheme(access.storeId, theme);
    await this.access.recordIfAssisted(
      access,
      user.userId,
      "storefront.theme",
      {
        preset: theme.preset,
      },
    );
    return state;
  }

  @Put("config/homepage")
  @UseGuards(AccessTokenGuard)
  async saveHomepage(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(storefrontHomepageSchema))
    homepage: StorefrontHomepageInput,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.STORE_HOMEPAGE_MANAGE,
      onBehalfOf,
    );
    const state = await this.storefront.saveDraftHomepage(
      access.storeId,
      homepage,
    );
    await this.access.recordIfAssisted(
      access,
      user.userId,
      "storefront.homepage",
      { sections: homepage.sections.length },
    );
    return state;
  }

  /**
   * Publishing is the seller's decision.
   *
   * An admin with STORE_THEME_MANAGE can configure a storefront but cannot
   * make it public: `onBehalfOf` is not accepted here, so assisted setup always
   * ends with the seller reviewing and publishing it themselves.
   */
  @Post("config/publish")
  @UseGuards(AccessTokenGuard)
  async publish(@CurrentUser() user: AuthenticatedUser) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.STORE_THEME_MANAGE,
    );
    return this.storefront.publish(access.storeId);
  }

  @Post("config/discard")
  @UseGuards(AccessTokenGuard)
  async discard(@CurrentUser() user: AuthenticatedUser) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.STORE_THEME_MANAGE,
    );
    return this.storefront.discardDraft(access.storeId);
  }

  /** Public: what customers see. Never exposes the draft. */
  @Get("public/:slug")
  async publicConfig(@Param("slug") slug: string) {
    return this.storefront.getPublishedBySlug(slug);
  }
}
