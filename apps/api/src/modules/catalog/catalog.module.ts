import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DelegationModule } from "../delegation/delegation.module";
import { CatalogController } from "./catalog.controller";
import { CatalogService } from "./catalog.service";
import { PublicCatalogController } from "./public-catalog.controller";
import { PublicCatalogService } from "./public-catalog.service";

@Module({
  imports: [AuthModule, DelegationModule],
  controllers: [CatalogController, PublicCatalogController],
  providers: [CatalogService, PublicCatalogService],
  exports: [CatalogService, PublicCatalogService],
})
export class CatalogModule {}
