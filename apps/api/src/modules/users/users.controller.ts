import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import type {
  AddressInput,
  AddressUpdateInput,
  ContactInput,
  ProfileUpdateInput,
} from "@marketplace/validation";
import {
  addressInputSchema,
  addressUpdateSchema,
  contactInputSchema,
  profileUpdateSchema,
} from "@marketplace/validation";
import { AccessTokenGuard } from "../../common/auth/access-token.guard";
import { CurrentUser } from "../../common/auth/current-user.decorator";
import type { AuthenticatedUser } from "../../common/auth/auth.types";
import { ZodValidationPipe } from "../../common/validation/zod-validation.pipe";
import { UsersService } from "./users.service";

@Controller("users/me")
@UseGuards(AccessTokenGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.users.getMe(user.userId);
  }

  @Patch()
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(profileUpdateSchema))
    input: ProfileUpdateInput,
  ) {
    return this.users.updateProfile(user.userId, input);
  }

  @Get("contacts")
  contacts(@CurrentUser() user: AuthenticatedUser) {
    return this.users.listContacts(user.userId);
  }

  @Post("contacts")
  addContact(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(contactInputSchema)) input: ContactInput,
  ) {
    return this.users.addContact(user.userId, input);
  }

  @Patch("contacts/:id/primary")
  setPrimaryContact(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) contactId: string,
  ) {
    return this.users.setPrimaryContact(user.userId, contactId);
  }

  @Delete("contacts/:id")
  removeContact(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) contactId: string,
  ) {
    return this.users.removeContact(user.userId, contactId);
  }

  @Get("addresses")
  addresses(@CurrentUser() user: AuthenticatedUser) {
    return this.users.listAddresses(user.userId);
  }

  @Post("addresses")
  addAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(addressInputSchema)) input: AddressInput,
  ) {
    return this.users.createAddress(user.userId, input);
  }

  @Patch("addresses/:id")
  updateAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) addressId: string,
    @Body(new ZodValidationPipe(addressUpdateSchema))
    input: AddressUpdateInput,
  ) {
    return this.users.updateAddress(user.userId, addressId, input);
  }

  @Delete("addresses/:id")
  removeAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) addressId: string,
  ) {
    return this.users.removeAddress(user.userId, addressId);
  }

  @Patch("addresses/:id/default")
  setDefaultAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id", ParseUUIDPipe) addressId: string,
  ) {
    return this.users.setDefaultAddress(user.userId, addressId);
  }
}
