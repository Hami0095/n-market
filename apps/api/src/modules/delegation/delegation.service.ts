import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DelegatedAccessStatus, DelegatedPermission } from "@prisma/client";
import type {
  DelegatedAccessGrant as GrantView,
  DelegatedAuditEntry,
} from "@marketplace/types";
import type {
  DelegatedAccessApprovalInput,
  DelegatedAccessRequestInput,
} from "@marketplace/validation/storefront";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";

/**
 * Temporary delegated access.
 *
 * This is NOT impersonation. An admin acting under a grant is still themselves:
 * their own user id is on every request, every protected operation re-checks
 * the granted permissions against the database, and every action is written to
 * the audit log naming them.
 *
 * Four invariants, enforced here rather than in the UI:
 *
 * 1. A grant is useless until the seller approves it.
 * 2. Approval can narrow the requested permissions but never widen them.
 * 3. Every grant expires. An expired grant is never usable, even if nothing
 *    has got round to marking it EXPIRED.
 * 4. The seller can revoke instantly, and revocation takes effect on the next
 *    request — there is no cached permission set anywhere.
 */
@Injectable()
export class DelegationService {
  constructor(private readonly prisma: PrismaService) {}

  /** An admin asks a seller for access. Grants nothing on its own. */
  async requestAccess(adminId: string, input: DelegatedAccessRequestInput) {
    const seller = await this.prisma.sellerProfile.findUnique({
      where: { id: input.sellerProfileId },
      select: { id: true },
    });
    if (!seller) throw new NotFoundException("Seller not found.");

    const existing = await this.prisma.delegatedAccessGrant.findFirst({
      where: {
        sellerProfileId: input.sellerProfileId,
        adminId,
        status: {
          in: [DelegatedAccessStatus.REQUESTED, DelegatedAccessStatus.GRANTED],
        },
      },
      select: { id: true, status: true },
    });
    if (existing) {
      throw new BadRequestException(
        existing.status === DelegatedAccessStatus.GRANTED
          ? "You already have access to this seller's store."
          : "This seller already has a pending request from you.",
      );
    }

    const grant = await this.prisma.delegatedAccessGrant.create({
      data: {
        sellerProfileId: input.sellerProfileId,
        adminId,
        assistanceRequestId: input.assistanceRequestId ?? null,
        requestedPermissions: input.permissions as DelegatedPermission[],
        grantedPermissions: [],
        reason: input.reason,
        status: DelegatedAccessStatus.REQUESTED,
        // Held until approval; the seller's approval sets the real expiry.
        expiresAt: new Date(Date.now() + input.hours * 60 * 60 * 1000),
      },
    });

    await this.audit(adminId, "delegation.requested", grant.id, {
      sellerProfileId: input.sellerProfileId,
      permissions: input.permissions,
      hours: input.hours,
    });

    if (input.assistanceRequestId) {
      await this.prisma.sellerAssistanceRequest.update({
        where: { id: input.assistanceRequestId },
        data: { status: "AWAITING_ACCESS", assignedAdminId: adminId },
      });
    }

    return this.toView(grant.id);
  }

  /**
   * The seller approves.
   *
   * The granted set is the intersection of what they chose with what was
   * requested, so an approval payload naming extra permissions cannot widen
   * the grant.
   */
  async approve(
    userId: string,
    grantId: string,
    input: DelegatedAccessApprovalInput,
  ) {
    const grant = await this.requireOwnGrant(userId, grantId);
    if (grant.status !== DelegatedAccessStatus.REQUESTED) {
      throw new BadRequestException("This request is no longer pending.");
    }

    const requested = new Set(grant.requestedPermissions);
    const granted = input.permissions.filter((permission) =>
      requested.has(permission as DelegatedPermission),
    ) as DelegatedPermission[];
    if (granted.length === 0) {
      throw new BadRequestException(
        "None of those permissions were requested. Decline instead.",
      );
    }

    const hours = input.hours ?? 24;
    const updated = await this.prisma.delegatedAccessGrant.update({
      where: { id: grantId },
      data: {
        status: DelegatedAccessStatus.GRANTED,
        grantedPermissions: granted,
        grantedAt: new Date(),
        expiresAt: new Date(Date.now() + hours * 60 * 60 * 1000),
      },
    });

    await this.audit(userId, "delegation.granted", grantId, {
      adminId: grant.adminId,
      permissions: granted,
      expiresAt: updated.expiresAt?.toISOString(),
    });

    if (grant.assistanceRequestId) {
      await this.prisma.sellerAssistanceRequest.update({
        where: { id: grant.assistanceRequestId },
        data: { status: "IN_PROGRESS" },
      });
    }

    return this.toView(grantId);
  }

  async decline(userId: string, grantId: string) {
    const grant = await this.requireOwnGrant(userId, grantId);
    if (grant.status !== DelegatedAccessStatus.REQUESTED) {
      throw new BadRequestException("This request is no longer pending.");
    }
    await this.prisma.delegatedAccessGrant.update({
      where: { id: grantId },
      data: { status: DelegatedAccessStatus.DECLINED },
    });
    await this.audit(userId, "delegation.declined", grantId, {
      adminId: grant.adminId,
    });
    return this.toView(grantId);
  }

  /** Immediate revocation. Takes effect on the admin's very next request. */
  async revoke(userId: string, grantId: string) {
    const grant = await this.requireOwnGrant(userId, grantId);
    if (grant.status !== DelegatedAccessStatus.GRANTED) {
      throw new BadRequestException("That access is not currently active.");
    }
    await this.prisma.delegatedAccessGrant.update({
      where: { id: grantId },
      data: { status: DelegatedAccessStatus.REVOKED, revokedAt: new Date() },
    });
    await this.audit(userId, "delegation.revoked", grantId, {
      adminId: grant.adminId,
    });
    return this.toView(grantId);
  }

