import { Test } from "@nestjs/testing";
import { ContactType } from "@prisma/client";
import type { INestApplication } from "@nestjs/common";
import { AppModule } from "../src/app.module";
import { PrismaService } from "../src/infrastructure/prisma/prisma.service";
import request = require("supertest");
import { randomUUID } from "node:crypto";

describe("identity API", () => {
  const runId = randomUUID().replace(/-/g, "");
  const email = `identity-${runId}@example.test`;
  const phone = `+92300${Math.floor(Math.random() * 10_000_000)
    .toString()
    .padStart(7, "0")}`;
  let app!: INestApplication;
  let prisma!: PrismaService;
  let customer: ReturnType<typeof request.agent>;

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.JWT_SECRET ??=
      "test-only-jwt-secret-with-32-random-ish-characters";
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("v1");
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.user.deleteMany({
        where: {
          contacts: {
            some: {
              type: ContactType.EMAIL,
              value: { startsWith: `identity-${runId}` },
            },
          },
        },
      });
    }
    await app?.close();
  });

  function server() {
    return app.getHttpServer();
  }

  function cookieHeader(cookies: string | string[] | undefined, name: string) {
    const cookie = (Array.isArray(cookies) ? cookies : [cookies ?? ""]).find(
      (value) => value.startsWith(`${name}=`),
    );
    expect(cookie).toBeDefined();
    return cookie?.split(";")[0] ?? "";
  }

  function deliveryCode(
    body: { delivery: Array<{ type: string; previewCode?: string }> },
    type: "EMAIL" | "PHONE",
  ) {
    const result = body.delivery.find((entry) => entry.type === type);
    expect(result?.previewCode).toEqual(expect.any(String));
    return result?.previewCode as string;
  }

  async function registerAndVerifyEmail(address: string, phoneNumber: string) {
    const registration = await request(server())
      .post("/v1/auth/register")
      .send({
        email: address,
        phone: phoneNumber,
        password: "A strong password 123!",
      })
      .expect(201);
    const code = deliveryCode(registration.body, "EMAIL");
    await request(server())
      .post("/v1/auth/verify-email")
      .send({ contact: address, code })
      .expect(201);
    return registration.body;
  }

  it("registers customers, rejects normalized duplicates, and verifies contacts independently", async () => {
    const registration = await request(server())
      .post("/v1/auth/register")
      .send({
        email: email.toUpperCase(),
        phone,
        password: "A strong password 123!",
      })
      .expect(201);
    const user = registration.body.user;
    expect(user.roles).toEqual(["CUSTOMER"]);
    expect(user.sellerProfile).toBeNull();
    expect(registration.body).not.toHaveProperty("passwordHash");
    expect(
      user.contacts.every(
        (contact: { verifiedAt: unknown }) => !contact.verifiedAt,
      ),
    ).toBe(true);

    await request(server())
      .post("/v1/auth/register")
      .send({
        email,
        phone: `(${phone.slice(1, 3)}) ${phone.slice(3)}`,
        password: "A strong password 123!",
      })
      .expect(409);

    await request(server())
      .post("/v1/auth/login")
      .send({ identifier: email, password: "A strong password 123!" })
      .expect(401);

    await request(server())
      .post("/v1/auth/verify-email")
      .send({
        contact: email,
        code: deliveryCode(registration.body, "EMAIL"),
      })
      .expect(201);

    customer = request.agent(server());
    await customer
      .post("/v1/auth/login")
      .send({
        identifier: email.toUpperCase(),
        password: "A strong password 123!",
      })
      .expect(201);

    await request(server())
      .post("/v1/auth/login")
      .send({ identifier: phone, password: "A strong password 123!" })
      .expect(401);

    await request(server())
      .post("/v1/auth/verify-phone")
      .send({
        contact: phone,
        code: deliveryCode(registration.body, "PHONE"),
      })
      .expect(201);

    await request(server())
      .post("/v1/auth/login")
      .send({ identifier: phone, password: "A strong password 123!" })
      .expect(201);
    await request(server())
      .post("/v1/auth/login")
      .send({ identifier: email, password: "wrong password" })
      .expect(401);
  });

  it("enforces contact primaries, address defaults, and per-user ownership", async () => {
    const contacts = await customer.get("/v1/users/me/contacts").expect(200);
    expect(contacts.body.length).toBe(2);
    const newEmail = `identity-${runId}-alternate@example.test`;
    const added = await customer
      .post("/v1/users/me/contacts")
      .send({ type: "EMAIL", value: newEmail })
      .expect(201);
    await request(server())
      .post("/v1/auth/verify-email")
      .send({
        contact: newEmail,
        code: added.body.delivery.previewCode,
      })
      .expect(201);
    await customer
      .patch(`/v1/users/me/contacts/${added.body.contact.id}/primary`)
      .expect(200);
    const owner = await prisma.userContact.findUniqueOrThrow({
      where: { type_value: { type: ContactType.EMAIL, value: email } },
    });
    const primaryEmails = await prisma.userContact.count({
      where: {
        userId: owner.userId,
        type: ContactType.EMAIL,
        isPrimary: true,
      },
    });
    expect(primaryEmails).toBe(1);

    await expect(
      prisma.userContact.create({
        data: {
          userId: owner.userId,
          type: ContactType.EMAIL,
          value: `identity-${runId}-extra@example.test`,
          isPrimary: true,
        },
      }),
    ).rejects.toMatchObject({ code: "P2002" });

    const firstAddress = await customer
      .post("/v1/users/me/addresses")
      .send({
        fullName: "Test Customer",
        phone,
        line1: "1 Market Street",
        city: "Lahore",
        province: "Punjab",
        postalCode: "54000",
      })
      .expect(201);
    expect(firstAddress.body.isDefault).toBe(true);

    const secondAddress = await customer
      .post("/v1/users/me/addresses")
      .send({
        fullName: "Test Customer",
        phone,
        line1: "2 Market Street",
        city: "Lahore",
        province: "Punjab",
        postalCode: "54000",
        isDefault: false,
      })
      .expect(201);
    await customer
      .patch(`/v1/users/me/addresses/${secondAddress.body.id}/default`)
      .expect(200);
    const defaultCount = await prisma.address.count({
      where: { userId: owner.userId, isDefault: true },
    });
    expect(defaultCount).toBe(1);

    await expect(
      prisma.address.create({
        data: {
          userId: owner.userId,
          fullName: "Test Customer",
          phone,
          line1: "3 Market Street",
          city: "Lahore",
          province: "Punjab",
          postalCode: "54000",
          isDefault: true,
        },
      }),
    ).rejects.toMatchObject({ code: "P2002" });

    const otherEmail = `identity-${runId}-owner@example.test`;
    const otherPhone = `${phone.slice(0, -1)}${phone.endsWith("9") ? "8" : "9"}`;
    await registerAndVerifyEmail(otherEmail, otherPhone);
    const other = request.agent(server());
    await other
      .post("/v1/auth/login")
      .send({ identifier: otherEmail, password: "A strong password 123!" })
      .expect(201);
    await other
      .patch(`/v1/users/me/addresses/${firstAddress.body.id}`)
      .send({ line1: "Unauthorized edit" })
      .expect(404);
    await other.delete(`/v1/users/me/contacts/${owner.id}`).expect(404);
  });

  it("rotates refresh tokens, revokes replayed sessions, resets passwords, and logs out", async () => {
    const forgot = await request(server())
      .post("/v1/auth/forgot-password")
      .send({ identifier: email })
      .expect(201);
    const resetCode = forgot.body.delivery.previewCode as string;
    await request(server())
      .post("/v1/auth/reset-password")
      .send({
        identifier: email,
        code: resetCode,
        password: "A replacement password 456!",
      })
      .expect(201);
    await customer.get("/v1/auth/me").expect(401);

    const session = request.agent(server());
    const login = await session
      .post("/v1/auth/login")
      .send({ identifier: email, password: "A replacement password 456!" })
      .expect(201);
    const oldRefreshCookie = cookieHeader(
      login.headers["set-cookie"],
      "refresh_token",
    );
    const refreshed = await session.post("/v1/auth/refresh").expect(201);
    const newRefreshCookie = cookieHeader(
      refreshed.headers["set-cookie"],
      "refresh_token",
    );
    expect(newRefreshCookie).not.toBe(oldRefreshCookie);
    await request(server())
      .post("/v1/auth/refresh")
      .set("Cookie", oldRefreshCookie)
      .expect(401);
    await session.get("/v1/auth/me").expect(401);

    const logoutSession = request.agent(server());
    await logoutSession
      .post("/v1/auth/login")
      .send({ identifier: email, password: "A replacement password 456!" })
      .expect(201);
    await logoutSession.post("/v1/auth/logout").expect(201);
    await logoutSession.get("/v1/auth/me").expect(401);
  });

  it("rejects protected profile requests without authentication", async () => {
    await request(server()).get("/v1/users/me").expect(401);
  });
});
