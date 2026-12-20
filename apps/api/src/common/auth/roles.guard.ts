import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Role } from "@prisma/client";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import type { AuthenticatedRequest } from "./authenticated-request";
import { ROLES_KEY } from "./roles.decorator";

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const required = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!required.some((role) => request.auth.roles.includes(role))) {
      throw new ForbiddenException(
        "You do not have permission to access this resource.",
      );
    }
    if (required.includes(Role.SELLER)) {
      const profile = await this.prisma.sellerProfile.findUnique({
        where: { userId: request.auth.userId },
        select: { id: true },
      });
      if (!profile) {
        throw new ForbiddenException("A seller profile is required.");
      }
    }
    return true;
  }
}
