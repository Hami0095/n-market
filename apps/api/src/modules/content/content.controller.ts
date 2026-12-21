import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { DelegatedPermission } from "@prisma/client";
import {
  contentPostUpdateSchema,
  contentProductTagsSchema,
  contentReorderSchema,
  contentToDraftSchema,
  contentVisibilitySchema,
  type ContentPostUpdateInput,
  type ContentProductTagsInput,
  type ContentReorderInput,
  type ContentToDraftInput,
  type ContentVisibilityInput,
} from "@marketplace/validation/content";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import { OptionalAccessTokenGuard } from "../../common/auth/optional-access-token.guard";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { StoreAccessService } from "../delegation/store-access.service";
import { ContentService } from "./content.service";

/**
 * The seller's content library.
 *
 * As elsewhere in the portal, `onBehalfOf` lets an admin work under a grant.
 * Everything here is scoped to the resolved store, so a post id from another
 * store is a 404 rather than an edit.
 */
@Controller("seller/content")
export class ContentController {
  constructor(
    private readonly content: ContentService,
    private readonly access: StoreAccessService,
  ) {}

  @Get()
  @UseGuards(AccessTokenGuard)
  async library(
    @CurrentUser() user: AuthenticatedUser,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.resolve(user, onBehalfOf);
    return this.content.library(access.storeId);
  }

  @Get(":id")
  @UseGuards(AccessTokenGuard)
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.resolve(user, onBehalfOf);
    return this.content.get(access.storeId, id);
  }

  @Patch(":id")
  @UseGuards(AccessTokenGuard)
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(contentPostUpdateSchema))
    body: ContentPostUpdateInput,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.resolve(user, onBehalfOf);
    const post = await this.content.update(access.storeId, id, body);
    await this.access.recordIfAssisted(access, user.userId, "content.update", {
      postId: id,
    });
    return post;
  }

  /** Replaces the whole tag set, so the stored order matches what was shown. */
  @Put(":id/products")
  @UseGuards(AccessTokenGuard)
  async setProductTags(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(contentProductTagsSchema))
    body: ContentProductTagsInput,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.resolve(user, onBehalfOf);
    const post = await this.content.setProductTags(access.storeId, id, body);
    await this.access.recordIfAssisted(access, user.userId, "content.tag", {
      postId: id,
      productCount: body.productIds.length,
    });
    return post;
  }

  @Post("visibility")
  @HttpCode(200)
  @UseGuards(AccessTokenGuard)
  async setVisibility(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(contentVisibilitySchema))
    body: ContentVisibilityInput,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.resolve(user, onBehalfOf);
    const result = await this.content.setVisibility(access.storeId, body);
    await this.access.recordIfAssisted(
      access,
      user.userId,
      "content.visibility",
      { status: body.status, count: body.postIds.length },
    );
    return result;
  }

  @Post("order")
  @HttpCode(200)
  @UseGuards(AccessTokenGuard)
  async reorder(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(contentReorderSchema))
    body: ContentReorderInput,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.resolve(user, onBehalfOf);
    return this.content.reorder(access.storeId, body);
  }

  /**
   * Turns posts into draft products.
   *
   * Needs catalogue permission as well as content permission: this writes to
   * the catalogue, so content access alone must not reach it.
   */
  @Post("drafts")
  @HttpCode(201)
  @UseGuards(AccessTokenGuard)
  async toDrafts(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(contentToDraftSchema))
    body: ContentToDraftInput,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.PRODUCT_CREATE,
      onBehalfOf,
    );
    const result = await this.content.toDrafts(access.storeId, body);
    await this.access.recordIfAssisted(
      access,
      user.userId,
      "content.toDrafts",
      {
        created: result.createdDraftIds.length,
      },
    );
    return result;
  }

  @Delete(":id")
  @HttpCode(204)
  @UseGuards(AccessTokenGuard)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Query("onBehalfOf") onBehalfOf?: string,
  ): Promise<void> {
    const access = await this.resolve(user, onBehalfOf);
    await this.content.remove(access.storeId, id);
    await this.access.recordIfAssisted(access, user.userId, "content.remove", {
      postId: id,
    });
  }

  private resolve(user: AuthenticatedUser, onBehalfOf?: string) {
    return this.access.resolve(
      user,
      DelegatedPermission.STORE_CONTENT_MANAGE,
      onBehalfOf,
    );
  }
}

/**
 * The public content feed for one storefront.
 *
 * Unauthenticated and read-only. Hidden and pending posts never appear here,
 * and tags for drafts or sold-out products are filtered out by the service.
 */
@Controller("stores")
export class PublicContentController {
  constructor(private readonly content: ContentService) {}

  @Get(":username/content")
  async feed(
    @Param("username") username: string,
    @Query("limit") limit?: string,
  ) {
    const requested = Number.parseInt(limit ?? "", 10);
    return this.content.publicFeed(
      username,
      Number.isFinite(requested) ? requested : 24,
    );
  }

  /** One post, for its own shareable page. */
  @Get(":username/content/:postId")
  async post(
    @Param("username") username: string,
    @Param("postId", ParseUUIDPipe) postId: string,
  ) {
    return this.content.publicPost(username, postId);
  }
}

/**
 * The buyer-facing content feed, across every creator.
 *
 * Behind the optional guard: a signed-out visitor gets the plain recent feed,
 * and a signed-in one gets their followed creators first. Nothing private is
 * served here, so identifying the caller only changes the order.
 */
@Controller("content")
export class ContentFeedController {
  constructor(private readonly content: ContentService) {}

  @Get("feed")
  @UseGuards(OptionalAccessTokenGuard)
  async feed(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Query("limit") limit?: string,
  ) {
    const requested = Number.parseInt(limit ?? "", 10);
    return this.content.discoveryFeed(
      user?.userId ?? null,
      Number.isFinite(requested) ? requested : 24,
    );
  }
}
