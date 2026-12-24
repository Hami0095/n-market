import { MetaGraphInstagramProvider } from "./meta-graph-instagram.provider";
import {
  InstagramAuthError,
  InstagramProviderError,
} from "./instagram-provider.interface";

/**
 * The Meta boundary, for profile reads.
 *
 * Under Unified Login the token belongs to a business integration system user,
 * so `/me` is that system user and says nothing about Instagram. Every read
 * has to resolve the Instagram account first and address it by id — getting
 * that wrong is the difference between a working sync and an empty one.
 *
 * The image checks are here as well, because a profile photo is fetched from
 * the same CDN as post media and through the same guarded path.
 */
describe("MetaGraphInstagramProvider — profile", () => {
  const previous = { ...process.env };
  let fetchMock: jest.Mock;

  beforeEach(() => {
    process.env.META_APP_ID = "app-id";
    process.env.META_APP_SECRET = "app-secret";
    process.env.META_LOGIN_CONFIG_ID = "config-id";
    process.env.META_REDIRECT_URI = "https://api.test/v1/instagram/callback";
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterAll(() => {
    process.env = previous;
  });

  function jsonResponse(body: unknown, ok = true, status = 200) {
    return {
      ok,
      status,
      headers: new Headers({ "content-type": "application/json" }),
      text: async () => JSON.stringify(body),
    };
  }

  /** The `fields` parameter of the nth Graph call. */
  function fieldsOf(call: number) {
    const url = fetchMock.mock.calls[call]?.[0] as URL;
    return url.searchParams.get("fields");
  }

  /** One account, as /me/assigned_instagram_accounts reports it. */
  function accountResponse() {
    return jsonResponse({
      data: [{ id: "ig-account-1", username: "sanathreadworks" }],
    });
  }

  it("addresses the Instagram account by id, never /me", async () => {
    fetchMock
      .mockResolvedValueOnce(accountResponse())
      .mockResolvedValueOnce(
        jsonResponse({ id: "ig-account-1", username: "sanathreadworks" }),
      );
    const provider = new MetaGraphInstagramProvider();

    await provider.fetchProfile("token");

    const lookup = fetchMock.mock.calls[0]?.[0] as URL;
    const read = fetchMock.mock.calls[1]?.[0] as URL;
    expect(lookup.pathname).toContain("/me/assigned_instagram_accounts");
    expect(read.pathname).toMatch(/\/ig-account-1$/);
    // `/me` is the system user under Unified Login and has no profile.
    expect(read.pathname).not.toMatch(/\/me$/);
  });

  it("asks for the fields Meta documents on the IG User node", async () => {
    fetchMock
      .mockResolvedValueOnce(accountResponse())
      .mockResolvedValueOnce(
        jsonResponse({ id: "ig-account-1", username: "sanathreadworks" }),
      );
    const provider = new MetaGraphInstagramProvider();

    await provider.fetchProfile("token");

    expect(fieldsOf(1)?.split(",")).toEqual([
      "id",
      "username",
      "name",
      "biography",
      "profile_picture_url",
      "followers_count",
      "follows_count",
      "media_count",
    ]);
    // Not on this node at all, so asking for it would reject the request.
    expect(fieldsOf(1)).not.toContain("account_type");
  });

  it("reads the bio in the same request, now that Meta documents it here", async () => {
    fetchMock.mockResolvedValueOnce(accountResponse()).mockResolvedValueOnce(
      jsonResponse({
        id: "ig-account-1",
        username: "sanathreadworks",
        name: "Sana Thread Works",
        biography: "  Ajrak, by hand. ",
        profile_picture_url: "https://scontent.cdninstagram.com/v/pic.jpg",
        followers_count: 4210,
      }),
    );
    const provider = new MetaGraphInstagramProvider();

    const profile = await provider.fetchProfile("token");

    expect(profile).toMatchObject({
      instagramUserId: "ig-account-1",
      username: "sanathreadworks",
      name: "Sana Thread Works",
      biography: "Ajrak, by hand.",
      followersCount: 4210,
    });
    // Two calls, not three: the bio no longer needs one of its own.
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("names the fields Meta withheld rather than inventing them", async () => {
    fetchMock
      .mockResolvedValueOnce(accountResponse())
      .mockResolvedValueOnce(
        jsonResponse({ id: "ig-account-1", username: "sanathreadworks" }),
      );
    const provider = new MetaGraphInstagramProvider();

    const profile = await provider.fetchProfile("token");

    expect(profile.biography).toBeNull();
    expect(profile.followsCount).toBeNull();
    expect(profile.unavailableFields).toEqual(
      expect.arrayContaining(["biography", "follows_count", "media_count"]),
    );
  });

  it("reports account_type as absent without claiming Meta withheld it", async () => {
    fetchMock
      .mockResolvedValueOnce(accountResponse())
      .mockResolvedValueOnce(
        jsonResponse({ id: "ig-account-1", username: "sanathreadworks" }),
      );
    const provider = new MetaGraphInstagramProvider();

    const profile = await provider.fetchProfile("token");

    expect(profile.accountType).toBeNull();
    // It does not exist on the node, so it is not a field Meta refused.
    expect(profile.unavailableFields).not.toContain("account_type");
  });

  it("says so plainly when the seller shared no Instagram account", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: [] }));
    const provider = new MetaGraphInstagramProvider();

    await expect(provider.fetchProfile("token")).rejects.toBeInstanceOf(
      InstagramProviderError,
    );
  });

  it("proves it holds the app secret without ever sending it", async () => {
    fetchMock
      .mockResolvedValueOnce(accountResponse())
      .mockResolvedValueOnce(
        jsonResponse({ id: "ig-account-1", username: "sanathreadworks" }),
      );
    const provider = new MetaGraphInstagramProvider();

    await provider.fetchProfile("token");

    const url = fetchMock.mock.calls[0]?.[0] as URL;
    expect(url.searchParams.get("appsecret_proof")).toMatch(/^[0-9a-f]{64}$/);
    expect(url.toString()).not.toContain("app-secret");
  });

  it("never puts the access token in a message it logs or throws", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ error: { message: "bad" } }, false, 500),
    );
    const provider = new MetaGraphInstagramProvider();

    const error = await provider
      .fetchProfile("IGQVJ-secret-token")
      .catch((caught: Error) => caught);

    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).not.toContain("IGQVJ-secret-token");
  });

  it("sends no scope, because the configuration carries the permissions", () => {
    const provider = new MetaGraphInstagramProvider();

    const url = new URL(provider.buildAuthorizationUrl("state-123"));

    expect(url.origin + url.pathname).toBe(
      "https://www.facebook.com/dialog/oauth",
    );
    expect(url.searchParams.get("config_id")).toBe("config-id");
    expect(url.searchParams.get("client_id")).toBe("app-id");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("state")).toBe("state-123");
    expect(url.searchParams.get("scope")).toBeNull();
  });

  it("is not configured without a login configuration", () => {
    delete process.env.META_LOGIN_CONFIG_ID;

    expect(new MetaGraphInstagramProvider().configured).toBe(false);
  });

  it("asks the seller to reconnect rather than renewing behind their back", () => {
    const provider = new MetaGraphInstagramProvider();

    expect(() => provider.refreshToken()).toThrow(InstagramAuthError);
  });
});

