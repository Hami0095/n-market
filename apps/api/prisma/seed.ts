import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const seller = await prisma.user.create({
    data: {
      role: ["SELLER"],
      passwordHash: null,
      contacts: {
        create: {
          type: "EMAIL",
          value: "seller@example.test",
          isPrimary: true,
          verifiedAt: new Date(),
        },
      },
      sellerProfile: {
        create: {
          displayName: "Example Seller",
          stores: {
            create: { name: "The Karachi Edit", slug: "karachi-edit" },
          },
        },
      },
    },
  });
  console.log(`Seeded fictional seller user: ${seller.id}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
