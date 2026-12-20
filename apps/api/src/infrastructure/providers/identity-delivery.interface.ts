import type { ContactType } from "@prisma/client";

export type IdentityDeliveryInput = {
  type: ContactType;
  value: string;
  code: string;
  purpose: "EMAIL_VERIFICATION" | "PHONE_VERIFICATION" | "PASSWORD_RESET";
};

export type IdentityDeliveryReceipt = {
  status: "mock" | "not_configured";
  previewCode?: string;
};

export interface IdentityDeliveryProvider {
  deliver(input: IdentityDeliveryInput): Promise<IdentityDeliveryReceipt>;
}

export const IDENTITY_DELIVERY_PROVIDER = Symbol("IDENTITY_DELIVERY_PROVIDER");
