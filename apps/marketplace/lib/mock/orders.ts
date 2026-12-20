import type {
  OrderDetail,
  OrderStatus,
  OrderSummary,
} from "@marketplace/types";
import { pkr } from "../format";
import { mockProducts } from "./products";

/** Stages in the order lifecycle, in the sequence the timeline displays them. */
const TIMELINE_SEQUENCE: OrderStatus[] = [
  "NEW",
  "ACCEPTED",
  "PROCESSING",
  "DISPATCHED",
  "DELIVERED",
  "COMPLETED",
];

const TIMELINE_NOTES: Partial<Record<OrderStatus, string>> = {
  NEW: "Order placed and sent to the seller.",
  ACCEPTED: "Seller confirmed the order and reserved your items.",
  PROCESSING: "Items are being packed.",
  DISPATCHED: "Handed to the courier.",
  DELIVERED: "Delivered to the address on the order.",
  COMPLETED: "Order closed. The return window has passed.",
};

/**
 * Builds a timeline where every stage up to and including `status` has a
 * timestamp and later stages are left null, so the UI can render the full
 * journey with the remaining steps shown as pending.
 */
function buildTimeline(status: OrderStatus, placedAt: string) {
  if (status === "CANCELLED") {
    return [
      {
        status: "NEW" as OrderStatus,
        occurredAt: placedAt,
        note: TIMELINE_NOTES.NEW ?? null,
      },
      {
        status: "CANCELLED" as OrderStatus,
        occurredAt: new Date(
          new Date(placedAt).getTime() + 4 * 3600_000,
        ).toISOString(),
        note: "Cancelled at the customer's request.",
      },
    ];
  }

  const reachedIndex = TIMELINE_SEQUENCE.indexOf(status);
  return TIMELINE_SEQUENCE.map((stage, index) => ({
    status: stage,
    occurredAt:
      index <= reachedIndex
        ? new Date(
            new Date(placedAt).getTime() + index * 26 * 3600_000,
          ).toISOString()
        : null,
    note: index <= reachedIndex ? (TIMELINE_NOTES[stage] ?? null) : null,
  }));
}

type SeedOrder = {
  reference: string;
  productSlugs: Array<{ slug: string; quantity: number; variantName?: string }>;
  status: OrderStatus;
  paymentStatus: OrderDetail["paymentStatus"];
  paymentMethod: OrderDetail["paymentMethod"];
  placedAt: string;
  customer: { name: string; phone: string; email: string | null };
  delivery: {
    addressLine1: string;
    addressLine2: string | null;
    city: string;
    province: string;
    postalCode: string | null;
    courier: string | null;
    trackingNumber: string | null;
  };
};

const seeds: SeedOrder[] = [
  {
    reference: "SC-10428",
    productSlugs: [
      { slug: "block-print-lawn-kurta-sage", quantity: 1, variantName: "M" },
      { slug: "gul-e-lala-dupatta", quantity: 1 },
    ],
    status: "DISPATCHED",
    paymentStatus: "PAID",
    paymentMethod: "ONLINE",
    placedAt: "2026-12-15T07:20:00.000Z",
    customer: {
      name: "Ayesha Siddiqui",
      phone: "03331234567",
      email: "ayesha.siddiqui@gmail.com",
    },
    delivery: {
      addressLine1: "House 42, Street 7, Phase 5",
      addressLine2: "DHA",
      city: "Karachi",
      province: "Sindh",
      postalCode: "75500",
      courier: "Leopards Courier",
      trackingNumber: "LC884210973",
    },
  },
  {
    reference: "SC-10394",
    productSlugs: [
      { slug: "speckled-stoneware-mug", quantity: 2, variantName: "Oatmeal" },
    ],
    status: "DELIVERED",
    paymentStatus: "PAID",
    paymentMethod: "COD",
    placedAt: "2026-12-02T11:05:00.000Z",
    customer: {
      name: "Ayesha Siddiqui",
      phone: "03331234567",
      email: "ayesha.siddiqui@gmail.com",
    },
    delivery: {
      addressLine1: "House 42, Street 7, Phase 5",
      addressLine2: "DHA",
      city: "Karachi",
      province: "Sindh",
      postalCode: "75500",
      courier: "TCS",
      trackingNumber: "TCS5520981",
    },
  },
  {
    reference: "SC-10312",
    productSlugs: [
      { slug: "felt-desk-mat-xl", quantity: 1, variantName: "Charcoal" },
    ],
    status: "COMPLETED",
    paymentStatus: "PAID",
    paymentMethod: "ONLINE",
    placedAt: "2026-11-08T09:40:00.000Z",
    customer: {
      name: "Ayesha Siddiqui",
      phone: "03331234567",
      email: "ayesha.siddiqui@gmail.com",
    },
    delivery: {
      addressLine1: "House 42, Street 7, Phase 5",
      addressLine2: "DHA",
      city: "Karachi",
      province: "Sindh",
      postalCode: "75500",
      courier: "M&P",
      trackingNumber: "MP77120034",
    },
  },
  {
    reference: "SC-10255",
    productSlugs: [{ slug: "curb-chain-necklace", quantity: 1 }],
    status: "CANCELLED",
    paymentStatus: "REFUNDED",
    paymentMethod: "ONLINE",
    placedAt: "2026-10-21T13:15:00.000Z",
    customer: {
      name: "Ayesha Siddiqui",
      phone: "03331234567",
      email: "ayesha.siddiqui@gmail.com",
    },
    delivery: {
      addressLine1: "House 42, Street 7, Phase 5",
      addressLine2: "DHA",
      city: "Karachi",
      province: "Sindh",
      postalCode: "75500",
      courier: null,
      trackingNumber: null,
    },
  },
];