describe("MetaGraphInstagramProvider — response shapes", () => {
  const previous = { ...process.env };
  let fetchMock: jest.Mock;

  beforeEach(() => {
    process.env.META_APP_ID = "app-id";
    process.env.META_APP_SECRET = "app-secret";
    process.env.META_LOGIN_CONFIG_ID = "config-id";
    process.env.META_REDIRECT_URI = "https://api.test/v1/instagram/callback";
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterAll(() => {
    process.env = previous;
  });

  function jsonResponse(body: unknown) {
    return {
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      text: async () => JSON.stringify(body),
    };
  }

  /** The account lookup, which legitimately returns a wrapped collection. */
  function accountResponse() {
    return jsonResponse({
      data: [{ id: "ig-account-1", username: "sanathreadworks" }],
      paging: { cursors: { before: "a", after: "b" } },
    });
  }

  it("reads a profile Meta wrapped in a data array", async () => {
    fetchMock.mockResolvedValueOnce(accountResponse()).mockResolvedValueOnce(
      jsonResponse({
        data: [
          { id: "ig-account-1", username: "sanathreadworks", name: "Sana" },
        ],
      }),
    );
    const provider = new MetaGraphInstagramProvider();

    const profile = await provider.fetchProfile("token");

    expect(profile.instagramUserId).toBe("ig-account-1");
    expect(profile.username).toBe("sanathreadworks");
    expect(profile.name).toBe("Sana");
  });

  it("reads a profile Meta sent flat", async () => {
    fetchMock
      .mockResolvedValueOnce(accountResponse())
      .mockResolvedValueOnce(
        jsonResponse({ id: "ig-account-1", username: "sanathreadworks" }),
      );
    const provider = new MetaGraphInstagramProvider();

    const profile = await provider.fetchProfile("token");

    expect(profile.instagramUserId).toBe("ig-account-1");
  });

  it("does not flatten a media list that holds a single post", async () => {
    fetchMock.mockResolvedValueOnce(accountResponse()).mockResolvedValueOnce(
      jsonResponse({
        data: [
          {
            id: "media-1",
            media_type: "IMAGE",
            media_url: "https://scontent.cdninstagram.com/v/one.jpg",
            permalink: "https://instagram.com/p/abc",
            timestamp: "2026-12-17T07:30:00+0000",
          },
        ],
      }),
    );
    const provider = new MetaGraphInstagramProvider();

    const { media } = await provider.fetchMedia("token", 10);

    expect(media).toHaveLength(1);
    expect(media[0]?.id).toBe("media-1");
  });

  it("brings posts in without captions when Meta refuses that field", async () => {
    fetchMock
      .mockResolvedValueOnce(accountResponse())
      // The page carrying `caption` is rejected...
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        headers: new Headers({ "content-type": "application/json" }),
        text: async () =>
          JSON.stringify({ error: { message: "nonexisting field" } }),
      })
      // ...and the retry without it succeeds.
      .mockResolvedValueOnce(
        jsonResponse({
          data: [
            {
              id: "media-1",
              media_type: "IMAGE",
              media_url: "https://scontent.cdninstagram.com/v/one.jpg",
              permalink: "https://instagram.com/p/abc",
              timestamp: "2026-12-17T07:30:00+0000",
            },
          ],
        }),
      );
    const provider = new MetaGraphInstagramProvider();

    const { media, skipped } = await provider.fetchMedia("token", 10);

    // The posts still arrive — an empty library would be far worse.
    expect(media).toHaveLength(1);
    expect(media[0]?.caption).toBeNull();
    // And the seller is told why they have no captions.
    expect(skipped.some((entry) => entry.reason.includes("captions"))).toBe(
      true,
    );
    const retried = fetchMock.mock.calls[2]?.[0] as URL;
    expect(retried.searchParams.get("fields")).not.toContain("caption");
  });
});

