import { Body, Controller, Post } from "@nestjs/common";
import { CheckoutService } from "./checkout.service";

@Controller("checkout")
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  @Post("quote")
  quote(
    @Body()
    body: {
      lines: Array<{
        productId: string;
        variantId: string | null;
        quantity: number;
      }>;
      city: string;
      paymentMethod: string;
    },
  ) {
    return this.checkout.quote(body);
  }
}
