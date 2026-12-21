import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { StorefrontModule } from "../storefront/storefront.module";
import { IMAGE_STORAGE_PROVIDER } from "../../infrastructure/providers/image-storage.interface";
import { LocalImageStorageProvider } from "../../infrastructure/providers/local-image-storage";
import { SellersController } from "./sellers.controller";
import { SellersService } from "./sellers.service";

@Module({
  imports: [AuthModule, StorefrontModule],
  controllers: [SellersController],
  providers: [
    SellersService,
    {
      provide: IMAGE_STORAGE_PROVIDER,
      useClass: LocalImageStorageProvider,
    },
  ],
})
export class SellersModule {}
