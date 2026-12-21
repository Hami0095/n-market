# Seller portal experience: Zalando creator-page reference

## Purpose

Use the Zalando creator profile at
<https://www.zalando.se/creator/d807b102-6413-4959-9534-a4ce7b6aa9f8/> as
inspiration for a more identity-led, visual seller experience. The reference was
reviewed for patterns, not copied.

The content half of this handoff is now **implemented**: see "What exists now"
below. The profile-identity and follow patterns are not.

## Observed reference patterns

- A strong profile identity: handle, profile imagery, short bio and visible
  activity count.
- A prominent follow action that makes the relationship with the creator
  explicit.
- A “latest from” feed built around large visual posts rather than dashboard
  charts.
- Repeated “shop the look” actions that connect editorial imagery directly to
  products.
- A distinct collection/wardrobe area with a clear path to browse the full
  collection.
- A mobile-friendly, image-led layout with minimal controls around the content.

## Current seller-portal context

The portal is a merchant workspace, not a public creator profile. Its home
already prioritizes operational work such as orders, product drafts, catalogue
shortcuts and recent activity. Preserve that purpose and the existing seller
language. Zalando's “creator” is their product terminology; do not rename our
seller role, routes, permissions or API contracts as part of a visual refresh.

The storefront and seller workspace also have different audiences: the
storefront is public and brand-led; the portal is private and task-led.
The API endpoint inventory currently lists public store-product retrieval as
not yet built, so do not populate a seller content feed from invented or sample
products.

## Direction for the next implementation

1. Make the current store identity easier to recognize at a glance: logo or
   initials, store name, public handle, publication status, and a clear
   storefront preview action.
2. Keep urgent operations visible near the top: new orders and unfinished
   product drafts should remain actionable, not become decorative metrics.
3. Give product and social-content work a more visual, editorial presentation.
   Consider product cards, curated collections and content-to-product links
   where the existing API supports them.
4. Make the primary paths obvious on mobile: add/manage products, edit the
   storefront, review orders, and preview the public store.
5. Reuse the shared design system, seller navigation, motion tokens and
   responsive/accessibility conventions. Keep the existing seller terminology.

## Guardrails

- Do not copy Zalando's brand, copy, imagery or page implementation.
- Do not invent follower counts, post counts, engagement metrics, or sales
  analytics. Show only data available from implemented endpoints.
- Do not make Instagram integration appear connected when it is not. Any
  content import or publishing workflow must reflect the actual server
  capability and state.
- Do not replace operational seller tasks with a creator-feed-only dashboard.
- Keep public storefront content separate from private management controls.

## Acceptance checks for implementation

- The seller can identify which store they are managing and open its public
  storefront.
- Operational attention items remain prominent and link to working seller
  tasks.
- Any editorial/content surface uses real seller-owned content and products,
  with honest empty and unavailable states.
- The result works at mobile and desktop widths and remains keyboard
  accessible.
- No new controls imply an unimplemented API capability.

## What exists now

The content-to-product half of this handoff is built.

**Portal — `/content`.** The seller's own Instagram posts, already in the
portal, in one grid. Each tile says the three things a seller curating a
profile acts on: whether it is on the profile, whether anything is tagged, and
how many pictures it holds. Selecting posts gives bulk show, hide, and "make
products". Opening one gives a headline, a caption, and the product picker.

**Storefront — the content feed.** Visible posts render on the seller's own
storefront under their own theme, as a grid of tiles. Opening a tile shows the
pictures, the caption and the tagged products, each a link to the product page:
Zalando's "shop the look", built from the seller's real catalogue.

**The flow this exists for.** Someone already selling on Instagram does not
re-upload their work. They connect the account, their posts come across, and
they choose what goes on the profile and what each post sells.

### How the guardrails above are met

- No follower counts, post counts or engagement metrics are shown anywhere.
  Nothing Instagram reports about an audience is even requested: the only scope
  asked for is `instagram_business_basic`.
- The connection badge reports whatever the server says, including "not
  configured on this server". There is no mock that claims a connection.
- A sync never publishes. Everything arrives as `PENDING`, and the seller
  decides what a customer sees.
- Visible posts with nothing tagged are counted and surfaced, because a
  shoppable-looking tile a customer cannot tap is the failure mode this screen
  exists to prevent.
- The portal's operational sections are unchanged. Content is a sixth
  navigation entry, not a replacement for the overview.

### Still not built

- A public creator profile distinct from the storefront, and a follow action.
  There is no follow relationship in the schema, so there is nothing honest to
  render.
- Video posts. The schema holds a `VIDEO` kind, but only image media is
  mirrored today; a video post syncs on its thumbnail or is skipped with a
  reason.
- Publishing _to_ Instagram. That needs content-publishing permissions and a
  Meta app review, and nothing in the portal implies it is available.