describe("MetaGraphInstagramProvider — fetching an image", () => {
  let fetchMock: jest.Mock;

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  function imageResponse(contentType: string, bytes: number) {
    return {
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": contentType }),
      arrayBuffer: async () => new ArrayBuffer(bytes),
    };
  }

  it("refuses a host that is not Instagram's own CDN", async () => {
    const provider = new MetaGraphInstagramProvider();

    await expect(
      provider.downloadMedia("https://evil.test/pic.jpg"),
    ).rejects.toBeInstanceOf(InstagramProviderError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses plain http even on the right host", async () => {
    const provider = new MetaGraphInstagramProvider();

    await expect(
      provider.downloadMedia("http://scontent.cdninstagram.com/v/pic.jpg"),
    ).rejects.toBeInstanceOf(InstagramProviderError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a response that is not a JPEG, PNG or WebP", async () => {
    fetchMock.mockResolvedValue(imageResponse("text/html", 100));
    const provider = new MetaGraphInstagramProvider();

    await expect(
      provider.downloadMedia("https://scontent.cdninstagram.com/v/pic.jpg"),
    ).rejects.toBeInstanceOf(InstagramProviderError);
  });

  it("refuses an image over the size ceiling", async () => {
    fetchMock.mockResolvedValue(
      imageResponse("image/jpeg", 5 * 1024 * 1024 + 1),
    );
    const provider = new MetaGraphInstagramProvider();

    await expect(
      provider.downloadMedia("https://scontent.cdninstagram.com/v/pic.jpg"),
    ).rejects.toBeInstanceOf(InstagramProviderError);
  });

  it("refuses an empty response", async () => {
    fetchMock.mockResolvedValue(imageResponse("image/jpeg", 0));
    const provider = new MetaGraphInstagramProvider();

    await expect(
      provider.downloadMedia("https://scontent.cdninstagram.com/v/pic.jpg"),
    ).rejects.toBeInstanceOf(InstagramProviderError);
  });

  it("accepts a well-formed image from the expected CDN", async () => {
    fetchMock.mockResolvedValue(imageResponse("image/jpeg", 2048));
    const provider = new MetaGraphInstagramProvider();

    const file = await provider.downloadMedia(
      "https://scontent.cdninstagram.com/v/pic.jpg",
    );

    expect(file.contentType).toBe("image/jpeg");
    expect(file.bytes.byteLength).toBe(2048);
  });
});
