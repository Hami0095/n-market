import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Role } from "@prisma/client";
import type {
  SellerOnboardingInput,
  StoreSettingsInput,
} from "@marketplace/validation";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { StorefrontService } from "../storefront/storefront.service";
import {
  IMAGE_STORAGE_PROVIDER,
  type ImageStorageProvider,
} from "../../infrastructure/providers/image-storage.interface";
import {
  isUniqueViolation,
  normalizeEmail,
  normalizePhone,
} from "../identity/identity.utils";

const sellerStoreInclude = {
  stores: { orderBy: { createdAt: "asc" as const }, take: 1 },
};

@Injectable()
export class SellersService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(IMAGE_STORAGE_PROVIDER)
    private readonly imageStorage: ImageStorageProvider,
    private readonly storefront: StorefrontService,
  ) {}

  async onboard(userId: string, input: SellerOnboardingInput) {
    const contactEmail = input.contactEmail
      ? normalizeEmail(input.contactEmail)
      : undefined;
    const contactPhone = input.contactPhone
      ? normalizePhone(input.contactPhone)
      : undefined;

    try {
      const store = await this.prisma.$transaction(async (transaction) => {
        const user = await transaction.user.findUnique({
          where: { id: userId },
          select: { role: true },
        });
        if (!user) throw new NotFoundException("User not found.");
        const existing = await transaction.sellerProfile.findUnique({
          where: { userId },
          select: { id: true },
        });
        if (existing) {
          throw new ConflictException(
            "A seller profile already exists for this account.",
          );
        }

        const profile = await transaction.sellerProfile.create({
          data: { userId, displayName: input.storeName },
        });
        const createdStore = await transaction.store.create({
          data: {
            sellerId: profile.id,
            name: input.storeName,
            slug: input.slug,
            bio: input.bio,
            contactEmail,
            contactPhone,
            primaryColor: input.primaryColor,
            secondaryColor: input.secondaryColor,
            theme: input.theme,
            instagramUsername: input.instagramUsername,
          },
        });
        if (!user.role.includes(Role.SELLER)) {
          await transaction.user.update({
            where: { id: userId },
            data: { role: [...user.role, Role.SELLER] },
          });
        }
        return createdStore;
      });
      // Give the new store a complete, publishable storefront configuration
      // immediately, so a seller never meets an unconfigured storefront.
      await this.storefront.initialise(store.id, store.name);
      return { store: toSellerStore(store) };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          "A seller profile or store with that username already exists.",
        );
      }
      throw error;
    }
  }

  async getMe(userId: string) {
    const profile = await this.prisma.sellerProfile.findUnique({
      where: { userId },
      include: sellerStoreInclude,
    });
    const store = profile?.stores[0];
    if (!store) throw new NotFoundException("Store not found.");
    return { store: toSellerStore(store) };
  }

  async updateStore(userId: string, input: StoreSettingsInput) {
    const store = await this.findOwnedStore(userId);
    const data = {
      ...(input.storeName === undefined ? {} : { name: input.storeName }),
      ...(input.slug === undefined ? {} : { slug: input.slug }),
      ...(input.bio === undefined ? {} : { bio: input.bio }),
      ...(input.contactEmail === undefined
        ? {}
        : {
            contactEmail: input.contactEmail
              ? normalizeEmail(input.contactEmail)
              : null,
          }),
      ...(input.contactPhone === undefined
        ? {}
        : {
            contactPhone: input.contactPhone
              ? normalizePhone(input.contactPhone)
              : null,
          }),
      ...(input.primaryColor === undefined
        ? {}
        : { primaryColor: input.primaryColor }),
      ...(input.secondaryColor === undefined
        ? {}
        : { secondaryColor: input.secondaryColor }),
      ...(input.theme === undefined ? {} : { theme: input.theme }),
      ...(input.instagramUsername === undefined
        ? {}
        : { instagramUsername: input.instagramUsername }),
      ...(input.status === undefined
        ? {}
        : { active: input.status === "ACTIVE" }),
    };

    try {
      const updated = await this.prisma.$transaction(async (transaction) => {
        const updatedStore = await transaction.store.update({
          where: { id: store.id },
          data,
        });
        if (input.storeName !== undefined) {
          await transaction.sellerProfile.update({
            where: { userId },
            data: { displayName: input.storeName },
          });
        }
        return updatedStore;
      });
      return { store: toSellerStore(updated) };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException("That store username is already in use.");
      }
      throw error;
    }
  }

  async uploadLogo(userId: string, file?: Express.Multer.File) {
    return this.uploadStoreImage(userId, "logo", file);
  }

  async uploadCover(userId: string, file?: Express.Multer.File) {
    return this.uploadStoreImage(userId, "cover", file);
  }

  /**
   * The logo and the cover differ only in where the bytes are filed and which
   * column ends up holding the URL, so they share one path. The two are kept
   * apart on disk: a cover is a wide banner and a logo a small square, and
   * filing them together would make it impossible to tell later which is which.
   */
  private async uploadStoreImage(
    userId: string,
    kind: "logo" | "cover",
    file?: Express.Multer.File,
  ) {
    if (!file?.buffer) {
      throw new BadRequestException(
        kind === "logo"
          ? "Choose a logo image to upload."
          : "Choose a cover image to upload.",
      );
    }
    const store = await this.findOwnedStore(userId);
    const image = await this.imageStorage.upload(
      userId,
      file.buffer,
      file.mimetype,
      kind === "logo" ? "store-logos" : "store-covers",
    );
    const url = this.imageStorage.getPublicUrl(image.key);
    const updated = await this.prisma.store.update({
      where: { id: store.id },
      data: kind === "logo" ? { logoUrl: url } : { coverImageUrl: url },
    });
    return { store: toSellerStore(updated) };
  }

  private async findOwnedStore(userId: string) {
    const profile = await this.prisma.sellerProfile.findUnique({
      where: { userId },
      include: sellerStoreInclude,
    });
    const store = profile?.stores[0];
    if (!store) throw new NotFoundException("Store not found.");
    return store;
  }
}

function toSellerStore(store: {
  id: string;
  name: string;
  slug: string;
  bio: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  logoUrl: string | null;
  coverImageUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  theme: "MINIMAL" | "CLASSIC" | "BOLD";
  instagramUsername: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: store.id,
    name: store.name,
    slug: store.slug,
    bio: store.bio,
    contactEmail: store.contactEmail,
    contactPhone: store.contactPhone,
    logoUrl: store.logoUrl,
    coverImageUrl: store.coverImageUrl,
    primaryColor: store.primaryColor,
    secondaryColor: store.secondaryColor,
    theme: store.theme,
    instagramUsername: store.instagramUsername,
    status: store.active ? ("ACTIVE" as const) : ("INACTIVE" as const),
    createdAt: store.createdAt.toISOString(),
    updatedAt: store.updatedAt.toISOString(),
  };
}
