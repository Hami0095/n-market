import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CheckoutModule } from "../checkout/checkout.module";
import { OrdersController } from "./orders.controller";
import { OrdersService } from "./orders.service";

@Module({
  imports: [AuthModule, CheckoutModule],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
