import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { AuthTokenService } from "./auth-token.service";
import type { AuthenticatedRequest } from "./authenticated-request";

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly tokens: AuthTokenService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const bearer = authorization?.startsWith("Bearer ")
      ? authorization.slice(7)
      : undefined;
    const token = bearer ?? readCookie(request.headers.cookie, "access_token");
    if (!token) throw new UnauthorizedException("Sign in to continue.");

    const claims = this.tokens.verifyAccessToken(token);
    const session = await this.prisma.userSession.findUnique({
      where: { id: claims.sid },
      select: {
        id: true,
        userId: true,
        revokedAt: true,
        expiresAt: true,
        user: { select: { role: true, status: true } },
      },
    });
    if (
      !session ||
      session.userId !== claims.sub ||
      session.revokedAt ||
      session.expiresAt <= new Date() ||
      session.user.status !== "ACTIVE"
    ) {
      throw new UnauthorizedException(
        "Your session has expired. Sign in again.",
      );
    }
    request.auth = {
      userId: session.userId,
      sessionId: session.id,
      roles: session.user.role,
    };
    return true;
  }
}

export function readCookie(header: string | undefined, name: string) {
  if (!header) return undefined;
  const pair = header
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return pair?.slice(name.length + 1);
}
