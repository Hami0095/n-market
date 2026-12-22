import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { OrdersService } from "./orders.service";

@Controller("orders")
@UseGuards(AccessTokenGuard)
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  placeOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      lines: Array<{
        productId: string;
        variantId: string | null;
        quantity: number;
      }>;
      checkout: {
        fullName: string;
        phone: string;
        email: string | null;
        addressLine1: string;
        addressLine2: string | null;
        city: string;
        province: string;
        postalCode: string | null;
        deliveryInstructions: string | null;
        paymentMethod: string;
      };
    },
  ) {
    return this.orders.placeOrder(user.userId, body);
  }

  @Get()
  listOrders(
    @CurrentUser() user: AuthenticatedUser,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    return this.orders.listOrders(user.userId, {
      page: page !== undefined ? Number(page) : undefined,
      pageSize: pageSize !== undefined ? Number(pageSize) : undefined,
    });
  }

  @Get(":reference")
  getOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param("reference") reference: string,
  ) {
    return this.orders.getOrder(user.userId, reference);
  }

  @Post(":reference/cancel")
  @HttpCode(200)
  cancelOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param("reference") reference: string,
    @Body() body: { reason: string },
  ) {
    return this.orders.cancelOrder(user.userId, reference, body.reason ?? "");
  }
}
