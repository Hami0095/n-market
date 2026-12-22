import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { SecretCipherService } from "../../common/crypto/secret-cipher.service";
import type { PrismaService } from "../../infrastructure/prisma/prisma.service";
import type { ImageStorageProvider } from "../../infrastructure/providers/image-storage.interface";
import {
  InstagramAuthError,
  type InstagramProvider,
  type InstagramRemoteMedia,
} from "../../infrastructure/providers/instagram-provider.interface";
import { InstagramService } from "./instagram.service";

/**
 * The Instagram connection.
 *
 * The behaviour worth protecting: a seller is never told they are connected
 * when they are not, a token is never stored in the clear, a sync never puts
 * anything on a live storefront, and a one-time OAuth state cannot be replayed.
 */

const KEY = Buffer.alloc(32, 7).toString("base64");

function media(overrides: Partial<InstagramRemoteMedia> = {}) {
  return {
    id: "media-1",
    kind: "IMAGE" as const,
    caption: "New ajrak stoles are here",
    permalink: "https://instagram.com/p/abc",
    postedAt: new Date("2026-12-17T07:30:00.000Z"),
    mediaUrls: ["https://scontent.cdninstagram.com/v/one.jpg"],
    ...overrides,
  };
}

/** A profile as the provider reports one, with everything available. */
function profile(overrides: Record<string, unknown> = {}) {
  return {
    instagramUserId: "ig-1",
    username: "sanathreadworks",
    name: "Sana Thread Works",
    accountType: "Business",
    biography: "Hand-block ajrak from Hala.",
    profilePictureUrl: "https://scontent.cdninstagram.com/v/pic.jpg",
    followersCount: 4210,
    followsCount: 180,
    mediaCount: 1,
    unavailableFields: [] as string[],
    ...overrides,
  };
}

function connectedAccount() {
  return {
    id: "account-1",
    accessTokenEncrypted: new SecretCipherService().encrypt("token"),
    state: "CONNECTED",
    expiresAt: null,
    stateMessage: null,
    createdAt: new Date(),
  };
}

function fakeProvider(overrides: Partial<InstagramProvider> = {}) {
  return {
    configured: true,
    buildAuthorizationUrl: (state: string) =>
      `https://www.instagram.com/oauth/authorize?state=${state}`,
    exchangeCode: jest.fn(),
    refreshToken: jest.fn(),
    fetchProfile: jest.fn().mockResolvedValue(profile()),
    fetchMedia: jest.fn().mockResolvedValue({ media: [media()], skipped: [] }),
    downloadMedia: jest.fn().mockResolvedValue({
      bytes: new Uint8Array([1, 2, 3]),
      contentType: "image/jpeg",
    }),
    ...overrides,
  } as unknown as InstagramProvider;
}

const storage = {
  upload: jest.fn().mockResolvedValue({ key: "store-content/store-1/a.jpg" }),
  getPublicUrl: jest.fn().mockReturnValue("https://api.local/uploads/a.jpg"),
} as unknown as ImageStorageProvider;

function build(prisma: unknown, provider = fakeProvider()) {
  return new InstagramService(
    prisma as PrismaService,
    new SecretCipherService(),
    provider,
    storage,
  );
}

describe("SecretCipherService", () => {
  const previous = process.env.CREDENTIAL_ENCRYPTION_KEY;
  beforeEach(() => {
    process.env.CREDENTIAL_ENCRYPTION_KEY = KEY;
  });
  afterAll(() => {
    process.env.CREDENTIAL_ENCRYPTION_KEY = previous;
  });

  it("round-trips a token without storing it in the clear", () => {
    const cipher = new SecretCipherService();
    const stored = cipher.encrypt("IGQVJ-secret-token");

    expect(stored).not.toContain("IGQVJ-secret-token");
    expect(cipher.decrypt(stored)).toBe("IGQVJ-secret-token");
  });

  it("refuses a ciphertext that has been tampered with", () => {
    const cipher = new SecretCipherService();
    const [version, iv, ciphertext] = cipher.encrypt("token").split(".");
    const forgedTag = Buffer.alloc(16, 1).toString("base64");

    expect(() =>
      cipher.decrypt([version, iv, ciphertext, forgedTag].join(".")),
    ).toThrow();
  });

  it("reports itself unconfigured when no key is set", () => {
    delete process.env.CREDENTIAL_ENCRYPTION_KEY;
    expect(new SecretCipherService().configured).toBe(false);
  });

  it("treats a key of the wrong length as absent rather than padding it", () => {
    process.env.CREDENTIAL_ENCRYPTION_KEY = Buffer.alloc(8).toString("base64");
    expect(new SecretCipherService().configured).toBe(false);
  });
});

