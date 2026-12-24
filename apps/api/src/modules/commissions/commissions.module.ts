import { Module } from "@nestjs/common";
import { LedgerModule } from "../ledger/ledger.module";
import { CommissionsService } from "./commissions.service";

/**
 * What the platform charges sellers.
 *
 * No controller. A commission is earned by a delivery, not by a request, and
 * nothing a client sends should be able to bill a seller or to decide what
 * they owe.
 */
@Module({
  imports: [LedgerModule],
  providers: [CommissionsService],
  exports: [CommissionsService],
})
export class CommissionsModule {}
