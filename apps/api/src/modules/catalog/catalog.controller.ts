import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { DelegatedPermission } from "@prisma/client";
import { z } from "zod";
import {
  catalogueProductSchema,
  type CatalogueProductInput,
} from "@marketplace/validation/catalogue";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { StoreAccessService } from "../delegation/store-access.service";
import { CatalogService } from "./catalog.service";

const publishSchema = z.object({ published: z.boolean() }).strict();

/**
 * The seller's own catalogue.
 *
 * As with storefront configuration, `onBehalfOf` lets an admin work on a
 * seller's catalogue under a grant. Creating, editing and image management are
 * separate permissions, so a seller can allow one without the others.
 */
@Controller("seller/catalogue")
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly access: StoreAccessService,
  ) {}

  @Get()
  @UseGuards(AccessTokenGuard)
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.PRODUCT_EDIT,
      onBehalfOf,
    );
    return this.catalog.list(access.storeId);
  }

  @Get(":id")
  @UseGuards(AccessTokenGuard)
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.PRODUCT_EDIT,
      onBehalfOf,
    );
    return this.catalog.get(access.storeId, id);
  }

  @Post()
  @UseGuards(AccessTokenGuard)
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(catalogueProductSchema))
    input: CatalogueProductInput,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.PRODUCT_CREATE,
      onBehalfOf,
    );
    const product = await this.catalog.create(access.storeId, input);
    await this.access.recordIfAssisted(access, user.userId, "product.created", {
      productId: product.id,
      name: product.name,
    });
    return product;
  }

  @Put(":id")
  @UseGuards(AccessTokenGuard)
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(catalogueProductSchema))
    input: CatalogueProductInput,
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.PRODUCT_EDIT,
      onBehalfOf,
    );
    const product = await this.catalog.update(access.storeId, id, input);
    await this.access.recordIfAssisted(access, user.userId, "product.updated", {
      productId: id,
    });
    return product;
  }

  @Patch(":id/published")
  @UseGuards(AccessTokenGuard)
  async setPublished(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(publishSchema)) input: { published: boolean },
    @Query("onBehalfOf") onBehalfOf?: string,
  ) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.PRODUCT_EDIT,
      onBehalfOf,
    );
    const product = await this.catalog.setPublished(
      access.storeId,
      id,
      input.published,
    );
    await this.access.recordIfAssisted(
      access,
      user.userId,
      input.published ? "product.published" : "product.unpublished",
      { productId: id },
    );
    return product;
  }

  /**
   * Deletion is the owner's decision.
   *
   * `onBehalfOf` is not accepted: an assisting admin can add and edit
   * products, but cannot remove a seller's work.
   */
  @Delete(":id")
  @UseGuards(AccessTokenGuard)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.PRODUCT_EDIT,
    );
    await this.catalog.remove(access.storeId, id);
    return { success: true as const };
  }
}
