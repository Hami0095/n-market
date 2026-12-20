import { Controller, Get, NotFoundException, Param } from "@nestjs/common";
import { StoresService } from "./stores.service";

@Controller("stores")
export class StoresController {
  constructor(private readonly stores: StoresService) {}

  @Get(":slug")
  async getPublicStore(@Param("slug") slug: string) {
    const store = await this.stores.getPublicStore(slug);
    if (!store) throw new NotFoundException("Store not found.");
    return store;
  }
}
