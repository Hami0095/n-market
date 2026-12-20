import type { EmailProvider } from "./email-provider.interface";

export class MockEmailProvider implements EmailProvider {
  async send(to: string, template: string, payload: Record<string, unknown>) {
    if (!to || !template)
      throw new Error("Mock email requires a recipient and template");
    void payload;
    return { providerReference: `mock-email-${Date.now()}` };
  }
}
