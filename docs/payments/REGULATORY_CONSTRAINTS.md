# Regulatory constraints

What this platform is allowed to do with money, and what it deliberately does
not do because it is not allowed to.

Related: [SECURITY.md](SECURITY.md),
[PROVIDER_INTEGRATION.md](PROVIDER_INTEGRATION.md),
[LEDGER_DESIGN.md](LEDGER_DESIGN.md).

## The position

|                            |                                    |
| -------------------------- | ---------------------------------- |
| Marketplace                | Pakistan                           |
| Platform operating country | Pakistan                           |
| Currency                   | PKR                                |
| Buyer payment              | Cash on delivery                   |
| Platform fee               | PKR 1 per item, earned on delivery |
| Settlement                 | Weekly, seller pays the platform   |
| Seller merchant account    | Not required                       |

## The platform does not hold the buyer's money

Under cash on delivery the courier hands the buyer's cash to the seller. The
platform never touches it.

This is the single most important fact in the design, and it is why
`PLATFORM_CASH` is never credited on a sale. The platform's commission and its
delivery fee are a **debt the seller owes**, recorded as `SELLER_RECEIVABLE`,
not cash the platform is holding. Recording COD money as platform cash would
overstate the platform's assets by the entire gross merchandise value of the
marketplace, and would imply it is holding customer funds — which, if it were
true, would be a regulated activity it is not licensed for.

## Receivables and payables are never automatically offset

`SELLER_RECEIVABLE` (what a seller owes) and `SELLER_PAYABLE` (what the platform
owes a seller) are separate accounts and are kept gross.

Netting one against the other is a **contractual right of set-off**. It is not
an arithmetic convenience, and whether it is available depends on the agreement
with that seller and on local insolvency law — a platform that has netted
without the right is an unsecured creditor that has helped itself.

`SellerBillingProfile.netSettlementEnabled` exists, defaults to `false`, and
**nothing reads it**. When netting is eventually permitted for a seller, the
gross balances stay independent regardless; the net figure is presentational.

## No payment provider is approved for this corridor

Stripe does not support connected accounts in Pakistan. No other provider has
been approved for either direction here.

The consequences, all of which are deliberate:

- **No online collection from buyers.** COD only.
- **No collection from sellers.** Every settlement method is manual — cash, a
  bank transfer, a mobile wallet. There is no card, no mandate and no stored
  instrument, which is also why `saved_payment_methods` has no rows.
- **No payouts.** `SellerPayoutsService.create` refuses outright when the
  market router finds no approved provider for the destination, rather than
  creating a row nobody can ever pay.

### What was explicitly not done

Stripe's country restrictions were **not worked around**. A platform entity in
a supported country, used to onboard sellers who are not in it, is
misrepresentation to the provider and would be a breach of their terms;
separately, routing Pakistani sellers' money through a foreign entity engages
exchange-control rules this project has not assessed. The earlier Stripe
Connect integration was removed rather than bent.

## Cross-border

The platform entity and its sellers are both in Pakistan, so nothing here is
cross-border today. `PayoutProvider.capabilities` distinguishes `LOCAL_BANK`
from `WIRE` because the day that changes, a wire is slower, dearer, and in
several markets the only option — and a seller should be told which they are
getting rather than discovering it from the arrival date.

Pakistan is reachable by wire only in the providers surveyed, and that
destination carries `requiresAccessRequest: true`, which
`ProviderMarketRouter.payoutRouteFor` treats as not usable in production.

## Tax

`SellerBillingProfile.taxId` holds a national registration where a seller has
one. Nothing computes tax: no withholding, no sales tax, no invoice tax lines.

This is a **gap, not a decision**. A PKR 1 per-item platform fee in Pakistan may
attract withholding obligations, and an invoice may be required to carry
specific particulars. Neither has been assessed by anybody qualified. The
invoice model has room for tax lines — `SellerInvoiceLine` is already a signed
amount with a description — so adding them is additive, but the rates and the
rules need advice this repository does not contain.

## Records

Financial history is never deleted. Immutability is enforced in the database
rather than by policy, which is what makes the records evidential rather than
merely usual. See the table in [SECURITY.md](SECURITY.md).

`BillingConsent` records which **version** of a document a seller agreed to,
because "the seller agreed to the fee schedule" proves nothing if nobody can
produce the schedule they agreed to.

## What needs advice before launch

1. Withholding tax on the platform fee, and whether the platform must deduct it.
2. Invoice particulars required for a PKR invoice to a domestic business.
3. Whether weekly carried-forward dues with a credit limit constitute extending
   credit in a way that is regulated.
4. Retention periods for financial records and for consent evidence.
5. Whether a right of set-off can be contracted for, before `netSettlement` is
   ever switched on.
