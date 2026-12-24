import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from "@nestjs/common";
import { DelegatedPermission } from "@prisma/client";
import type { Response } from "express";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { ContentService } from "../content/content.service";
import { StoreAccessService } from "../delegation/store-access.service";
import { InstagramService } from "./instagram.service";
import {
  instagramImportSchema,
  instagramProfilePreferencesSchema,
  type InstagramImportInput,
  type InstagramProfilePreferencesInput,
} from "./instagram.schema";

/**
 * The seller's Instagram connection.
 *
 * No endpoint here returns an access token, and none accepts one. The browser
 * only ever learns the connection's status, the handle it belongs to, and
 * where to send the seller to grant consent.
 *
 * `onBehalfOf` lets an admin working under a grant run a sync for a seller.
 * Connecting an account is deliberately not delegable — handing over
 * credentials is the seller's own act — so connect and disconnect refuse it.
 */
@Controller("instagram")
export class InstagramController {
  constructor(
    private readonly instagram: InstagramService,
    private readonly content: ContentService,
    private readonly access: StoreAccessService,
  ) {}

  @Get("connection")
  @UseGuards(AccessTokenGuard)
  async connection(
    @CurrentUser() user: AuthenticatedUser,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.STORE_CONTENT_MANAGE,
      onBehalfOf,
    );
    return this.instagram.getConnection(access.storeId);
  }

  /**
   * Starts the OAuth flow.
   *
   * Returns a URL rather than redirecting, so the portal can handle a
   * "not configured" answer as a message instead of a broken redirect.
   */
  @Post("connect")
  @UseGuards(AccessTokenGuard)
  async connect(@CurrentUser() user: AuthenticatedUser) {
    // No `onBehalfOf`: only the seller themselves may grant Instagram access.
    const access = await this.access.resolve(
      user,
      DelegatedPermission.STORE_CONTENT_MANAGE,
    );
    return this.instagram.beginConnection(access.storeId, user.userId);
  }

  /**
   * Meta's redirect target.
   *
   * Unauthenticated by necessity — the seller arrives from instagram.com, not
   * from the portal — so the `state` minted at the start of the flow is what
   * proves which store this belongs to.
   */
  @Get("callback")
  async callback(
    @Res() response: Response,
    @Query("state") state?: string,
    @Query("code") code?: string,
    @Query("error") error?: string,
    @Query("error_description") errorDescription?: string,
  ) {
    const portal = portalUrl();

    if (error) {
      // The seller declined, or Meta refused. Say so, and send them back.
      return response.redirect(
        `${portal}/products/import?instagram=denied&reason=${encodeURIComponent(
          errorDescription ?? error,
        )}`,
      );
    }
    if (!state || !code) {
      throw new BadRequestException("That Instagram redirect was incomplete.");
    }

    try {
      await this.instagram.completeConnection(state, code);
      return response.redirect(`${portal}/content?instagram=connected`);
    } catch (caught) {
      const message =
        caught instanceof Error
          ? caught.message
          : "The connection could not be completed.";
      return response.redirect(
        `${portal}/products/import?instagram=failed&reason=${encodeURIComponent(
          message,
        )}`,
      );
    }
  }

  @Delete("connection")
  @UseGuards(AccessTokenGuard)
  async disconnect(@CurrentUser() user: AuthenticatedUser) {
    // Disconnecting is the seller's own act too, for the same reason.
    const access = await this.access.resolve(
      user,
      DelegatedPermission.STORE_CONTENT_MANAGE,
    );
    return this.instagram.disconnect(access.storeId);
  }

  /* -- Profile ------------------------------------------------------ */

  /**
   * The connection and whatever profile information was last imported.
   *
   * Carries no token and no app credentials, as with every endpoint here.
   */
  @Get("profile")
  @UseGuards(AccessTokenGuard)
  async profile(
    @CurrentUser() user: AuthenticatedUser,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.STORE_CONTENT_MANAGE,
      onBehalfOf,
    );
    return this.instagram.getProfileState(access.storeId);
  }

  /**
   * Re-reads the profile from Instagram.
   *
   * Changes nothing the public sees: the seller's opt-in choices are carried
   * over untouched, and the store's own branding is in a different table
   * altogether.
   */
  @Post("profile/sync")
  @HttpCode(200)
  @UseGuards(AccessTokenGuard)
  async syncProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.STORE_CONTENT_MANAGE,
      onBehalfOf,
    );
    const profile = await this.instagram.syncProfile(access.storeId);
    await this.access.recordIfAssisted(
      access,
      user.userId,
      "instagram.profile.sync",
      { username: profile.username },
    );
    return profile;
  }

  /**
   * Turns the imported bio or photo on or off for the public page.
   *
   * Delegable like the rest of content management, and recorded when an
   * administrator does it on a seller's behalf — what shows on a seller's own
   * profile is exactly the kind of change they should be able to see who made.
   */
  @Patch("profile/preferences")
  @UseGuards(AccessTokenGuard)
  async setProfilePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(instagramProfilePreferencesSchema))
    body: InstagramProfilePreferencesInput,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.STORE_CONTENT_MANAGE,
      onBehalfOf,
    );
    const profile = await this.instagram.setProfilePreferences(
      access.storeId,
      body,
    );
    await this.access.recordIfAssisted(
      access,
      user.userId,
      "instagram.profile.preferences",
      { useBiography: profile.useBiography, usePicture: profile.usePicture },
    );
    return profile;
  }

  /** Pulls recent posts in. Everything arrives as pending, never published. */
  @Post("sync")
  @UseGuards(AccessTokenGuard)
  async sync(
    @CurrentUser() user: AuthenticatedUser,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.STORE_CONTENT_MANAGE,
      onBehalfOf,
    );
    const result = await this.instagram.sync(access.storeId);
    await this.access.recordIfAssisted(access, user.userId, "instagram.sync", {
      created: result.created,
      updated: result.updated,
    });
    return result;
  }

  /**
   * Turns chosen posts into draft products.
   *
   * Takes Instagram's own media ids, because that is what the import picker
   * shows. A post that is not in the library yet is reported as skipped with a
   * reason, rather than silently producing nothing.
   */
  @Post("import")
  @HttpCode(201)
  @UseGuards(AccessTokenGuard)
  async import(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(instagramImportSchema))
    body: InstagramImportInput,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.PRODUCT_CREATE,
      onBehalfOf,
    );
    const resolved = await this.instagram.resolveLibraryPostIds(
      access.storeId,
      body.postIds,
    );

    const skipped = resolved.missing.map((postId) => ({
      postId,
      reason:
        "That post is not in your library yet. Bring your posts in and try " +
        "again.",
    }));

    if (resolved.postIds.length === 0) {
      return { createdDraftIds: [], skipped };
    }

    const result = await this.content.toDrafts(access.storeId, {
      postIds: resolved.postIds,
    });
    await this.access.recordIfAssisted(
      access,
      user.userId,
      "instagram.import",
      {
        created: result.createdDraftIds.length,
      },
    );
    return {
      createdDraftIds: result.createdDraftIds,
      skipped: [...skipped, ...result.skipped],
    };
  }

  @Get("posts")
  @UseGuards(AccessTokenGuard)
  async posts(
    @CurrentUser() user: AuthenticatedUser,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.STORE_CONTENT_MANAGE,
      onBehalfOf,
    );
    return this.instagram.listImportablePosts(access.storeId);
  }
}

/**
 * Where to send the seller after the callback.
 *
 * The portal's own origin, from configuration — never a value taken from the
 * request, which would turn the callback into an open redirect.
 */
function portalUrl() {
  const configured =
    process.env.NEXT_PUBLIC_SELLER_PORTAL_URL?.trim() ??
    process.env.SELLER_PORTAL_URL?.trim();
  return (configured || "http://localhost:3002").replace(/\/$/, "");
}
