import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DelegationModule } from "../delegation/delegation.module";
import {
  ContentController,
  PublicContentController,
} from "./content.controller";
import { ContentService } from "./content.service";

@Module({
  imports: [AuthModule, DelegationModule],
  controllers: [ContentController, PublicContentController],
  providers: [ContentService],
  exports: [ContentService],
})
export class ContentModule {}
