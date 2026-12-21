import { Injectable } from "@nestjs/common";
import type { Prisma, SellerOnboardingStep } from "@prisma/client";
import type { SellerOnboardingState } from "@marketplace/types";
import {
  onboardingBusinessSchema,
  type OnboardingProgressInput,
} from "@marketplace/validation/storefront";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { StorefrontService } from "../storefront/storefront.service";

/**
 * Resumable seller onboarding.
 *
 * Progress is saved on every step so a seller can close the tab and come back.
 * Nothing here blocks on an optional integration: Instagram, a logo, even a
 * product can all be missing and the seller still reaches the end.
 *
 * `publishBlockers` names what genuinely prevents publishing, so the UI can
 * state requirements instead of silently disabling a button.
 */
@Injectable()
export class OnboardingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storefront: StorefrontService,
  ) {}

  async getState(userId: string): Promise<SellerOnboardingState> {
    const profile = await this.prisma.sellerProfile.findUnique({
      where: { userId },
      select: {
        id: true,
        onboarding: true,
        stores: {
          select: {
            id: true,
            name: true,
            slug: true,
            bio: true,
            logoUrl: true,
          },
          take: 1,
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!profile) {
      return {
        step: "BUSINESS",
        business: {},
        storeId: null,
        completedAt: null,
        publishBlockers: ["Create your store to get started."],
      };
    }

    const row =
      profile.onboarding ??
      (await this.prisma.sellerOnboardingProgress.create({
        data: { sellerProfileId: profile.id },
      }));

    const store = profile.stores[0];
    const saved = onboardingBusinessSchema.partial().safeParse(row.data ?? {});

    return {
      step: row.step,
      business: {
        ...(saved.success ? saved.data : {}),
        ...(store
          ? {
              storeName: store.name,
              username: store.slug,
              description: store.bio ?? undefined,
            }
          : {}),
      },
      storeId: store?.id ?? null,
      completedAt: row.completedAt?.toISOString() ?? null,
      publishBlockers: await this.publishBlockers(profile.id),
    };
  }

  /** Autosave. Merges into whatever was already saved. */
  async save(
    userId: string,
    input: OnboardingProgressInput,
  ): Promise<SellerOnboardingState> {
    const profile = await this.prisma.sellerProfile.findUniqueOrThrow({
      where: { userId },
      select: { id: true, onboarding: { select: { data: true } } },
    });

    const previous =
      (profile.onboarding?.data as Record<string, unknown> | null) ?? {};
    const merged = { ...previous, ...(input.business ?? {}) };

    await this.prisma.sellerOnboardingProgress.upsert({
      where: { sellerProfileId: profile.id },
      create: {
        sellerProfileId: profile.id,
        step: input.step as SellerOnboardingStep,
        data: merged as Prisma.InputJsonValue,
      },
      update: {
        step: input.step as SellerOnboardingStep,
        data: merged as Prisma.InputJsonValue,
        ...(input.step === "COMPLETE" ? { completedAt: new Date() } : {}),
      },
    });

    return this.getState(userId);
  }

  /**
   * What stops this store going live.
   *
   * Deliberately short: a name, a handle and one published product. Instagram,
   * branding and homepage sections are not on this list — they improve a
   * storefront, they do not gate it.
   */
  private async publishBlockers(sellerProfileId: string): Promise<string[]> {
    const store = await this.prisma.store.findFirst({
      where: { sellerId: sellerProfileId },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        // `active` is the product's published flag.
        products: {
          where: { active: true },
          select: { id: true },
          take: 1,
        },
      },
    });

    if (!store) return ["Create your store to get started."];

    const blockers: string[] = [];
    if (!store.name.trim()) blockers.push("Your store needs a name.");
    if (!store.slug.trim()) blockers.push("Your store needs a handle.");
    if (store.products.length === 0) {
      blockers.push("Add at least one product before you publish.");
    }
    const config = await this.storefront.getState(store.id);
    if (config.published === null && blockers.length === 0) {
      // Not a blocker — just the reason the storefront is not live yet.
      return [];
    }
    return blockers;
  }
}
