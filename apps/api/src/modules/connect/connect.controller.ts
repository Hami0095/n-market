import { Controller, Get, HttpCode, Post, UseGuards } from "@nestjs/common";
import { Role } from "@prisma/client";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { Roles } from "../../common/auth/roles.decorator";
import { RolesGuard } from "../../common/auth/roles.guard";
import { ConnectService } from "./connect.service";

/**
 * A seller's own payout account.
 *
 * Every route is scoped to the authenticated seller's own store and takes no
 * body at all. There is deliberately nothing to send: an endpoint that
 * accepted an account id, a country or a store id would be an endpoint that
 * could be asked to point one seller's earnings at another seller's account.
 */
@Controller("seller/connect")
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(Role.SELLER)
export class ConnectController {
  constructor(private readonly connect: ConnectService) {}

  @Post("account")
  @HttpCode(200)
  createAccount(@CurrentUser() user: AuthenticatedUser) {
    return this.connect.createAccount(user.userId);
  }

  @Post("session")
  @HttpCode(200)
  createSession(@CurrentUser() user: AuthenticatedUser) {
    return this.connect.createOnboardingSession(user.userId);
  }

  @Get("status")
  getStatus(@CurrentUser() user: AuthenticatedUser) {
    return this.connect.getStatus(user.userId);
  }
}
