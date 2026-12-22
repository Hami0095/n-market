import { MetaGraphInstagramProvider } from "./meta-graph-instagram.provider";
import { InstagramProviderError } from "./instagram-provider.interface";

/**
 * The Meta boundary, for profile reads.
 *
 * Two things are worth pinning down here. The field list sent to Graph must be
 * the one Meta documents for Instagram API with Instagram Login — asking for
 * anything else gets the whole request rejected, which would cost us the
 * username too. And `biography`, which Meta does **not** document for this
 * login type, must be asked for on its own and allowed to fail.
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

  it("asks only for the fields Meta documents for Instagram Login", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ id: "ig-1", username: "sanathreadworks" }),
      )
      .mockResolvedValueOnce(jsonResponse({}));
    const provider = new MetaGraphInstagramProvider();

    await provider.fetchProfile("token");

    expect(fieldsOf(0)?.split(",")).toEqual([
      "id",
      "username",
      "name",
      "account_type",
      "profile_picture_url",
      "followers_count",
      "follows_count",
      "media_count",
    ]);
    // Never alongside the rest: an unsupported field would 400 the lot.
    expect(fieldsOf(0)).not.toContain("biography");
    expect(fieldsOf(1)).toBe("biography");
  });

  it("returns every field Meta gave, and names the ones it did not", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          id: "ig-1",
          username: "sanathreadworks",
          name: "Sana Thread Works",
          account_type: "Business",
          profile_picture_url: "https://scontent.cdninstagram.com/v/pic.jpg",
          followers_count: 4210,
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ biography: "  Ajrak, by hand. " }));
    const provider = new MetaGraphInstagramProvider();

    const profile = await provider.fetchProfile("token");

    expect(profile).toMatchObject({
      instagramUserId: "ig-1",
      username: "sanathreadworks",
      name: "Sana Thread Works",
      accountType: "Business",
      biography: "Ajrak, by hand.",
      followersCount: 4210,
    });
    // Meta sent no counts for these two, so they are reported as withheld
    // rather than as zero.
    expect(profile.followsCount).toBeNull();
    expect(profile.mediaCount).toBeNull();
    expect(profile.unavailableFields).toEqual(
      expect.arrayContaining(["follows_count", "media_count"]),
    );
  });

  it("survives Meta refusing the bio, which it does not document here", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ id: "ig-1", username: "sanathreadworks" }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ error: { message: "nonexisting field" } }, false, 400),
      );
    const provider = new MetaGraphInstagramProvider();

    const profile = await provider.fetchProfile("token");

    expect(profile.username).toBe("sanathreadworks");
    expect(profile.biography).toBeNull();
    expect(profile.unavailableFields).toContain("biography");
  });

  it("treats an empty bio as no bio, not as an empty one", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ id: "ig-1", username: "sanathreadworks" }),
      )
      .mockResolvedValueOnce(jsonResponse({ biography: "   " }));
    const provider = new MetaGraphInstagramProvider();

    const profile = await provider.fetchProfile("token");

    expect(profile.biography).toBeNull();
    expect(profile.unavailableFields).toContain("biography");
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
});

/**
 * Meta's documented response shape versus the one these endpoints have
 * historically sent.
 *
 * The Instagram Login guide shows `GET /me` wrapped as `{"data":[{…}]}`; the
 * same endpoints have long answered with a flat object, and the documented
 * example is not valid JSON. Both are accepted for single-object calls. A
 * collection must not be unwrapped — a seller with exactly one post would
 * otherwise have their media list flattened into that post.
 */
describe("MetaGraphInstagramProvider — response shapes", () => {
  const previous = { ...process.env };
  let fetchMock: jest.Mock;

  beforeEach(() => {
    process.env.META_APP_ID = "app-id";
    process.env.META_APP_SECRET = "app-secret";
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

  it("reads a profile Meta wrapped in a data array", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          data: [{ id: "ig-1", username: "sanathreadworks", name: "Sana" }],
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ data: [{}] }));
    const provider = new MetaGraphInstagramProvider();

    const profile = await provider.fetchProfile("token");

    expect(profile.instagramUserId).toBe("ig-1");
    expect(profile.username).toBe("sanathreadworks");
    expect(profile.name).toBe("Sana");
  });

  it("reads a profile Meta sent flat", async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({ id: "ig-1", username: "sanathreadworks" }),
      )
      .mockResolvedValueOnce(jsonResponse({}));
    const provider = new MetaGraphInstagramProvider();

    const profile = await provider.fetchProfile("token");

    expect(profile.instagramUserId).toBe("ig-1");
  });

  it("does not flatten a media list that holds a single post", async () => {
    fetchMock.mockResolvedValueOnce(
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
