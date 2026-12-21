import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import { DelegatedPermission } from "@prisma/client";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import { StoreAccessService } from "../delegation/store-access.service";
import { FollowsService } from "./follows.service";

/**
 * Following a store, from the customer's side.
 *
 * The follower count is public and the relationship is private, so they are
 * two endpoints rather than one: a storefront renders for signed-out visitors,
 * and making them authenticate to read a public number would be absurd.
 */
@Controller("stores")
export class FollowsController {
  constructor(private readonly follows: FollowsService) {}

  /** Public. Anyone looking at a storefront can see how many people follow it. */
  @Get(":username/followers")
  followerCount(@Param("username") username: string) {
    return this.follows.getPublicCount(username);
  }

  /** Whether *this* customer follows the store. Requires a session. */
  @Get(":username/follow")
  @UseGuards(AccessTokenGuard)
  state(
    @CurrentUser() user: AuthenticatedUser,
    @Param("username") username: string,
  ) {
    return this.follows.getState(username, user.userId);
  }

  @Post(":username/follow")
  @HttpCode(200)
  @UseGuards(AccessTokenGuard)
  follow(
    @CurrentUser() user: AuthenticatedUser,
    @Param("username") username: string,
  ) {
    return this.follows.follow(username, user.userId);
  }

  @Delete(":username/follow")
  @HttpCode(200)
  @UseGuards(AccessTokenGuard)
  unfollow(
    @CurrentUser() user: AuthenticatedUser,
    @Param("username") username: string,
  ) {
    return this.follows.unfollow(username, user.userId);
  }
}

/** The customer's own list of stores they follow. */
@Controller("account")
export class FollowingController {
  constructor(private readonly follows: FollowsService) {}

  @Get("following")
  @UseGuards(AccessTokenGuard)
  listFollowing(@CurrentUser() user: AuthenticatedUser) {
    return this.follows.listFollowing(user.userId);
  }
}

/**
 * What the seller sees about their own audience.
 *
 * A count, and nothing else. There is deliberately no follower list and no
 * growth series: the portal is a working tool, and a seller cannot act on
 * either. Reachable under a content grant, because it belongs with the profile
 * an assisting admin is helping to set up.
 */
@Controller("seller")
export class StoreAudienceController {
  constructor(
    private readonly follows: FollowsService,
    private readonly access: StoreAccessService,
  ) {}

  @Get("audience")
  @UseGuards(AccessTokenGuard)
  async audience(@CurrentUser() user: AuthenticatedUser) {
    const access = await this.access.resolve(
      user,
      DelegatedPermission.STORE_CONTENT_MANAGE,
    );
    return this.follows.getAudience(access.storeId);
  }
}
