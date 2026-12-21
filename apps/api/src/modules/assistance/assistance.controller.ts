import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AssistanceRequestStatus, Role } from "@prisma/client";
import { z } from "zod";
import { assistanceRequestSchema } from "@marketplace/validation/storefront";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { Roles } from "../../common/auth/roles.decorator";
import { RolesGuard } from "../../common/auth/roles.guard";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { AssistanceService } from "./assistance.service";

const statusSchema = z
  .object({
    status: z.enum([
      "REQUESTED",
      "ACKNOWLEDGED",
      "AWAITING_ACCESS",
      "IN_PROGRESS",
      "AWAITING_SELLER_REVIEW",
      "COMPLETED",
      "CANCELLED",
    ]),
  })
  .strict();

@Controller("assistance")
export class AssistanceController {
  constructor(private readonly assistance: AssistanceService) {}

  /* ---- seller ---- */

  @Post()
  @UseGuards(AccessTokenGuard)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(assistanceRequestSchema))
    input: { note?: string },
  ) {
    return this.assistance.requestHelp(user.userId, input.note);
  }

  @Get("mine")
  @UseGuards(AccessTokenGuard)
  mine(@CurrentUser() user: AuthenticatedUser) {
    return this.assistance.mine(user.userId);
  }

  @Post("mine/:id/cancel")
  @UseGuards(AccessTokenGuard)
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.assistance.cancel(user.userId, id);
  }

  @Post("mine/:id/approve")
  @UseGuards(AccessTokenGuard)
  approve(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.assistance.approveSetup(user.userId, id);
  }

  /* ---- admin ---- */

  @Get()
  @UseGuards(AccessTokenGuard, RolesGuard)
  @Roles(Role.ADMIN)
  list(@Query("status") status?: string) {
    const parsed = status
      ? statusSchema.safeParse({ status })
      : { success: false as const };
    return this.assistance.list(
      parsed.success
        ? (parsed.data.status as AssistanceRequestStatus)
        : undefined,
    );
  }

  @Patch(":id/status")
  @UseGuards(AccessTokenGuard, RolesGuard)
  @Roles(Role.ADMIN)
  setStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(statusSchema))
    input: { status: AssistanceRequestStatus },
  ) {
    return this.assistance.setStatus(user.userId, id, input.status);
  }
}
