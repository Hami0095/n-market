import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DelegationModule } from "../delegation/delegation.module";
import {
  FollowsController,
  StoreAudienceController,
} from "./follows.controller";
import { FollowsService } from "./follows.service";

@Module({
  // Delegation is here for the seller's own audience count: an assisting admin
  // working under a content grant can read it, so access is resolved through
  // the same service that governs every other on-behalf-of read.
  imports: [AuthModule, DelegationModule],
  controllers: [FollowsController, StoreAudienceController],
  providers: [FollowsService],
  exports: [FollowsService],
})
export class FollowsModule {}
