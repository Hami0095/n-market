import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CONNECT_ACCOUNT_PROVIDER } from "../../infrastructure/providers/connect-account.interface";
import { StripeConnectAccountProvider } from "../../infrastructure/providers/stripe-connect-account.provider";
import { ConnectController } from "./connect.controller";
import { ConnectService } from "./connect.service";

@Module({
  imports: [AuthModule],
  controllers: [ConnectController],
  providers: [
    ConnectService,
    {
      provide: CONNECT_ACCOUNT_PROVIDER,
      useFactory: () => new StripeConnectAccountProvider(),
    },
  ],
  exports: [ConnectService],
})
export class ConnectModule {}
