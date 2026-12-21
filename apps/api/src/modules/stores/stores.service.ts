import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";

@Injectable()
export class StoresService {
  constructor(private readonly prisma: PrismaService) {}

  async getPublicStore(slug: string) {
    const store = await this.prisma.store.findUnique({
      where: { slug: slug.toLowerCase() },
      select: {
        name: true,
        slug: true,
        bio: true,
        logoUrl: true,
        primaryColor: true,
        secondaryColor: true,
        theme: true,
        instagramUsername: true,
        active: true,
      },
    });
    if (!store || !store.active) return undefined;
    return {
      name: store.name,
      slug: store.slug,
      bio: store.bio,
      logoUrl: store.logoUrl,
      primaryColor: store.primaryColor,
      secondaryColor: store.secondaryColor,
      theme: store.theme,
      instagramUsername: store.instagramUsername,
      products: [],
    };
  }
}
