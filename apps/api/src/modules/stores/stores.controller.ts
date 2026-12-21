import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
} from "@nestjs/common";
import { StoresService } from "./stores.service";

@Controller("stores")
export class StoresController {
  constructor(private readonly stores: StoresService) {}

  @Get()
  list(
    @Query("q") q?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
  ) {
    return this.stores.listStores({
      q,
      page: page !== undefined ? Number(page) : undefined,
      pageSize: pageSize !== undefined ? Number(pageSize) : undefined,
    });
  }

  @Get(":slug")
  async getPublicStore(@Param("slug") slug: string) {
    const store = await this.stores.getPublicStore(slug);
    if (!store) throw new NotFoundException("Store not found.");
    return store;
  }

  @Get(":slug/products")
  listProducts(
    @Param("slug") slug: string,
    @Query("q") q?: string,
    @Query("category") category?: string,
  ) {
    return this.stores.listStoreProducts(slug, { q, category });
  }
}
