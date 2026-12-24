import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { StorefrontModule } from "../storefront/storefront.module";
import { imageStorageProvider } from "../../infrastructure/providers/image-storage.provider";
import { SellersController } from "./sellers.controller";
import { SellersService } from "./sellers.service";

@Module({
  imports: [AuthModule, StorefrontModule],
  controllers: [SellersController],
  providers: [SellersService, imageStorageProvider],
})
export class SellersModule {}
