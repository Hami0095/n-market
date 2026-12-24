import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { DelegatedPermission, Role } from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { DelegationService } from "./delegation.service";

export type StoreAccess = {
  storeId: string;
  sellerProfileId: string;
  /** True when an admin is acting under a grant rather than the owner acting. */
  assisted: boolean;
  /** Set only in assisted mode, for the audit trail. */
  grantId: string | null;
};

/**
 * Resolves who may act on a store, for both paths into it.
 *
 * A seller reaches their own store because they own it. An admin reaches it
 * only through a live grant carrying the specific permission being used. The
 * two paths converge here so no endpoint has to remember to check both — and
 * so no endpoint can accidentally let an admin through without a grant.
 */
@Injectable()
export class StoreAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly delegation: DelegationService,
  ) {}

  /**
   * @param onBehalfOfSellerId When present, the caller is asking to act on
   * someone else's store. Only an admin holding a grant may do this.
   */
  async resolve(
    auth: { userId: string; roles: Role[] },
    permission: DelegatedPermission,
    onBehalfOfSellerId?: string,
  ): Promise<StoreAccess> {
    if (onBehalfOfSellerId) {
      if (!auth.roles.includes(Role.ADMIN)) {
        throw new ForbiddenException(
          "Only the platform team can act on another seller's store.",
        );
      }
      const grantId = await this.delegation.assertPermission(
        auth.userId,
        onBehalfOfSellerId,
        permission,
      );
      const store = await this.firstStore(onBehalfOfSellerId);
      return {
        storeId: store.id,
        sellerProfileId: onBehalfOfSellerId,
        assisted: true,
        grantId,
      };
    }

    const profile = await this.prisma.sellerProfile.findUnique({
      where: { userId: auth.userId },
      select: { id: true },
    });
    if (!profile) {
      throw new ForbiddenException("A seller profile is required.");
    }
    const store = await this.firstStore(profile.id);
    return {
      storeId: store.id,
      sellerProfileId: profile.id,
      assisted: false,
      grantId: null,
    };
  }

  /**
   * Resolves a seller acting on their own store, with no delegated path.
   *
   * For endpoints where acting on someone else's behalf is not offered at all,
   * rather than offered and then permission-checked. Asking for a permission
   * that the owner path ignores would suggest a delegated route exists.
   */
  async resolveOwn(auth: { userId: string }): Promise<StoreAccess> {
    const profile = await this.prisma.sellerProfile.findUnique({
      where: { userId: auth.userId },
      select: { id: true },
    });
    if (!profile) {
      throw new ForbiddenException("A seller profile is required.");
    }
    const store = await this.firstStore(profile.id);
    return {
      storeId: store.id,
      sellerProfileId: profile.id,
      assisted: false,
      grantId: null,
    };
  }

  /** Writes an audit entry when the actor was an admin under a grant. */
  async recordIfAssisted(
    access: StoreAccess,
    adminId: string,
    action: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    if (!access.assisted || !access.grantId) return;
    await this.delegation.audit(adminId, action, access.grantId, {
      ...metadata,
      storeId: access.storeId,
    });
  }

  private async firstStore(sellerProfileId: string) {
    const store = await this.prisma.store.findFirst({
      where: { sellerId: sellerProfileId },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    if (!store) throw new NotFoundException("Store not found.");
    return store;
  }
}
