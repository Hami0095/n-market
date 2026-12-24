import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CommissionsModule } from "../commissions/commissions.module";
import { DelegationModule } from "../delegation/delegation.module";
import { FulfilmentService } from "./fulfilment.service";
import { SellerOrdersController } from "./seller-orders.controller";
import { SellerOrdersService } from "./seller-orders.service";

/**
 * Moving a seller's part of an order through its lifecycle.
 *
 * `FulfilmentService` owns the stage machine and is the only thing that writes
 * a stage change; `SellerOrdersService` is the seller's view of their orders
 * and delegates every write to it. The controller exposes the seller's own
 * orders and nothing else — a return is a support action, so it has no route.
 */
@Module({
  imports: [AuthModule, CommissionsModule, DelegationModule],
  controllers: [SellerOrdersController],
  providers: [FulfilmentService, SellerOrdersService],
  exports: [FulfilmentService, SellerOrdersService],
})
export class FulfilmentModule {}
