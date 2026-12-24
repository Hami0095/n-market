-- Provider webhooks, recorded so each is acted on exactly once.
--
-- Providers retry. The same `payment_intent.succeeded` arrives again after a
-- timeout, a 500, or a deploy that lands mid-request. Without a record of what
-- has already been handled, a retry marks an order paid a second time and,
-- once settlements exist, pays a seller a second time.
--
-- The unique (provider, eventId) is the guard, and the insert of that row is
-- what claims the event: a concurrent duplicate loses on the constraint rather
-- than racing through the handler beside the first. It is unique per provider
-- because two providers may mint the same id.
--
-- Additive and nullable throughout, so this applies to a live table set
-- without a backfill. To roll back, drop the table; nothing references it.
CREATE TABLE "webhook_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "provider" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "processedAt" TIMESTAMPTZ(3),
    "payload" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "webhook_events_provider_eventId_key" ON "webhook_events"("provider", "eventId");

-- CreateIndex
CREATE INDEX "webhook_events_provider_eventType_idx" ON "webhook_events"("provider", "eventType");
