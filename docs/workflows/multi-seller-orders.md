# Multi-seller order workflow

A checkout creates one parent order and one `SellerOrder` per store. `OrderItem` records belong to the parent and preserve immutable purchase snapshots. Seller orders move independently through acceptance and fulfilment.

The parent status is derived or transitioned based on suborder states; a customer should see a consolidated order with separate shipment progress.
