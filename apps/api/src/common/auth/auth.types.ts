import type { Role } from "@prisma/client";

export type AuthenticatedUser = {
  userId: string;
  sessionId: string;
  roles: Role[];
};
