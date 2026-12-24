import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from "@nestjs/common";
import { Role } from "@prisma/client";
import {
  sellerOrderStageSchema,
  sellerOrderStatusChangeSchema,
  type SellerOrderStatusChangeInput,
} from "@marketplace/validation/commerce";
import type { OrderStatus as PortalStage } from "@marketplace/types";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import { Roles } from "../../common/auth/roles.decorator";
import { RolesGuard } from "../../common/auth/roles.guard";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { StoreAccessService } from "../delegation/store-access.service";
import { SellerOrdersService } from "./seller-orders.service";

/**
 * A seller's own orders.
 *
 * `onBehalfOf` is **not** accepted here, unlike the catalogue and content
 * endpoints. Confirming a delivery bills the seller a commission and writes to
 * the ledger, and an assisting admin should not be able to create a charge
 * against a seller's account on their behalf. If that is ever wanted it needs
 * its own delegated permission and its own audit trail, not a quiet reuse of
 * an existing grant.
 *
 * The store is resolved from the authenticated seller and every query is
 * scoped to it, so a reference belonging to another store is a 404.
 */
@Controller("seller/orders")
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(Role.SELLER)
export class SellerOrdersController {
  constructor(
    private readonly orders: SellerOrdersService,
    private readonly access: StoreAccessService,
  ) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query("status") status?: string,
    @Query("q") query?: string,
  ) {
    const { storeId } = await this.access.resolveOwn(user);
    return this.orders.list(storeId, {
      stage: parseStage(status),
      query,
    });
  }

  @Get(":reference")
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Param("reference") reference: string,
  ) {
    const { storeId } = await this.access.resolveOwn(user);
    return this.orders.get(storeId, reference);
  }

  @Patch(":reference/status")
  async changeStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param("reference") reference: string,
    @Body(new ZodValidationPipe(sellerOrderStatusChangeSchema))
    input: SellerOrderStatusChangeInput,
  ) {
    const { storeId } = await this.access.resolveOwn(user);
    return this.orders.changeStage(storeId, reference, input.status, {
      courier: input.courier ?? null,
      trackingNumber: input.trackingNumber ?? null,
      reason: input.reason ?? null,
    });
  }
}

/**
 * Reads the `status` filter, ignoring anything that is not a stage.
 *
 * A filter is a view, not an instruction, so an unrecognised one shows
 * everything rather than failing the request. "ALL" is the portal's own word
 * for no filter and arrives here as undefined.
 */
function parseStage(value?: string): PortalStage | undefined {
  if (!value || value === "ALL") return undefined;
  const parsed = sellerOrderStageSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  return value === "NEW" ? "NEW" : undefined;
}
