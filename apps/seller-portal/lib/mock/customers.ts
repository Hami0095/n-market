import type { SellerCustomer, SellerCustomerDetail } from "@marketplace/types";
import { pkr } from "@marketplace/ui";
import { mockSellerOrders } from "./orders";

/**
 * The seller's customers, derived from their own orders.
 *
 * In production the server derives and scopes this list; here it is built from
 * the sample orders so the figures stay consistent with what the orders screen
 * shows.
 */
type Seed = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  city: string;
  province: string;
  addressLine1: string;
  addressLine2: string | null;
};

const seeds: Seed[] = [
  {
    id: "cus_hira",
    name: "Hira Baloch",
    phone: "03212298877",
    email: "hira.baloch@gmail.com",
    city: "Lahore",
    province: "Punjab",
    addressLine1: "Flat 3B, Askari Tower 2",
    addressLine2: "Gulberg III",
  },
  {
    id: "cus_fatima",
    name: "Fatima Raza",
    phone: "03009988776",
    email: "f.raza@outlook.com",
    city: "Islamabad",
    province: "Islamabad Capital Territory",
    addressLine1: "House 17, Street 22, F-8/2",
    addressLine2: null,
  },
  {
    id: "cus_bilal",
    name: "Bilal Ahmed",
    phone: "03451122334",
    email: null,
    city: "Rawalpindi",
    province: "Punjab",
    addressLine1: "Shop 4, Saddar Bazaar",
    addressLine2: null,
  },
  {
    id: "cus_zainab",
    name: "Zainab Qureshi",
    phone: "03337766554",
    email: "zainabq@gmail.com",
    city: "Karachi",
    province: "Sindh",
    addressLine1: "House 9, Lane 5, Phase 6",
    addressLine2: "DHA",
  },
  {
    id: "cus_ayesha",
    name: "Ayesha Siddiqui",
    phone: "03331234567",
    email: "ayesha.siddiqui@gmail.com",
    city: "Karachi",
    province: "Sindh",
    addressLine1: "House 42, Street 7, Phase 5",
    addressLine2: "DHA",
  },
];

function ordersFor(name: string) {
  // Sample orders carry the customer's name on the detail record; the summary
  // list is matched by reference through the detail set.
  return mockSellerOrders.filter((order) =>
    SEED_REFERENCES[name]?.includes(order.reference),
  );
}

const SEED_REFERENCES: Record<string, string[]> = {
  "Hira Baloch": ["SC-10501", "SC-10311"],
  "Fatima Raza": ["SC-10498"],
  "Bilal Ahmed": ["SC-10480", "SC-10288"],
  "Zainab Qureshi": ["SC-10462"],
  "Ayesha Siddiqui": ["SC-10428", "SC-10394"],
};

export const mockSellerCustomerDetails: SellerCustomerDetail[] = seeds.map(
  (seed) => {
    const orders = ordersFor(seed.name);
    const spent = orders.reduce(
      (total, order) => total + Number(order.totals.total.amount),
      0,
    );
    const dates = orders
      .map((order) => new Date(order.placedAt).getTime())
      .sort((a, b) => a - b);

    return {
      id: seed.id,
      name: seed.name,
      phone: seed.phone,
      email: seed.email,
      city: seed.city,
      totalOrders: orders.length,
      totalSpent: pkr(spent),
      firstOrderAt: new Date(dates[0] ?? Date.now()).toISOString(),
      lastOrderAt: new Date(
        dates[dates.length - 1] ?? Date.now(),
      ).toISOString(),
      orders,
      addresses: [
        {
          line1: seed.addressLine1,
          line2: seed.addressLine2,
          city: seed.city,
          province: seed.province,
        },
      ],
    } satisfies SellerCustomerDetail;
  },
);

/** Narrows each detailed customer to the list shape. */
export const mockSellerCustomers: SellerCustomer[] =
  mockSellerCustomerDetails.map((customer): SellerCustomer => ({
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    email: customer.email,
    city: customer.city,
    totalOrders: customer.totalOrders,
    totalSpent: customer.totalSpent,
    firstOrderAt: customer.firstOrderAt,
    lastOrderAt: customer.lastOrderAt,
  }));
