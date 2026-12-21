import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type {
  StorefrontConfig,
  StorefrontConfigState,
} from "@marketplace/types";
import {
  storefrontConfigSchema,
  storefrontHomepageSchema,
  storefrontThemeSchema,
} from "@marketplace/validation/storefront";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { defaultConfig } from "./storefront.defaults";

/**
 * Storefront configuration.
 *
 * Two rules hold everywhere in this service:
 *
 * 1. Draft and published are separate. Editing writes `draft*` only; customers
 *    read `published*`. A draft is never visible until the seller publishes.
 * 2. Configuration is parsed on the way in AND on the way out. A row written
 *    by an older version of the app, or one hand-edited in the database, can
 *    never put invalid values into a page — it falls back to defaults instead.
 */
@Injectable()
export class StorefrontService {
  constructor(private readonly prisma: PrismaService) {}

  /** Creates the config row for a new store. Safe to call twice. */
  async initialise(storeId: string, storeName: string): Promise<void> {
    const config = defaultConfig(storeName);
    await this.prisma.storefrontConfig.upsert({
      where: { storeId },
      create: {
        storeId,
        draftTheme: config.theme as unknown as Prisma.InputJsonValue,
        draftHomepage: config.homepage as unknown as Prisma.InputJsonValue,
      },
      update: {},
    });
  }

  async getState(storeId: string): Promise<StorefrontConfigState> {
    const row = await this.prisma.storefrontConfig.findUnique({
      where: { storeId },
    });
    if (!row) {
      const store = await this.prisma.store.findUnique({
        where: { id: storeId },
        select: { name: true },
      });
      if (!store) throw new NotFoundException("Store not found.");
      await this.initialise(storeId, store.name);
      return this.getState(storeId);
    }

    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      select: { name: true },
    });
    const draft = this.parseConfig(
      row.draftTheme,
      row.draftHomepage,
      store?.name ?? "Store",
    );
    const published =
      row.publishedTheme && row.publishedHomepage
        ? this.parseConfig(
            row.publishedTheme,
            row.publishedHomepage,
            store?.name ?? "Store",
          )
        : null;

    return {
      draft,
      published,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      hasUnpublishedChanges:
        published === null ||
        JSON.stringify(draft) !== JSON.stringify(published),
    };
  }

  /** What customers see. Null when the seller has never published. */
  async getPublished(storeId: string): Promise<StorefrontConfig | null> {
    const row = await this.prisma.storefrontConfig.findUnique({
      where: { storeId },
      select: { publishedTheme: true, publishedHomepage: true },
    });
    if (!row?.publishedTheme || !row.publishedHomepage) return null;
    return this.parseConfig(row.publishedTheme, row.publishedHomepage, "Store");
  }

  /**
   * Public read by handle.
   *
   * Returns null when the store does not exist, is inactive, or has never been
   * published — a storefront nobody has published is not browsable.
   */
  async getPublishedBySlug(slug: string): Promise<StorefrontConfig | null> {
    const store = await this.prisma.store.findUnique({
      where: { slug },
      select: { id: true, active: true },
    });
    if (!store || !store.active) return null;
    return this.getPublished(store.id);
  }

  async saveDraftTheme(
    storeId: string,
    theme: unknown,
  ): Promise<StorefrontConfigState> {
    const parsed = storefrontThemeSchema.parse(theme);
    await this.prisma.storefrontConfig.update({
      where: { storeId },
      data: { draftTheme: parsed as unknown as Prisma.InputJsonValue },
    });
    return this.getState(storeId);
  }

  async saveDraftHomepage(
    storeId: string,
    homepage: unknown,
  ): Promise<StorefrontConfigState> {
    const parsed = storefrontHomepageSchema.parse(homepage);
    await this.prisma.storefrontConfig.update({
      where: { storeId },
      data: { draftHomepage: parsed as unknown as Prisma.InputJsonValue },
    });
    return this.getState(storeId);
  }

  /**
   * Copies the draft over the published configuration.
   *
   * Configuration only: products, variants, inventory and orders are not read
   * or written here, so publishing a new theme cannot disturb commerce data.
   */
  async publish(storeId: string): Promise<StorefrontConfigState> {
    const row = await this.prisma.storefrontConfig.findUnique({
      where: { storeId },
      select: { draftTheme: true, draftHomepage: true },
    });
    if (!row)
      throw new NotFoundException("Storefront configuration not found.");

    // Re-validate before it becomes public.
    const config = storefrontConfigSchema.parse({
      theme: row.draftTheme,
      homepage: row.draftHomepage,
    });

    await this.prisma.storefrontConfig.update({
      where: { storeId },
      data: {
        publishedTheme: config.theme as unknown as Prisma.InputJsonValue,
        publishedHomepage: config.homepage as unknown as Prisma.InputJsonValue,
        publishedAt: new Date(),
      },
    });
    return this.getState(storeId);
  }

  /** Discards unpublished edits by copying published back over the draft. */
  async discardDraft(storeId: string): Promise<StorefrontConfigState> {
    const row = await this.prisma.storefrontConfig.findUnique({
      where: { storeId },
      select: { publishedTheme: true, publishedHomepage: true },
    });
    if (!row?.publishedTheme || !row.publishedHomepage) {
      throw new ForbiddenException(
        "There is nothing published to go back to yet.",
      );
    }
    await this.prisma.storefrontConfig.update({
      where: { storeId },
      data: {
        draftTheme: row.publishedTheme as Prisma.InputJsonValue,
        draftHomepage: row.publishedHomepage as Prisma.InputJsonValue,
      },
    });
    return this.getState(storeId);
  }

  /**
   * Parses stored JSON, falling back to defaults when it does not validate.
   *
   * Bad configuration degrades to a correct-looking storefront rather than a
   * broken page or a crash.
   */
  private parseConfig(
    theme: unknown,
    homepage: unknown,
    storeName: string,
  ): StorefrontConfig {
    const fallback = defaultConfig(storeName);
    const parsedTheme = storefrontThemeSchema.safeParse(theme);
    const parsedHomepage = storefrontHomepageSchema.safeParse(homepage);
    return {
      theme: parsedTheme.success ? parsedTheme.data : fallback.theme,
      homepage: parsedHomepage.success
        ? parsedHomepage.data
        : fallback.homepage,
    };
  }
}