function buildOrder(seed: SeedOrder): OrderDetail {
  const items = seed.productSlugs.map((line, index) => {
    const product = mockProducts.find((entry) => entry.slug === line.slug);
    if (!product) throw new Error(`Unknown sample product: ${line.slug}`);
    const unit = Number(product.price.amount);
    return {
      id: `oi_${seed.reference}_${index}`,
      productId: product.id,
      productSlug: product.slug,
      name: product.name,
      variantName: line.variantName ?? null,
      sku: null,
      unitPrice: product.price,
      quantity: line.quantity,
      lineTotal: pkr(unit * line.quantity),
      imageUrl: product.images[0]?.url ?? null,
    };
  });

  const subtotal = items.reduce(
    (total, item) => total + Number(item.lineTotal.amount),
    0,
  );
  const deliveryFee = subtotal >= 5000 ? 0 : 250;

  const store = mockProducts.find(
    (entry) => entry.slug === seed.productSlugs[0]?.slug,
  )!.store;

  return {
    id: `ord_${seed.reference}`,
    reference: seed.reference,
    status: seed.status,
    paymentStatus: seed.paymentStatus,
    paymentMethod: seed.paymentMethod,
    placedAt: seed.placedAt,
    totals: {
      subtotal: pkr(subtotal),
      deliveryFee: pkr(deliveryFee),
      platformFee: pkr(0),
      discount: pkr(0),
      total: pkr(subtotal + deliveryFee),
    },
    itemCount: items.reduce((total, item) => total + item.quantity, 0),
    store,
    thumbnailUrl: items[0]?.imageUrl ?? null,
    items,
    timeline: buildTimeline(seed.status, seed.placedAt),
    customer: seed.customer,
    delivery: { ...seed.delivery, instructions: null },
    cancellation:
      seed.status === "CANCELLED"
        ? {
            reason: "Customer changed their mind before dispatch.",
            cancelledAt: new Date(
              new Date(seed.placedAt).getTime() + 4 * 3600_000,
            ).toISOString(),
            refundStatus: "REFUNDED" as const,
          }
        : null,
  };
}

export const mockOrderDetails: OrderDetail[] = seeds.map(buildOrder);

/** Narrows each detailed order to the summary shape used in list views. */
export const mockCustomerOrders: OrderSummary[] = mockOrderDetails.map(
  (order): OrderSummary => ({
    id: order.id,
    reference: order.reference,
    status: order.status,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod,
    placedAt: order.placedAt,
    totals: order.totals,
    itemCount: order.itemCount,
    store: order.store,
    thumbnailUrl: order.thumbnailUrl,
  }),
);

export function findMockOrder(reference: string): OrderDetail | undefined {
  return mockOrderDetails.find((order) => order.reference === reference);
}

export { TIMELINE_SEQUENCE };