describe("InstagramService", () => {
  const previous = process.env.CREDENTIAL_ENCRYPTION_KEY;
  beforeEach(() => {
    process.env.CREDENTIAL_ENCRYPTION_KEY = KEY;
    jest.clearAllMocks();
  });
  afterAll(() => {
    process.env.CREDENTIAL_ENCRYPTION_KEY = previous;
  });

  it("reports NOT_CONNECTED, never a fake connection, when Meta is not configured", async () => {
    const service = build(
      { instagramAccount: { findFirst: jest.fn() } },
      fakeProvider({ configured: false }),
    );

    const connection = await service.getConnection("store-1");

    expect(connection.status).toBe("NOT_CONNECTED");
    expect(connection.username).toBeNull();
    expect(connection.message).toContain("not configured");
  });

  it("refuses to connect an account when there is nowhere safe to keep the token", async () => {
    delete process.env.CREDENTIAL_ENCRYPTION_KEY;
    const service = build({ instagramOAuthState: { create: jest.fn() } });

    await expect(service.beginConnection("store-1", "user-1")).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it("reports an elapsed expiry as EXPIRED even when the stored state says CONNECTED", async () => {
    const service = build({
      instagramAccount: {
        findFirst: jest.fn().mockResolvedValue({
          id: "account-1",
          username: "sanathreadworks",
          state: "CONNECTED",
          stateMessage: null,
          expiresAt: new Date("2020-01-01T00:00:00.000Z"),
          createdAt: new Date("2026-12-01T00:00:00.000Z"),
        }),
      },
    });

    const connection = await service.getConnection("store-1");

    expect(connection.status).toBe("EXPIRED");
    expect(connection.username).toBe("sanathreadworks");
  });

  it("rejects an OAuth state that has already been used", async () => {
    const service = build({
      $transaction: jest.fn().mockResolvedValue(null),
    });

    await expect(service.completeConnection("state", "code")).rejects.toThrow(
      BadRequestException,
    );
  });

  it("brings posts in as pending, so a sync never publishes to a storefront", async () => {
    const create = jest.fn().mockResolvedValue({ id: "post-1" });
    const service = build({
      instagramAccount: {
        findFirst: jest.fn().mockResolvedValue({
          id: "account-1",
          accessTokenEncrypted: new SecretCipherService().encrypt("token"),
          state: "CONNECTED",
          expiresAt: null,
          stateMessage: null,
          createdAt: new Date(),
        }),
        update: jest.fn(),
      },
      storeContentPost: { findMany: jest.fn().mockResolvedValue([]), create },
    });

    const result = await service.sync("store-1");

    expect(result.created).toBe(1);
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "PENDING" }),
      }),
    );
  });

  it("stores our own copy of a picture, never Instagram's expiring CDN link", async () => {
    const create = jest.fn().mockResolvedValue({ id: "post-1" });
    const service = build({
      instagramAccount: {
        findFirst: jest.fn().mockResolvedValue({
          id: "account-1",
          accessTokenEncrypted: new SecretCipherService().encrypt("token"),
          state: "CONNECTED",
          expiresAt: null,
          stateMessage: null,
          createdAt: new Date(),
        }),
        update: jest.fn(),
      },
      storeContentPost: { findMany: jest.fn().mockResolvedValue([]), create },
    });

    await service.sync("store-1");

    const written = create.mock.calls[0][0].data.images.create;
    expect(written[0].url).toBe("https://api.local/uploads/a.jpg");
    expect(written[0].url).not.toContain("cdninstagram.com");
  });

  it("reports a post the provider refused, such as a video, rather than dropping it", async () => {
    const service = build(
      {
        instagramAccount: {
          findFirst: jest.fn().mockResolvedValue(connectedAccount()),
          update: jest.fn(),
        },
        storeContentPost: {
          findMany: jest.fn().mockResolvedValue([]),
          create: jest.fn().mockResolvedValue({ id: "post-1" }),
        },
      },
      fakeProvider({
        fetchMedia: jest.fn().mockResolvedValue({
          media: [],
          skipped: [
            {
              externalId: "media-reel",
              reason: "Videos and reels aren't brought in — photo posts only.",
            },
          ],
        }),
      }),
    );

    const result = await service.sync("store-1");

    expect(result.created).toBe(0);
    // Counted as seen, so "checked N posts" is not quietly short.
    expect(result.fetched).toBe(1);
    expect(result.skipped[0]?.externalId).toBe("media-reel");
  });

  it("marks the connection expired when Meta rejects the token, instead of retrying", async () => {
    const update = jest.fn();
    const service = build(
      {
        instagramAccount: {
          findFirst: jest.fn().mockResolvedValue({
            id: "account-1",
            accessTokenEncrypted: new SecretCipherService().encrypt("token"),
            state: "CONNECTED",
            expiresAt: null,
            stateMessage: null,
            createdAt: new Date(),
          }),
          update,
        },
      },
      fakeProvider({
        fetchMedia: jest
          .fn()
          .mockRejectedValue(new InstagramAuthError("rejected")),
      }),
    );

    await expect(service.sync("store-1")).rejects.toThrow(InstagramAuthError);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ state: "EXPIRED" }),
      }),
    );
  });

  it("keeps a seller's own caption when Instagram's changes", async () => {
    const update = jest.fn();
    const service = build({
      instagramAccount: {
        findFirst: jest.fn().mockResolvedValue({
          id: "account-1",
          accessTokenEncrypted: new SecretCipherService().encrypt("token"),
          state: "CONNECTED",
          expiresAt: null,
          stateMessage: null,
          createdAt: new Date(),
        }),
        update: jest.fn(),
      },
      storeContentPost: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: "post-1",
            externalId: "media-1",
            caption: "The seller's own words",
            sourceCaption: "an older Instagram caption",
            images: [{ id: "image-1" }],
          },
        ]),
        create: jest.fn(),
        update,
      },
    });

    const result = await service.sync("store-1");

    expect(result.updated).toBe(1);
    // Only Instagram's copy is refreshed; the seller's rewrite is untouched.
    expect(update).toHaveBeenCalledWith({
      where: { id: "post-1" },
      data: { sourceCaption: "New ajrak stoles are here" },
    });
  });
});

