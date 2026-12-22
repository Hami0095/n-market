import type {
  AddressSummary,
  ApiHealth,
  AuthResult,
  PublicStorefront,
  SellerStore,
  UserSummary,
} from "@marketplace/types";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export class ApiClient {
  constructor(private readonly baseUrl: string) {}

  async request<T>(
    path: string,
    init: RequestInit = {},
    retryUnauthorized = true,
  ): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      credentials: "include",
      headers: {
        ...(init.body && !(init.body instanceof FormData)
          ? { "content-type": "application/json" }
          : {}),
        ...init.headers,
      },
    });
    if (
      response.status === 401 &&
      retryUnauthorized &&
      ![
        "/auth/login",
        "/auth/register",
        "/auth/refresh",
        "/auth/logout",
      ].includes(path)
    ) {
      const refreshed = await fetch(`${this.baseUrl}/auth/refresh`, {
        method: "POST",
        credentials: "include",
      });
      if (refreshed.ok) return this.request<T>(path, init, false);
    }
    const text = await response.text();
    let payload: unknown;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = undefined;
      }
    }
    if (!response.ok) {
      const message =
        typeof payload === "object" &&
        payload !== null &&
        "message" in payload &&
        typeof payload.message === "string"
          ? payload.message
          : "The request could not be completed.";
      throw new ApiError(response.status, message);
    }
    return payload as T;
  }

  async health(): Promise<ApiHealth> {
    return this.request<ApiHealth>("/health");
  }

  register(input: unknown): Promise<AuthResult> {
    return this.request("/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  login(input: unknown): Promise<AuthResult> {
    return this.request("/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  googleAuth(token: string): Promise<AuthResult> {
    return this.request("/auth/google", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  }

  me(): Promise<UserSummary> {
    return this.request("/users/me");
  }

  logout(): Promise<{ success: true }> {
    return this.request("/auth/logout", { method: "POST" });
  }

  addresses(): Promise<AddressSummary[]> {
    return this.request("/users/me/addresses");
  }

  sellerMe(): Promise<{ store: SellerStore }> {
    return this.request("/seller/me");
  }

  onboardSeller(input: unknown): Promise<{ store: SellerStore }> {
    return this.request("/seller/onboarding", {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  updateSellerStore(input: unknown): Promise<{ store: SellerStore }> {
    return this.request("/seller/store", {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  }

  uploadStoreLogo(file: File): Promise<{ store: SellerStore }> {
    const body = new FormData();
    body.append("file", file);
    return this.request("/seller/store/logo", { method: "POST", body });
  }

  uploadStoreCover(file: File): Promise<{ store: SellerStore }> {
    const body = new FormData();
    body.append("file", file);
    return this.request("/seller/store/cover", { method: "POST", body });
  }

  publicStore(slug: string): Promise<PublicStorefront> {
    return this.request(`/stores/${encodeURIComponent(slug)}`);
  }
}

export const apiClient = new ApiClient(
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/v1",
);
