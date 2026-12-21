import type { Prisma } from "@prisma/client";

export const userSummaryInclude = {
  contacts: { orderBy: { type: "asc" } },
  addresses: { orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] },
  sellerProfile: { select: { id: true, displayName: true } },
} satisfies Prisma.UserInclude;

export type UserWithIdentity = Prisma.UserGetPayload<{
  include: typeof userSummaryInclude;
}>;

export function toUserSummary(user: UserWithIdentity) {
  return {
    id: user.id,
    roles: user.role,
    status: user.status,
    firstName: user.firstName,
    lastName: user.lastName,
    profileImageUrl: user.profileImageUrl,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    contacts: user.contacts.map((contact) => ({
      id: contact.id,
      type: contact.type,
      value: contact.value,
      isPrimary: contact.isPrimary,
      verifiedAt: contact.verifiedAt?.toISOString() ?? null,
    })),
    addresses: user.addresses.map((address) => ({
      id: address.id,
      fullName: address.fullName,
      phone: address.phone,
      label: address.label,
      line1: address.line1,
      line2: address.line2,
      city: address.city,
      province: address.province,
      postalCode: address.postalCode,
      country: address.country,
      deliveryInstructions: address.deliveryInstructions,
      isDefault: address.isDefault,
    })),
    sellerProfile: user.sellerProfile,
  };
}
