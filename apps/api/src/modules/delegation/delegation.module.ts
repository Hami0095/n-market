import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DelegationController } from "./delegation.controller";
import { DelegationService } from "./delegation.service";
import { StoreAccessService } from "./store-access.service";

@Module({
  imports: [AuthModule],
  controllers: [DelegationController],
  providers: [DelegationService, StoreAccessService],
  exports: [DelegationService, StoreAccessService],
})
export class DelegationModule {}
