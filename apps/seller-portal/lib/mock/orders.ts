import type {
  OrderDetail,
  OrderStatus,
  OrderSummary,
} from "@marketplace/types";
import { pkr } from "@marketplace/ui";
import { mockSellerProducts } from "./products";

const SEQUENCE: OrderStatus[] = [
  "NEW",
  "ACCEPTED",
  "PROCESSING",
  "DISPATCHED",
  "DELIVERED",
  "COMPLETED",
];

const NOTES: Partial<Record<OrderStatus, string>> = {
  NEW: "Order received.",
  ACCEPTED: "You accepted the order and reserved stock.",
  PROCESSING: "Items packed.",
  DISPATCHED: "Handed to the courier.",
  DELIVERED: "Courier confirmed delivery.",
  COMPLETED: "Return window closed.",
};

function buildTimeline(status: OrderStatus, placedAt: string) {
  if (status === "CANCELLED") {
    return [
      {
        status: "NEW" as OrderStatus,
        occurredAt: placedAt,
        note: NOTES.NEW ?? null,
      },
      {
        status: "CANCELLED" as OrderStatus,
        occurredAt: new Date(
          new Date(placedAt).getTime() + 5 * 3600_000,
        ).toISOString(),
        note: "Cancelled before dispatch.",
      },
    ];
  }
  const reached = SEQUENCE.indexOf(status);
  return SEQUENCE.map((stage, index) => ({
    status: stage,
    occurredAt:
      index <= reached
        ? new Date(
            new Date(placedAt).getTime() + index * 22 * 3600_000,
          ).toISOString()
        : null,
    note: index <= reached ? (NOTES[stage] ?? null) : null,
  }));
}

type Seed = {
  reference: string;
  lines: Array<{ slug: string; quantity: number; variantName?: string }>;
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
    instructions: string | null;
  };
};

const seeds: Seed[] = [
  {
    reference: "SC-10501",
    lines: [
      { slug: "block-print-lawn-kurta-sage", quantity: 1, variantName: "M" },
    ],
    status: "NEW",
    paymentStatus: "PENDING",
    paymentMethod: "COD",
    placedAt: "2026-12-19T05:40:00.000Z",
    customer: {
      name: "Hira Baloch",
      phone: "03212298877",
      email: "hira.baloch@gmail.com",
    },
    delivery: {
      addressLine1: "Flat 3B, Askari Tower 2",
      addressLine2: "Gulberg III",
      city: "Lahore",
      province: "Punjab",
      postalCode: "54660",
      courier: null,
      trackingNumber: null,
      instructions: "Please call on arrival, the lift is often out.",
    },
  },
  {
    reference: "SC-10498",
    lines: [
      { slug: "indigo-cotton-shirt-dress", quantity: 1, variantName: "S" },
      { slug: "gul-e-lala-dupatta", quantity: 2 },
    ],
    status: "NEW",
    paymentStatus: "PAID",
    paymentMethod: "ONLINE",
    placedAt: "2026-12-19T03:10:00.000Z",
    customer: {
      name: "Fatima Raza",
      phone: "03009988776",
      email: "f.raza@outlook.com",
    },
    delivery: {
      addressLine1: "House 17, Street 22, F-8/2",
      addressLine2: null,
      city: "Islamabad",
      province: "Islamabad Capital Territory",
      postalCode: "44000",
      courier: null,
      trackingNumber: null,
      instructions: null,
    },
  },
  {
    reference: "SC-10480",
    lines: [{ slug: "winter-khaddar-shirt", quantity: 1, variantName: "L" }],
    status: "ACCEPTED",
    paymentStatus: "PAID",
    paymentMethod: "ONLINE",
    placedAt: "2026-12-17T09:25:00.000Z",
    customer: { name: "Bilal Ahmed", phone: "03451122334", email: null },
    delivery: {
      addressLine1: "Shop 4, Saddar Bazaar",
      addressLine2: null,
      city: "Rawalpindi",
      province: "Punjab",
      postalCode: "46000",
      courier: null,
      trackingNumber: null,
      instructions: "Deliver before 6pm, shop closes after.",
    },
  },
  {
    reference: "SC-10462",
    lines: [
      { slug: "block-print-lawn-kurta-sage", quantity: 2, variantName: "L" },
    ],
    status: "PROCESSING",
    paymentStatus: "PENDING",
    paymentMethod: "COD",
    placedAt: "2026-12-15T11:00:00.000Z",
    customer: {
      name: "Zainab Qureshi",
      phone: "03337766554",
      email: "zainabq@gmail.com",
    },
    delivery: {
      addressLine1: "House 9, Lane 5, Phase 6",
      addressLine2: "DHA",
      city: "Karachi",
      province: "Sindh",
      postalCode: "75500",
      courier: null,
      trackingNumber: null,
      instructions: null,
    },
  },
  {
    reference: "SC-10428",
    lines: [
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
      instructions: null,
    },
  },
  {
    reference: "SC-10394",
    lines: [
      { slug: "indigo-cotton-shirt-dress", quantity: 1, variantName: "M" },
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
      instructions: null,
    },
  },
  {
    reference: "SC-10311",
    lines: [{ slug: "gul-e-lala-dupatta", quantity: 1 }],
    status: "COMPLETED",
    paymentStatus: "PAID",
    paymentMethod: "COD",
    placedAt: "2026-11-05T08:30:00.000Z",
    customer: {
      name: "Hira Baloch",
      phone: "03212298877",
      email: "hira.baloch@gmail.com",
    },
    delivery: {
      addressLine1: "Flat 3B, Askari Tower 2",
      addressLine2: "Gulberg III",
      city: "Lahore",
      province: "Punjab",
      postalCode: "54660",
      courier: "M&P",
      trackingNumber: "MP66203391",
      instructions: null,
    },
  },
  {
    reference: "SC-10288",
    lines: [{ slug: "winter-khaddar-shirt", quantity: 1, variantName: "S" }],
    status: "CANCELLED",
    paymentStatus: "REFUNDED",
    paymentMethod: "ONLINE",
    placedAt: "2026-10-28T14:00:00.000Z",
    customer: { name: "Bilal Ahmed", phone: "03451122334", email: null },
    delivery: {
      addressLine1: "Shop 4, Saddar Bazaar",
      addressLine2: null,
      city: "Rawalpindi",
      province: "Punjab",
      postalCode: "46000",
      courier: null,
      trackingNumber: null,
      instructions: null,
    },
  },
];

function build(seed: Seed): OrderDetail {
  const items = seed.lines.map((line, index) => {
    const product = mockSellerProducts.find(
      (entry) => entry.slug === line.slug,
    );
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
    store: mockSellerProducts[0]!.store,
    thumbnailUrl: items[0]?.imageUrl ?? null,
    items,
    timeline: buildTimeline(seed.status, seed.placedAt),
    customer: seed.customer,
    delivery: seed.delivery,
    cancellation:
      seed.status === "CANCELLED"
        ? {
            reason: "Customer cancelled — found the same shirt locally.",
            cancelledAt: new Date(
              new Date(seed.placedAt).getTime() + 5 * 3600_000,
            ).toISOString(),
            refundStatus: "REFUNDED" as const,
          }
        : null,
  };
}

export const mockSellerOrderDetails: OrderDetail[] = seeds.map(build);

export const mockSellerOrders: OrderSummary[] = mockSellerOrderDetails.map(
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
