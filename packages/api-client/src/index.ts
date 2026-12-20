import type { ApiHealth } from "@marketplace/types";

export class ApiClient {
  constructor(private readonly baseUrl: string) {}

  async health(): Promise<ApiHealth> {
    const response = await fetch(`${this.baseUrl}/health`);
    if (!response.ok)
      throw new Error(`API health check failed: ${response.status}`);
    return response.json();
  }
}
