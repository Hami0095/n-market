# Notification workflow

Business modules append immutable outbox events in the same database transaction as the domain change. A worker claims due events, publishes or delivers notifications with retries and marks delivery outcomes.

Email is primary, website notifications are persistent records, and channel delivery is provider-independent. Future FCM push delivery can consume the same event but must not contain provider secrets in frontend payloads.
