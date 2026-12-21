import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { AssistanceRequestStatus } from "@prisma/client";
import type { AssistanceRequest } from "@marketplace/types";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";

const OPEN_STATUSES: AssistanceRequestStatus[] = [
  AssistanceRequestStatus.REQUESTED,
  AssistanceRequestStatus.ACKNOWLEDGED,
  AssistanceRequestStatus.AWAITING_ACCESS,
  AssistanceRequestStatus.IN_PROGRESS,
  AssistanceRequestStatus.AWAITING_SELLER_REVIEW,
];

/**
 * "Let us set up your store for you".
 *
 * A request is a conversation, not a transfer of ownership: the seller stays
 * the owner of the account and the store throughout, and the platform team
 * gets no access from this at all. Access is a separate, explicit grant the
 * seller makes — see DelegationService.
 */
@Injectable()
export class AssistanceService {
  constructor(private readonly prisma: PrismaService) {}

  async requestHelp(userId: string, note?: string): Promise<AssistanceRequest> {
    const profile = await this.prisma.sellerProfile.findUnique({
      where: { userId },
      select: { id: true, stores: { select: { id: true }, take: 1 } },
    });
    if (!profile) {
      throw new ForbiddenException(
        "Create your seller account first, then we can help set it up.",
      );
    }

    const open = await this.prisma.sellerAssistanceRequest.findFirst({
      where: { sellerProfileId: profile.id, status: { in: OPEN_STATUSES } },
      select: { id: true },
    });
    if (open) {
      throw new BadRequestException(
        "You already have a setup request open. We will be in touch.",
      );
    }

    const created = await this.prisma.sellerAssistanceRequest.create({
      data: {
        sellerProfileId: profile.id,
        storeId: profile.stores[0]?.id ?? null,
        note: note ?? null,
      },
      select: { id: true },
    });
    return this.toView(created.id);
  }

  async mine(userId: string): Promise<AssistanceRequest[]> {
    const profile = await this.prisma.sellerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!profile) return [];
    const rows = await this.prisma.sellerAssistanceRequest.findMany({
      where: { sellerProfileId: profile.id },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    return Promise.all(rows.map((row) => this.toView(row.id)));
  }

  async cancel(userId: string, id: string): Promise<AssistanceRequest> {
    const request = await this.prisma.sellerAssistanceRequest.findUnique({
      where: { id },
      include: { sellerProfile: { select: { userId: true } } },
    });
    if (!request) throw new NotFoundException("Request not found.");
    if (request.sellerProfile.userId !== userId) {
      throw new ForbiddenException("That request is not yours.");
    }
    await this.prisma.sellerAssistanceRequest.update({
      where: { id },
      data: { status: AssistanceRequestStatus.CANCELLED },
    });
    return this.toView(id);
  }

  /** The seller signs off on what the team configured. */
  async approveSetup(userId: string, id: string): Promise<AssistanceRequest> {
    const request = await this.prisma.sellerAssistanceRequest.findUnique({
      where: { id },
      include: { sellerProfile: { select: { userId: true } } },
    });
    if (!request) throw new NotFoundException("Request not found.");
    if (request.sellerProfile.userId !== userId) {
      throw new ForbiddenException("That request is not yours.");
    }
    if (request.status !== AssistanceRequestStatus.AWAITING_SELLER_REVIEW) {
      throw new BadRequestException("There is nothing to review yet.");
    }
    await this.prisma.sellerAssistanceRequest.update({
      where: { id },
      data: {
        status: AssistanceRequestStatus.COMPLETED,
        completedAt: new Date(),
      },
    });
    return this.toView(id);
  }

  /* ---- admin ---- */

  async list(status?: AssistanceRequestStatus): Promise<AssistanceRequest[]> {
    const rows = await this.prisma.sellerAssistanceRequest.findMany({
      where: status ? { status } : { status: { in: OPEN_STATUSES } },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    return Promise.all(rows.map((row) => this.toView(row.id)));
  }

  async setStatus(
    adminId: string,
    id: string,
    status: AssistanceRequestStatus,
  ): Promise<AssistanceRequest> {
    const request = await this.prisma.sellerAssistanceRequest.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!request) throw new NotFoundException("Request not found.");

    await this.prisma.sellerAssistanceRequest.update({
      where: { id },
      data: {
        status,
        assignedAdminId: adminId,
        ...(status === AssistanceRequestStatus.COMPLETED
          ? { completedAt: new Date() }
          : {}),
      },
    });
    await this.prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: `assistance.${status.toLowerCase()}`,
        entityType: "seller_assistance_request",
        entityId: id,
      },
    });
    return this.toView(id);
  }

  private async toView(id: string): Promise<AssistanceRequest> {
    const row = await this.prisma.sellerAssistanceRequest.findUniqueOrThrow({
      where: { id },
      include: {
        store: { select: { name: true } },
        assignedAdmin: { select: { firstName: true, lastName: true } },
        sellerProfile: {
          select: {
            displayName: true,
            user: {
              select: {
                contacts: {
                  select: { type: true, value: true, isPrimary: true },
                },
              },
            },
          },
        },
      },
    });

    const contacts = row.sellerProfile.user.contacts;
    const email = contacts.find((contact) => contact.type === "EMAIL");
    const phone = contacts.find((contact) => contact.type === "PHONE");

    return {
      id: row.id,
      sellerProfileId: row.sellerProfileId,
      status: row.status,
      note: row.note,
      storeId: row.storeId,
      storeName: row.store?.name ?? null,
      sellerName: row.sellerProfile.displayName,
      sellerEmail: email?.value ?? null,
      sellerPhone: phone?.value ?? null,
      assignedAdminName: row.assignedAdmin
        ? [row.assignedAdmin.firstName, row.assignedAdmin.lastName]
            .filter(Boolean)
            .join(" ") || "Platform team"
        : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      completedAt: row.completedAt?.toISOString() ?? null,
    };
  }
}
