export interface EmailProvider {
  send(
    to: string,
    template: string,
    payload: Record<string, unknown>,
  ): Promise<{ providerReference: string }>;
}
