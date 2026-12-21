import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from "@nestjs/common";
import { Role } from "@prisma/client";
import {
  delegatedAccessApprovalSchema,
  delegatedAccessRequestSchema,
  type DelegatedAccessApprovalInput,
  type DelegatedAccessRequestInput,
} from "@marketplace/validation/storefront";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { Roles } from "../../common/auth/roles.decorator";
import { RolesGuard } from "../../common/auth/roles.guard";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { DelegationService } from "./delegation.service";

/**
 * Delegated access.
 *
 * Seller-facing routes decide; admin-facing routes only ask and observe. An
 * admin cannot grant themselves anything here.
 */
@Controller("delegation")
export class DelegationController {
  constructor(private readonly delegation: DelegationService) {}

  /* ---- seller ---- */

  @Get("mine")
  @UseGuards(AccessTokenGuard)
  listMine(@CurrentUser() user: AuthenticatedUser) {
    return this.delegation.listForSeller(user.userId);
  }

  @Post("mine/:id/approve")
  @UseGuards(AccessTokenGuard)
  approve(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(delegatedAccessApprovalSchema))
    input: DelegatedAccessApprovalInput,
  ) {
    return this.delegation.approve(user.userId, id, input);
  }

  @Post("mine/:id/decline")
  @UseGuards(AccessTokenGuard)
  decline(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.delegation.decline(user.userId, id);
  }

  @Post("mine/:id/revoke")
  @UseGuards(AccessTokenGuard)
  revoke(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.delegation.revoke(user.userId, id);
  }

  @Get("mine/:id/activity")
  @UseGuards(AccessTokenGuard)
  async activity(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    // Ownership is checked by listing the seller's own grants first.
    const mine = await this.delegation.listForSeller(user.userId);
    if (!mine.some((grant) => grant.id === id)) return [];
    return this.delegation.auditTrail(id);
  }

  /* ---- admin ---- */

  @Post("requests")
  @UseGuards(AccessTokenGuard, RolesGuard)
  @Roles(Role.ADMIN)
  request(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(delegatedAccessRequestSchema))
    input: DelegatedAccessRequestInput,
  ) {
    return this.delegation.requestAccess(user.userId, input);
  }

  @Get("requests")
  @UseGuards(AccessTokenGuard, RolesGuard)
  @Roles(Role.ADMIN)
  listRequests(@CurrentUser() user: AuthenticatedUser) {
    return this.delegation.listForAdmin(user.userId);
  }

  @Get("requests/:sellerProfileId/active")
  @UseGuards(AccessTokenGuard, RolesGuard)
  @Roles(Role.ADMIN)
  async active(
    @CurrentUser() user: AuthenticatedUser,
    @Param("sellerProfileId", ParseUUIDPipe) sellerProfileId: string,
  ) {
    const grant = await this.delegation.activeGrant(
      user.userId,
      sellerProfileId,
    );
    return { active: grant !== null, grant };
  }
}
