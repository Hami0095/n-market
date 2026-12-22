import { PrismaClient, ContactType, Role, UserStatus } from "@prisma/client";
import { hashPassword } from "../src/modules/auth/auth.service";

const prisma = new PrismaClient();

/**
 * Gives one seeded seller a password, so the seller portal can be signed into
 * during development.
 *
 * The seed deliberately leaves `passwordHash` null on every account it makes:
 * a known password written into a seeded row is a working credential in
 * version control, and this repository is not the place for one. So this is a
 * separate, deliberate step, and it takes the password from the environment —
 * there is no default, and it refuses to run without one. Nothing here is
 * committed except the mechanism.
 *
 * Usage:
 *
 *   DEV_LOGIN_EMAIL=orders@sanathreadworks.pk \
 *   DEV_LOGIN_PASSWORD='...' \
 *   pnpm --filter @marketplace/api exec tsx prisma/dev-login.ts
 *
 * It hashes through the same `hashPassword` the auth service uses, so the
 * credential it writes is one `POST /auth/login` will actually accept — rather
 * than a hash that looks right and fails.
 *
 * It will not create an account. The email must already belong to one, so a
 * typo cannot quietly mint a seller.
 */

const MIN_LENGTH = 12;

async function main() {
  const email = process.env.DEV_LOGIN_EMAIL?.trim().toLowerCase();
  const password = process.env.DEV_LOGIN_PASSWORD;

  if (!email || !password) {
    throw new Error(
      "Set DEV_LOGIN_EMAIL and DEV_LOGIN_PASSWORD. There is no default password.",
    );
  }
  if (password.length < MIN_LENGTH) {
    throw new Error(
      `DEV_LOGIN_PASSWORD must be at least ${MIN_LENGTH} characters.`,
    );
  }

  const contact = await prisma.userContact.findUnique({
    where: { type_value: { type: ContactType.EMAIL, value: email } },
    select: {
      id: true,
      verifiedAt: true,
      user: {
        select: {
          id: true,
          role: true,
          status: true,
          sellerProfile: {
            select: { displayName: true, stores: { select: { slug: true } } },
          },
        },
      },
    },
  });

  if (!contact) {
    throw new Error(
      `No account has the email ${email}. This script will not create one.`,
    );
  }

  const { user } = contact;

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await hashPassword(password),
        // The portal's middleware turns away anything that is not ACTIVE, and
        // login requires a verified contact — so both are settled here rather
        // than left as a second thing to go wrong.
        status: UserStatus.ACTIVE,
        role: user.role.includes(Role.SELLER)
          ? user.role
          : [...user.role, Role.SELLER],
      },
    }),
    prisma.userContact.update({
      where: { id: contact.id },
      data: { verifiedAt: contact.verifiedAt ?? new Date() },
    }),
  ]);

  const stores = user.sellerProfile?.stores.map((s) => `@${s.slug}`) ?? [];
  console.log(`Password set for ${email}`);
  console.log(`  seller : ${user.sellerProfile?.displayName ?? "none"}`);
  console.log(`  stores : ${stores.join(", ") || "none"}`);
  console.log(`  roles  : ${user.role.join(", ")}`);
  console.log(
    "\nSign in at the marketplace, not the portal: /login?next=seller",
  );
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
