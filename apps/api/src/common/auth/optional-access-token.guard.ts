import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { PrismaService } from "../../infrastructure/prisma/prisma.service";
import { readCookie } from "./access-token.guard";
import { AuthTokenService } from "./auth-token.service";
import type { AuthenticatedRequest } from "./authenticated-request";

/**
 * Identifies the caller when it can, and lets everyone through.
 *
 * For public pages that read better when the platform knows who is looking —
 * a content feed that puts the creators you follow first, say. A missing or
 * expired token is not an error here: the endpoint simply serves the
 * signed-out version.
 *
 * It is deliberately NOT an authorisation guard. Nothing behind it may assume
 * `request.auth` exists, and nothing private belongs behind it. The checks it
 * does run are the same ones `AccessTokenGuard` runs, so a revoked session or a
 * suspended user is treated as signed out rather than quietly trusted.
 */
@Injectable()
export class OptionalAccessTokenGuard implements CanActivate {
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
    if (!token) return true;

    try {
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
        session &&
        session.userId === claims.sub &&
        !session.revokedAt &&
        session.expiresAt > new Date() &&
        session.user.status === "ACTIVE"
      ) {
        request.auth = {
          userId: session.userId,
          sessionId: session.id,
          roles: session.user.role,
        };
      }
    } catch {
      // A bad token on a public endpoint means "signed out", not "rejected".
    }
    return true;
  }
}
