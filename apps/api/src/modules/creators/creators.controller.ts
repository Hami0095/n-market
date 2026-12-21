import { Controller, Get, Param, Query } from "@nestjs/common";
import { CreatorsService } from "./creators.service";

/**
 * Public creator profiles.
 *
 * Read-only and unauthenticated. Whether the viewer follows a creator is not
 * served here — that is a different endpoint, so a signed-out visitor is never
 * asked to authenticate to read a public page.
 */
@Controller("creators")
export class CreatorsController {
  constructor(private readonly creators: CreatorsService) {}

  /** Creators who have content on their profile, most recently joined first. */
  @Get()
  list(@Query("limit") limit?: string, @Query("exclude") exclude?: string) {
    const requested = Number.parseInt(limit ?? "", 10);
    return this.creators.listCreators(
      Number.isFinite(requested) ? requested : 8,
      exclude,
    );
  }

  @Get(":username")
  profile(@Param("username") username: string) {
    return this.creators.getProfile(username);
  }
}
