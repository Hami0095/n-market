import { BadRequestException, Injectable } from "@nestjs/common";
import { BillingConsentKind, type BillingConsent } from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { BILLING_EVENT, BillingEventsService } from "./billing-events.service";
import { SellerBillingService } from "./seller-billing.service";

/**
 * What a seller has agreed to, and which version of it.
 *
 * Append-only. Consent withdrawn is recorded on the row it concerns, and a new
 * agreement is a new row rather than an edit of the old one. Being able to
 * show *what* a seller agreed to and *when* is the entire value of the record;
 * a mutable one shows only what somebody last typed, which proves nothing.
 *
 * The document version is required for the same reason. "The seller agreed to
 * the fee schedule" is worthless if nobody can produce the schedule they
 * agreed to.
 */
@Injectable()
export class BillingConsentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly billing: SellerBillingService,
    private readonly events: BillingEventsService,
  ) {}

  /**
   * Records an agreement.
   *
   * The IP address and user agent are kept for evidential value. They are
   * personal data: they are never returned in a response and never shown to
   * another seller.
   */
  async accept(input: {
    storeId: string;
    kind: BillingConsentKind;
    documentVersion: string;
    acceptedBy?: string;
    acceptedAt?: Date;
    ipAddress?: string | null;
    userAgent?: string | null;
  }): Promise<BillingConsent> {
    if (!input.documentVersion.trim())
      throw new BadRequestException(
        "A consent record has to name the version of the document that was agreed to.",
      );

    const profile = await this.billing.ensureProfile(input.storeId);

    const consent = await this.prisma.billingConsent.create({
      data: {
        profileId: profile.id,
        storeId: input.storeId,
        kind: input.kind,
        documentVersion: input.documentVersion.trim(),
        acceptedAt: input.acceptedAt ?? new Date(),
        acceptedBy: input.acceptedBy ?? null,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      },
    });

    await this.events.record({
      kind: BILLING_EVENT.CONSENT_ACCEPTED,
      storeId: input.storeId,
      actorId: input.acceptedBy,
      payload: { consent: input.kind, version: consent.documentVersion },
    });

    return consent;
  }

  /** Marks the current agreement of a kind as withdrawn. */
  async withdraw(input: {
    storeId: string;
    kind: BillingConsentKind;
    withdrawnAt?: Date;
  }): Promise<BillingConsent | null> {
    const current = await this.current(input.storeId, input.kind);
    if (!current) return null;

    const withdrawn = await this.prisma.billingConsent.update({
      where: { id: current.id },
      data: { withdrawnAt: input.withdrawnAt ?? new Date() },
    });

    await this.events.record({
      kind: BILLING_EVENT.CONSENT_WITHDRAWN,
      storeId: input.storeId,
      payload: { consent: input.kind, version: current.documentVersion },
    });

    return withdrawn;
  }

  /** The newest standing agreement of a kind, if there is one. */
  async current(
    storeId: string,
    kind: BillingConsentKind,
  ): Promise<BillingConsent | null> {
    return this.prisma.billingConsent.findFirst({
      where: { storeId, kind, withdrawnAt: null },
      orderBy: { acceptedAt: "desc" },
    });
  }

  /**
   * Whether a seller has agreed to a particular version.
   *
   * Version-aware on purpose: an agreement to last year's fee schedule is not
   * an agreement to this year's, and treating it as one is how a platform ends
   * up charging on terms nobody accepted.
   */
  async hasAccepted(
    storeId: string,
    kind: BillingConsentKind,
    documentVersion: string,
  ): Promise<boolean> {
    const current = await this.current(storeId, kind);
    return current?.documentVersion === documentVersion;
  }

  /** Everything this store has ever agreed to, newest first. */
  async history(storeId: string): Promise<BillingConsent[]> {
    return this.prisma.billingConsent.findMany({
      where: { storeId },
      orderBy: { acceptedAt: "desc" },
    });
  }
}
