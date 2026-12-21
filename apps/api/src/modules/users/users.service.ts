import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ContactType } from "@prisma/client";
import type {
  AddressInput,
  AddressUpdateInput,
  ContactInput,
  ProfileUpdateInput,
} from "@marketplace/validation";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { AuthService } from "../auth/auth.service";
import {
  isUniqueViolation,
  normalizeContact,
} from "../identity/identity.utils";
import { toUserSummary, userSummaryInclude } from "../identity/identity.mapper";

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: userSummaryInclude,
    });
    if (!user) throw new NotFoundException("User not found.");
    return toUserSummary(user);
  }

  async updateProfile(userId: string, input: ProfileUpdateInput) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: input,
      include: userSummaryInclude,
    });
    return toUserSummary(user);
  }

  async listContacts(userId: string) {
    return this.prisma.userContact.findMany({
      where: { userId },
      orderBy: [{ type: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        type: true,
        value: true,
        isPrimary: true,
        verifiedAt: true,
        createdAt: true,
      },
    });
  }

  async addContact(userId: string, input: ContactInput) {
    const type = input.type === "EMAIL" ? ContactType.EMAIL : ContactType.PHONE;
    const value = normalizeContact(type, input.value);
    const existing = await this.prisma.userContact.findFirst({
      where: { userId, type, isPrimary: true },
      select: { id: true },
    });
    let contact;
    try {
      contact = await this.prisma.userContact.create({
        data: { userId, type, value, isPrimary: !existing },
        select: {
          id: true,
          type: true,
          value: true,
          isPrimary: true,
          verifiedAt: true,
          createdAt: true,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          "An account already uses this contact detail.",
        );
      }
      throw error;
    }

    const delivery = await this.auth.sendContactVerification(
      userId,
      contact.id,
    );
    return { contact, delivery };
  }

  async setPrimaryContact(userId: string, contactId: string) {
    const contact = await this.prisma.userContact.findFirst({
      where: { id: contactId, userId },
    });
    if (!contact) throw new NotFoundException("Contact not found.");
    if (!contact.verifiedAt) {
      throw new ConflictException(
        "Verify this contact before making it primary.",
      );
    }
    await this.prisma.$transaction(async (transaction) => {
      await transaction.userContact.updateMany({
        where: { userId, type: contact.type, isPrimary: true },
        data: { isPrimary: false },
      });
      await transaction.userContact.update({
        where: { id: contact.id },
        data: { isPrimary: true },
      });
    });
    return { success: true as const };
  }

  async removeContact(userId: string, contactId: string) {
    const contact = await this.prisma.userContact.findFirst({
      where: { id: contactId, userId },
    });
    if (!contact) throw new NotFoundException("Contact not found.");

    if (contact.verifiedAt) {
      const verifiedCount = await this.prisma.userContact.count({
        where: { userId, verifiedAt: { not: null } },
      });
      if (verifiedCount <= 1) {
        throw new ConflictException(
          "Add and verify another contact before removing your last verified contact.",
        );
      }
    }

    await this.prisma.$transaction(async (transaction) => {
      await transaction.userContact.delete({ where: { id: contact.id } });
      if (contact.isPrimary) {
        const next = await transaction.userContact.findFirst({
          where: { userId, type: contact.type, verifiedAt: { not: null } },
          orderBy: { createdAt: "asc" },
          select: { id: true },
        });
        if (next) {
          await transaction.userContact.update({
            where: { id: next.id },
            data: { isPrimary: true },
          });
        }
      }
    });
    return { success: true as const };
  }

  async listAddresses(userId: string) {
    return this.prisma.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    });
  }

  async createAddress(userId: string, input: AddressInput) {
    const data = {
      ...input,
      phone: normalizeContact(ContactType.PHONE, input.phone),
    };
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const count = await transaction.address.count({ where: { userId } });
        const isDefault = input.isDefault === true || count === 0;
        if (isDefault) {
          await transaction.address.updateMany({
            where: { userId, isDefault: true },
            data: { isDefault: false },
          });
        }
        return transaction.address.create({
          data: {
            ...data,
            isDefault,
            user: { connect: { id: userId } },
          },
        });
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException("Could not set the default address.");
      }
      throw error;
    }
  }

  async updateAddress(
    userId: string,
    addressId: string,
    input: AddressUpdateInput,
  ) {
    const current = await this.prisma.address.findFirst({
      where: { id: addressId, userId },
      select: { id: true },
    });
    if (!current) throw new NotFoundException("Address not found.");
    const data = {
      ...input,
      ...(input.phone
        ? { phone: normalizeContact(ContactType.PHONE, input.phone) }
        : {}),
    };
    return this.prisma.address.update({
      where: { id: current.id },
      data,
    });
  }

  async setDefaultAddress(userId: string, addressId: string) {
    const address = await this.prisma.address.findFirst({
      where: { id: addressId, userId },
      select: { id: true },
    });
    if (!address) throw new NotFoundException("Address not found.");
    try {
      await this.prisma.$transaction(async (transaction) => {
        await transaction.address.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        });
        await transaction.address.update({
          where: { id: address.id },
          data: { isDefault: true },
        });
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException("Could not set the default address.");
      }
      throw error;
    }
    return { success: true as const };
  }

  async removeAddress(userId: string, addressId: string) {
    const address = await this.prisma.address.findFirst({
      where: { id: addressId, userId },
      select: { id: true, isDefault: true },
    });
    if (!address) throw new NotFoundException("Address not found.");
    await this.prisma.$transaction(async (transaction) => {
      await transaction.address.delete({ where: { id: address.id } });
      if (address.isDefault) {
        const next = await transaction.address.findFirst({
          where: { userId },
          orderBy: { createdAt: "asc" },
          select: { id: true },
        });
        if (next) {
          await transaction.address.update({
            where: { id: next.id },
            data: { isDefault: true },
          });
        }
      }
    });
    return { success: true as const };
  }
}
