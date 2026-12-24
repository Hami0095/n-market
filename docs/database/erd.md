# Initial ERD

Identity entities are `User`, `UserContact`, `UserAddress` and `Session`. Each user can have one `SellerProfile`, which owns one or more `Store` records. Store slugs are unique; store records hold public branding and optional contact details. Stores own products and Instagram accounts.

Catalogue entities are `Category`, `Product`, `ProductVariant` and `ProductImage`. Inventory uses `Inventory`, `InventoryReservation` and `InventoryMovement`. Carts contain variant cart items and wishlists contain products.

Commerce entities are `Order`, `SellerOrder` and immutable `OrderItem` snapshots. Payments link to transactions and refunds. Financial entities cover commissions, settlements and ledger entries. Fulfilment has shipments and events. Notifications, outbox, reviews, coupons and audit logs complete the foundation.

## Instagram and store content

```
Store 1─* InstagramAccount        (encrypted token, lifecycle state, last sync)
Store 1─1 StoreInstagramProfile   (what Meta returned + the seller's opt-in)
Store 1─* StoreContentPost        (one post on the public profile)
StoreContentPost 1─* StoreContentImage        (our mirrored copies)
StoreContentPost *─* Product via StoreContentProductTag
```

`InstagramAccount.accessTokenEncrypted` holds AES-256-GCM ciphertext, never a
token. The row is kept when a connection lapses — `state` and `stateMessage`
let the portal say _why_ importing stopped working instead of silently
reporting "not connected".

`StoreInstagramProfile` is a separate table on purpose. It holds what Instagram
returned about the seller's profile, and the two booleans recording whether the
seller chose to show the imported bio or photo in public. Keeping it apart from
`stores` is what makes "an import never overwrites the seller's own branding"
structural rather than a rule to remember: the import writes here, and
`stores.name`, `stores.bio` and `stores.logo_url` stay the seller's own.
`unavailableFields` names what Meta withheld, so the portal can say which
details are unavailable instead of rendering them as blank. `pictureUrl` is
always our own mirrored copy — never a Meta CDN link, which expires. The row
survives a disconnect, exactly as curated content does.

`instagram_oauth_states` is short-lived and single-use: one row per OAuth
attempt, consumed inside a transaction before the authorization code is
exchanged, so a replayed callback cannot mint a second connection.

`StoreContentPost` is content, not catalogue. It carries pictures, a caption
and a headline, and no price or stock of its own — those are read through
`StoreContentProductTag` from the tagged products at request time, so a tile
can never show a price a product no longer has. `sourceCaption` keeps
Instagram's own wording separately from the seller's rewrite, which is what
lets a re-sync refresh one without overwriting the other.

`StoreContentImage.url` is always a URL in our own storage. An Instagram CDN
URL is never persisted, because those are signed and expire.

## Followers

```
User *─* Store via StoreFollow   (unique on [userId, storeId])
```

One row per customer per store. The follower count a storefront shows is
`count(*)` over these rows, computed on every read: there is no cached total to
drift out of step with reality, and no column anywhere holding a number nobody
produced.

The unique pair is what makes following idempotent — a double tap cannot
produce two rows, so the button never has to explain a conflict.

This is not the wishlist's "saved stores". Those live in the browser, are
private to one device, and have no row here at all. Following is account-level
and is what the seller's audience count is made of.
