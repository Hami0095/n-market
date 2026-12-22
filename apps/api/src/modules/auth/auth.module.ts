import { Module } from "@nestjs/common";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import { AuthTokenService } from "../../common/auth/auth-token.service";
import { RolesGuard } from "../../common/auth/roles.guard";
import { PrismaModule } from "../../infrastructure/prisma/prisma.module";
import { SupabaseService } from "../../infrastructure/supabase/supabase.service";
import { IDENTITY_DELIVERY_PROVIDER } from "../../infrastructure/providers/identity-delivery.interface";
import { MockIdentityDeliveryProvider } from "../../infrastructure/providers/mock-identity-delivery.provider";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";

@Module({
  imports: [PrismaModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    AuthTokenService,
    AccessTokenGuard,
    RolesGuard,
    SupabaseService,
    {
      provide: IDENTITY_DELIVERY_PROVIDER,
      useClass: MockIdentityDeliveryProvider,
    },
  ],
  exports: [AuthService, AuthTokenService, AccessTokenGuard, RolesGuard],
})
export class AuthModule {}
