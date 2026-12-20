export type ApiHealth = { status: "ok"; service: "api"; timestamp: string };
export type Role = "customer" | "seller" | "admin";
export type Money = { amount: string; currency: "PKR" };
export type ContactType = "email" | "phone";
export type ProductSummary = {
  id: string;
  name: string;
  slug: string;
  storeName: string;
  price: Money;
};
