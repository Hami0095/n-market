/**
 * Display formatting.
 *
 * The implementations live in `@marketplace/ui` so the marketplace, seller
 * portal and admin interface format money, phone numbers and dates
 * identically. Re-exported here so existing imports keep working.
 */
export {
  formatMoney,
  formatMoneyCompact,
  pkr,
  discountPercent,
  formatPhone,
  formatDate,
  formatDateTime,
  formatRelative,
  pluralize,
} from "@marketplace/ui";