/**
 * Importing the seller's Instagram profile.
 *
 * What these protect: the seller's own shop name, bio and logo are never
 * written over; a field Meta withheld is reported as withheld rather than
 * invented or quietly blanked; nothing reaches a public page until the seller
 * says so; and the photo that is stored is our own copy, never Meta's
 * expiring CDN link.
 */
describe("InstagramService — profile import", () => {
  const previous = process.env.CREDENTIAL_ENCRYPTION_KEY;
  beforeEach(() => {
    process.env.CREDENTIAL_ENCRYPTION_KEY = KEY;
    jest.clearAllMocks();
  });
  afterAll(() => {
    process.env.CREDENTIAL_ENCRYPTION_KEY = previous;
  });

  function profilePrisma(existing: Record<string, unknown> | null = null) {
    const upsert = jest.fn((args: { create: object; update: object }) => ({
      username: "sanathreadworks",
      name: null,
      accountType: null,
      biography: null,
      pictureUrl: null,
      followersCount: null,
      followsCount: null,
      mediaCount: null,
      unavailableFields: [],
      useBiography: false,
      usePicture: false,
      syncedAt: new Date("2026-12-22T00:00:00.000Z"),
      ...args.create,
      ...args.update,
    }));
    const storeUpdate = jest.fn();
    return {
      prisma: {
        instagramAccount: {
          findFirst: jest.fn().mockResolvedValue(connectedAccount()),
          update: jest.fn(),
        },
        storeInstagramProfile: {
          findUnique: jest.fn().mockResolvedValue(existing),
          upsert,
          update: jest.fn((args: { data: object }) => ({
            ...profile(),
            pictureUrl: "https://api.local/uploads/a.jpg",
            syncedAt: new Date("2026-12-22T00:00:00.000Z"),
            useBiography: false,
            usePicture: false,
            ...args.data,
          })),
        },
        store: { update: storeUpdate },
      },
      upsert,
      storeUpdate,
    };
  }

  it("stores our own copy of the photo, never Instagram's CDN link", async () => {
    const { prisma, upsert } = profilePrisma();
    const service = build(prisma);

    const result = await service.syncProfile("store-1");

    expect(storage.upload).toHaveBeenCalledWith(
      "store-1",
      expect.anything(),
      "image/jpeg",
      "instagram-profile",
    );
    const written = upsert.mock.calls[0]?.[0].create as {
      pictureUrl: string;
      pictureKey: string;
    };
    expect(written.pictureUrl).toBe("https://api.local/uploads/a.jpg");
    expect(written.pictureUrl).not.toContain("cdninstagram.com");
    expect(result.pictureUrl).not.toContain("cdninstagram.com");
  });

  it("never writes the seller's own store name, bio or logo", async () => {
    const { prisma, storeUpdate } = profilePrisma();
    const service = build(prisma);

    await service.syncProfile("store-1");

    expect(storeUpdate).not.toHaveBeenCalled();
  });

  it("imports nothing as visible: both choices start off", async () => {
    const { prisma, upsert } = profilePrisma();
    const service = build(prisma);

    await service.syncProfile("store-1");

    const written = upsert.mock.calls[0]?.[0].create as {
      useBiography: boolean;
      usePicture: boolean;
    };
    expect(written.useBiography).toBe(false);
    expect(written.usePicture).toBe(false);
  });

  it("records a field Meta withheld rather than inventing one", async () => {
    const { prisma, upsert } = profilePrisma();
    const service = build(
      prisma,
      fakeProvider({
        fetchProfile: jest
          .fn()
          .mockResolvedValue(
            profile({ biography: null, unavailableFields: ["biography"] }),
          ),
      } as never),
    );

    const result = await service.syncProfile("store-1");

    expect(result.biography).toBeNull();
    const written = upsert.mock.calls[0]?.[0].create as {
      unavailableFields: string[];
    };
    expect(written.unavailableFields).toContain("biography");
  });

  it("reports an unmirrorable photo as unavailable, and still syncs", async () => {
    const { prisma, upsert } = profilePrisma();
    const service = build(
      prisma,
      fakeProvider({
        downloadMedia: jest
          .fn()
          .mockRejectedValue(new Error("Unexpected media host.")),
      } as never),
    );

    const result = await service.syncProfile("store-1");

    expect(result.username).toBe("sanathreadworks");
    const written = upsert.mock.calls[0]?.[0].create as {
      pictureUrl: string | null;
      unavailableFields: string[];
    };
    expect(written.pictureUrl).toBeNull();
    expect(written.unavailableFields).toContain("profile_picture_url");
  });

  it("keeps the last good photo when a later sync cannot fetch one", async () => {
    const { prisma, upsert } = profilePrisma({
      biography: "Hand-block ajrak from Hala.",
      pictureUrl: "https://api.local/uploads/old.jpg",
      pictureKey: "instagram-profile/store-1/old.jpg",
      useBiography: true,
      usePicture: true,
    });
    const service = build(
      prisma,
      fakeProvider({
        downloadMedia: jest.fn().mockRejectedValue(new Error("gone")),
      } as never),
    );

    await service.syncProfile("store-1");

    const written = upsert.mock.calls[0]?.[0].update as {
      pictureUrl: string;
      usePicture: boolean;
    };
    expect(written.pictureUrl).toBe("https://api.local/uploads/old.jpg");
    expect(written.usePicture).toBe(true);
  });

  it("turns a choice off when the field it showed has gone away", async () => {
    const { prisma, upsert } = profilePrisma({
      biography: "Hand-block ajrak from Hala.",
      pictureUrl: "https://api.local/uploads/old.jpg",
      useBiography: true,
      usePicture: true,
    });
    const service = build(
      prisma,
      fakeProvider({
        fetchProfile: jest
          .fn()
          .mockResolvedValue(
            profile({ biography: null, unavailableFields: ["biography"] }),
          ),
      } as never),
    );

    await service.syncProfile("store-1");

    const written = upsert.mock.calls[0]?.[0].update as {
      useBiography: boolean;
    };
    expect(written.useBiography).toBe(false);
  });

  it("refuses to opt into a bio Instagram never returned", async () => {
    const { prisma } = profilePrisma({
      biography: null,
      pictureUrl: "https://api.local/uploads/old.jpg",
      useBiography: false,
      usePicture: false,
    });
    const service = build(prisma);

    await expect(
      service.setProfilePreferences("store-1", { useBiography: true }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.storeInstagramProfile.update).not.toHaveBeenCalled();
  });

  it("refuses a preference change before anything has been imported", async () => {
    const { prisma } = profilePrisma(null);
    const service = build(prisma);

    await expect(
      service.setProfilePreferences("store-1", { usePicture: true }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("records an opt-in the seller is entitled to make", async () => {
    const { prisma } = profilePrisma({
      biography: "Hand-block ajrak from Hala.",
      pictureUrl: "https://api.local/uploads/old.jpg",
      useBiography: false,
      usePicture: false,
    });
    const service = build(prisma);

    const result = await service.setProfilePreferences("store-1", {
      useBiography: true,
    });

    expect(prisma.storeInstagramProfile.update).toHaveBeenCalledWith({
      where: { storeId: "store-1" },
      data: { useBiography: true, usePicture: false },
    });
    expect(result.useBiography).toBe(true);
  });

  it("marks the connection expired when Meta rejects the profile read", async () => {
    const { prisma } = profilePrisma();
    const service = build(
      prisma,
      fakeProvider({
        fetchProfile: jest
          .fn()
          .mockRejectedValue(new InstagramAuthError("rejected")),
      } as never),
    );

    await expect(service.syncProfile("store-1")).rejects.toBeInstanceOf(
      InstagramAuthError,
    );
    expect(prisma.instagramAccount.update).toHaveBeenCalledWith({
      where: { id: "account-1" },
      data: expect.objectContaining({ state: "EXPIRED" }),
    });
  });

  it("keeps the imported profile when the account is disconnected", async () => {
    const prisma = {
      instagramAccount: { deleteMany: jest.fn() },
      instagramOAuthState: { deleteMany: jest.fn() },
      storeInstagramProfile: { deleteMany: jest.fn(), delete: jest.fn() },
    };
    const service = build(prisma);

    await service.disconnect("store-1");

    // The seller curated this, exactly as they curated their content library.
    expect(prisma.storeInstagramProfile.deleteMany).not.toHaveBeenCalled();
    expect(prisma.storeInstagramProfile.delete).not.toHaveBeenCalled();
  });

  it("reports the connection and the import together, with nothing imported yet", async () => {
    const service = build({
      instagramAccount: {
        findFirst: jest.fn().mockResolvedValue({
          ...connectedAccount(),
          username: "sanathreadworks",
        }),
      },
      storeInstagramProfile: { findUnique: jest.fn().mockResolvedValue(null) },
    });

    const state = await service.getProfileState("store-1");

    expect(state.connection.status).toBe("CONNECTED");
    expect(state.profile).toBeNull();
  });
});