  /**
   * The authorisation check every delegated operation runs.
   *
   * Reads the grant fresh each time and treats a past expiry as no access,
   * whether or not the row has been marked EXPIRED yet.
   */
  async assertPermission(
    adminId: string,
    sellerProfileId: string,
    permission: DelegatedPermission,
  ): Promise<string> {
    const grant = await this.prisma.delegatedAccessGrant.findFirst({
      where: {
        adminId,
        sellerProfileId,
        status: DelegatedAccessStatus.GRANTED,
      },
      orderBy: { grantedAt: "desc" },
    });

    if (!grant) {
      throw new ForbiddenException(
        "This seller has not granted you access to their store.",
      );
    }
    if (!grant.expiresAt || grant.expiresAt <= new Date()) {
      await this.prisma.delegatedAccessGrant.update({
        where: { id: grant.id },
        data: { status: DelegatedAccessStatus.EXPIRED },
      });
      throw new ForbiddenException(
        "Your temporary access to this store has expired.",
      );
    }
    if (!grant.grantedPermissions.includes(permission)) {
      throw new ForbiddenException(
        "That action is outside the permissions this seller granted you.",
      );
    }
    return grant.id;
  }

  /** The grant an admin currently holds over a seller, if any. */
  async activeGrant(adminId: string, sellerProfileId: string) {
    const grant = await this.prisma.delegatedAccessGrant.findFirst({
      where: {
        adminId,
        sellerProfileId,
        status: DelegatedAccessStatus.GRANTED,
        expiresAt: { gt: new Date() },
      },
      orderBy: { grantedAt: "desc" },
      select: { id: true },
    });
    return grant ? this.toView(grant.id) : null;
  }

  async listForSeller(userId: string): Promise<GrantView[]> {
    const profile = await this.prisma.sellerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!profile) return [];
    const grants = await this.prisma.delegatedAccessGrant.findMany({
      where: { sellerProfileId: profile.id },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    return Promise.all(grants.map((grant) => this.toView(grant.id)));
  }

  async listForAdmin(adminId: string): Promise<GrantView[]> {
    const grants = await this.prisma.delegatedAccessGrant.findMany({
      where: { adminId },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    return Promise.all(grants.map((grant) => this.toView(grant.id)));
  }

  /** Everything done under one grant, for the seller to review afterwards. */
  async auditTrail(grantId: string): Promise<DelegatedAuditEntry[]> {
    const entries = await this.prisma.auditLog.findMany({
      where: {
        entityType: "delegated_access_grant",
        entityId: grantId,
      },
      orderBy: { createdAt: "asc" },
    });

    const actorIds = [
      ...new Set(entries.map((entry) => entry.actorId).filter(Boolean)),
    ] as string[];
    const actors = await this.prisma.user.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, firstName: true, lastName: true },
    });
    const names = new Map(
      actors.map((actor) => [
        actor.id,
        [actor.firstName, actor.lastName].filter(Boolean).join(" ") ||
          "Unknown",
      ]),
    );

    return entries.map((entry) => ({
      id: entry.id,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      adminName: entry.actorId
        ? (names.get(entry.actorId) ?? "Unknown")
        : "System",
      createdAt: entry.createdAt.toISOString(),
      metadata: (entry.metadata as Record<string, unknown> | null) ?? null,
    }));
  }

  /**
   * Records a delegated action.
   *
   * The actor is always the admin's own id — never the seller's — so the audit
   * trail answers "who did this" correctly.
   */
  async audit(
    actorId: string,
    action: string,
    grantId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action,
        entityType: "delegated_access_grant",
        entityId: grantId,
        metadata: metadata as never,
      },
    });
  }

  private async requireOwnGrant(userId: string, grantId: string) {
    const grant = await this.prisma.delegatedAccessGrant.findUnique({
      where: { id: grantId },
      include: { sellerProfile: { select: { userId: true } } },
    });
    if (!grant) throw new NotFoundException("Access request not found.");
    if (grant.sellerProfile.userId !== userId) {
      // Only the seller the grant is about may act on it.
      throw new ForbiddenException("This request is not yours to decide.");
    }
    return grant;
  }

  private async toView(grantId: string): Promise<GrantView> {
    const grant = await this.prisma.delegatedAccessGrant.findUniqueOrThrow({
      where: { id: grantId },
      include: {
        admin: { select: { firstName: true, lastName: true } },
        sellerProfile: {
          select: {
            displayName: true,
            stores: { select: { name: true }, take: 1 },
          },
        },
      },
    });

    const expired =
      grant.status === DelegatedAccessStatus.GRANTED &&
      (!grant.expiresAt || grant.expiresAt <= new Date());

    return {
      id: grant.id,
      sellerProfileId: grant.sellerProfileId,
      status: expired ? "EXPIRED" : grant.status,
      adminName:
        [grant.admin.firstName, grant.admin.lastName]
          .filter(Boolean)
          .join(" ") || "Platform team",
      sellerName: grant.sellerProfile.displayName,
      storeName: grant.sellerProfile.stores[0]?.name ?? null,
      requestedPermissions: grant.requestedPermissions,
      grantedPermissions: expired ? [] : grant.grantedPermissions,
      reason: grant.reason,
      createdAt: grant.createdAt.toISOString(),
      grantedAt: grant.grantedAt?.toISOString() ?? null,
      expiresAt: grant.expiresAt?.toISOString() ?? null,
      revokedAt: grant.revokedAt?.toISOString() ?? null,
      assistanceRequestId: grant.assistanceRequestId,
    };
  }
}
