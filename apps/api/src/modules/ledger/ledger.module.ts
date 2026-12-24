import { Module } from "@nestjs/common";
import { LedgerService } from "./ledger.service";

/**
 * The ledger's public surface is `LedgerService` and nothing else.
 *
 * No controller: the ledger is not reachable from the network. A frontend
 * request must never be able to post a financial entry, and the shortest way
 * to guarantee that is to give it no route to post one through.
 */
@Module({
  providers: [LedgerService],
  exports: [LedgerService],
})
export class LedgerModule {}
