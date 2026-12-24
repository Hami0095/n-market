import { Module } from "@nestjs/common";
import { SecretCipherService } from "../../common/crypto/secret-cipher.service";
import { INSTAGRAM_PROVIDER } from "../../infrastructure/providers/instagram-provider.interface";
import { imageStorageProvider } from "../../infrastructure/providers/image-storage.provider";
import { MetaGraphInstagramProvider } from "../../infrastructure/providers/meta-graph-instagram.provider";
import { UnconfiguredInstagramProvider } from "../../infrastructure/providers/unconfigured-instagram.provider";
import { AuthModule } from "../auth/auth.module";
import { ContentModule } from "../content/content.module";
import { DelegationModule } from "../delegation/delegation.module";
import { InstagramController } from "./instagram.controller";
import { InstagramService } from "./instagram.service";

@Module({
  imports: [AuthModule, ContentModule, DelegationModule],
  controllers: [InstagramController],
  providers: [
    InstagramService,
    SecretCipherService,
    imageStorageProvider,
    {
      /**
       * Which Instagram implementation runs.
       *
       * With Meta credentials present, the real Graph provider. Without them,
       * one that fails every call and says why — never one that fabricates a
       * connection or returns sample posts, because a seller acting on a fake
       * "connected" badge would be publishing a storefront nothing updates.
       */
      provide: INSTAGRAM_PROVIDER,
      useFactory: () => {
        const real = new MetaGraphInstagramProvider();
        return real.configured ? real : new UnconfiguredInstagramProvider();
      },
    },
  ],
  exports: [InstagramService],
})
export class InstagramModule {}
