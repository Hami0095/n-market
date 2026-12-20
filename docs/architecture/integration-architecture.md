# Integration architecture

Instagram, media storage, email and payment provider implementations are provider interfaces, not direct business dependencies. The local foundation requires no real credentials. A mock payment adapter must never return a successful real transaction; it is for explicit local simulation only.

Webhooks verify provider signatures, persist processing state and are idempotent. Outbound events use retryable delivery and preserve attempts and availability times.
