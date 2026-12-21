import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { FollowsService } from "./follows.service";

@Controller()
export class FollowsController {
  constructor(private readonly follows: FollowsService) {}

  /** Follow a store. Idempotent — following twice is a no-op. */
  @Post("stores/:slug/follow")
  @UseGuards(AccessTokenGuard)
  follow(
    @CurrentUser() user: AuthenticatedUser,
    @Param("slug") slug: string,
  ) {
    return this.follows.follow(user.userId, slug);
  }

  /** Unfollow a store. */
  @Delete("stores/:slug/follow")
  @HttpCode(200)
  @UseGuards(AccessTokenGuard)
  unfollow(
    @CurrentUser() user: AuthenticatedUser,
    @Param("slug") slug: string,
  ) {
    return this.follows.unfollow(user.userId, slug);
  }

  /** Follow status + follower count for one store. Requires auth. */
  @Get("stores/:slug/follow")
  @UseGuards(AccessTokenGuard)
  status(
    @CurrentUser() user: AuthenticatedUser,
    @Param("slug") slug: string,
  ) {
    return this.follows.getStatus(user.userId, slug);
  }

  /** All stores the signed-in user follows. */
  @Get("me/following")
  @UseGuards(AccessTokenGuard)
  following(@CurrentUser() user: AuthenticatedUser) {
    return this.follows.listFollowing(user.userId);
  }
}
