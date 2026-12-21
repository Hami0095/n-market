import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DelegationModule } from "../delegation/delegation.module";
import {
  FollowingController,
  FollowsController,
  StoreAudienceController,
} from "./follows.controller";
import { FollowsService } from "./follows.service";

@Module({
  imports: [AuthModule, DelegationModule],
  controllers: [
    FollowsController,
    FollowingController,
    StoreAudienceController,
  ],
  providers: [FollowsService],
  exports: [FollowsService],
})
export class FollowsModule {}
