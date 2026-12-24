import { Module } from "@nestjs/common";
import { CommissionsModule } from "../commissions/commissions.module";
import { FulfilmentService } from "./fulfilment.service";

/**
 * Moving a seller's part of an order through its lifecycle.
 *
 * No controller yet. The seller orders API does not exist — the seller portal
 * still reads mock data for its orders screen — so this exposes the transition
 * as an application service and nothing more. Giving it a route now would mean
 * guessing the read model that route has to return.
 */
@Module({
  imports: [CommissionsModule],
  providers: [FulfilmentService],
  exports: [FulfilmentService],
})
export class FulfilmentModule {}
