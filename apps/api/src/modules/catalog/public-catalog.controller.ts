import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
} from "@nestjs/common";
import { PublicCatalogService } from "./public-catalog.service";

@Controller("products")
export class PublicCatalogController {
  constructor(private readonly catalog: PublicCatalogService) {}

  @Get()
  list(
    @Query("q") q?: string,
    @Query("category") category?: string,
    @Query("store") store?: string,
    @Query("minPrice") minPrice?: string,
    @Query("maxPrice") maxPrice?: string,
    @Query("sort") sort?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
    @Query("inStock") inStock?: string,
  ) {
    return this.catalog.listProducts({
      q,
      category,
      store,
      minPrice: minPrice !== undefined ? Number(minPrice) : undefined,
      maxPrice: maxPrice !== undefined ? Number(maxPrice) : undefined,
      sort: sort as
        "NEWEST" | "POPULAR" | "PRICE_ASC" | "PRICE_DESC" | undefined,
      page: page !== undefined ? Number(page) : undefined,
      pageSize: pageSize !== undefined ? Number(pageSize) : undefined,
      inStock: inStock === "true",
    });
  }

  @Get("suggest")
  suggest(@Query("q") q?: string) {
    return this.catalog.suggest(q ?? "");
  }

  @Get("trending")
  trending(@Query("limit") limit?: string) {
    return this.catalog.listTrending(limit !== undefined ? Number(limit) : 8);
  }

  @Get(":slug")
  async getBySlug(@Param("slug") slug: string) {
    const product = await this.catalog.getProductBySlug(slug);
    if (!product) throw new NotFoundException("Product not found.");
    return product;
  }

  @Get(":slug/related")
  related(@Param("slug") slug: string, @Query("limit") limit?: string) {
    return this.catalog.listRelated(
      slug,
      limit !== undefined ? Number(limit) : 4,
    );
  }
}
