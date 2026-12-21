import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DelegationModule } from "../delegation/delegation.module";
import { OptionalAccessTokenGuard } from "../../common/auth/optional-access-token.guard";
import {
  ContentController,
  ContentFeedController,
  PublicContentController,
} from "./content.controller";
import { ContentService } from "./content.service";

@Module({
  imports: [AuthModule, DelegationModule],
  controllers: [
    ContentController,
    PublicContentController,
    ContentFeedController,
  ],
  providers: [ContentService, OptionalAccessTokenGuard],
  exports: [ContentService],
})
export class ContentModule {}
