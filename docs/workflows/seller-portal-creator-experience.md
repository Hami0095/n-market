# Seller portal experience: Zalando creator-page reference

## Purpose

Use the Zalando creator profile at
<https://www.zalando.se/creator/d807b102-6413-4959-9534-a4ce7b6aa9f8/> as
inspiration for a more identity-led, visual seller experience. The reference was
reviewed for patterns, not copied.

The content and follow halves of this handoff are now **implemented**: see
"What exists now" below.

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

**The creator page — the content grid.** Visible posts render on the seller's
own page under their own theme, as a grid of tiles. Each tile links to the
post's own page, which shows the pictures, the caption and the tagged products,
each a link to the product page: Zalando's "shop the look", built from the
seller's real catalogue.

**The flow this exists for.** Someone already selling on Instagram does not
re-upload their work. They connect the account, their posts come across, and
they choose what goes on the profile and what each post sells.

**Follow.** A Follow button sits with the seller's identity, beside their handle
and counts, with the follower count next to it. It renders on both paths — the
plain layout and the themed one, and on every product card.

The button is the catalogue branch's, kept when two follow systems turned out to
have been built in parallel. One gap came with it: it reads its state from an
authenticated endpoint and renders nothing when that fails, so a **signed-out
visitor sees no Follow button at all**. The public count is still readable
without a session (`GET /stores/:slug/followers`, and the creator page's own
count), so this is the button's behaviour rather than a missing endpoint.

**Customer — `/me/following`.** The stores they follow, newest first, each
with how many of that seller's posts are on their page right now. The page
says plainly that this is account-level and separate from the stores saved on
the device.

**Portal — the audience count.** The seller's follower count sits with their
store identity on the overview, next to the publication badge and the storefront
link. A count, and nothing else.

**The creator page — `/creator/<handle>`.** The creator is the store. One
`Store` row backs both, so there is one public page, not two: the seller's
theme, their identity (avatar, name, handle, bio, verified mark, the three
counted figures — posts, followers, products — and Follow), their posts, their
catalogue, their shop information, and a row of other sellers. Every internal
link to a seller points here: product pages, the cart, order history, the
marketplace's store cards and every row on the customer's following list.

`/store/<handle>` is a permanent redirect to it, query string intact. It is kept
because handles are already in Instagram bios, not because there is a second
page behind it.

The merge did not displace the theme engine. A seller with a PUBLISHED
storefront configuration still renders through it; one who has never published
still gets a working page. On the themed path the identity strip carries only
what the themed header has no place for — the verified mark, the counts and
Follow — rather than repeating the logo and name above it.

Each post has its own page at `/creator/<handle>/posts/<id>`, and the grid links
rather than opening a lightbox: a post needs a URL a seller can send to a
customer and a page a search engine can read. A post the seller has since hidden
is a 404 there, not an empty shell.

### How the guardrails above are met

- No engagement metrics are shown anywhere, and nothing Instagram reports about
  an audience is even requested: the only scope asked for is
  `instagram_business_basic`. The follower count is not an Instagram figure —
  it is `count(*)` over this platform's own follow rows, computed on every read.
  A store with no followers reports zero rather than hiding the number.
- The connection badge reports whatever the server says, including "not
  configured on this server". There is no mock that claims a connection.
- A sync never publishes. Everything arrives as `PENDING`, and the seller
  decides what a customer sees.
- Visible posts with nothing tagged are counted and surfaced, because a
  shoppable-looking tile a customer cannot tap is the failure mode this screen
  exists to prevent.
- The portal's operational sections are unchanged. Content is a sixth
  navigation entry, not a replacement for the overview.

### Decided against

- **Video and reels.** There is no `VIDEO` content kind at all — it was removed
  rather than left unimplemented. `thumbnail_url` is not requested either: a
  still frame pulled from a video is not the seller's photography. A video post
  is reported in a sync's `skipped` list with that reason, so the seller knows
  it was seen and left out. A carousel mixing photos and video comes in on its
  photos.
- **A follower list, or any growth series, in the portal.** A seller cannot act
  on either, and the overview is deliberately not an analytics dashboard.
- **"Suggested creators".** Zalando's reference page has one; this platform
  ranks nothing and knows nothing about a buyer's taste, so the equivalent row
  is ordered by join date and labelled "Other sellers". Calling it a suggestion
  would claim an intelligence that does not exist.
- **A cover image on the creator profile.** `Store` holds no cover, and a
  decorative placeholder band would be platform chrome pretending to be the
  seller's own art direction.

### Owned elsewhere

- **Ordering the buyer's feed by who they follow.** Another developer's branch.
  A working implementation is parked on `backup/feed-follow-preference`
  (optional-auth guard, `discoveryFeed`, `/content/feed`, the `/feed` page and a
  home-page section) in case it is needed as a patch.
- **Personalisation and recommendations.** Deliberately later. Nothing in the
  product ranks or personalises anything today, and nothing claims to.

### Still not built

- Notifying a follower when a seller posts. Nothing in the UI promises it.
- Comments, likes or any other engagement on a post. None are recorded, so
  none are shown.
- A wardrobe or collection area a seller curates by hand. "Shop their pieces"
  is their published catalogue in catalogue order, not a curated edit.
- Publishing _to_ Instagram. That needs content-publishing permissions and a
  Meta app review, and nothing in the portal implies it is available.
