# ADR-003: Variant-level inventory

Status: Accepted.

Track stock at the product variant level. Each variant has an independently unique SKU within a store and one inventory record. Temporary reservations prevent overselling and expired reservations are released transactionally.
