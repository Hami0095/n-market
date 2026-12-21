import type { IdentityDeliveryProvider } from "./identity-delivery.interface";

export class MockIdentityDeliveryProvider implements IdentityDeliveryProvider {
  async deliver({ code }: Parameters<IdentityDeliveryProvider["deliver"]>[0]) {
    if (
      process.env.NODE_ENV === "development" ||
      process.env.NODE_ENV === "test"
    ) {
      return { status: "mock" as const, previewCode: code };
    }
    return { status: "not_configured" as const };
  }
}
