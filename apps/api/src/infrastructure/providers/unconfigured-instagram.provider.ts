import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import type {
  InstagramProfile,
  InstagramProvider,
  InstagramRemoteMedia,
  InstagramTokenGrant,
} from "./instagram-provider.interface";

const REASON =
  "Instagram is not configured on this server. Set META_APP_ID, " +
  "META_APP_SECRET, META_LOGIN_CONFIG_ID, META_REDIRECT_URI and " +
  "CREDENTIAL_ENCRYPTION_KEY to enable it.";

/**
 * What stands in when the server has no Meta app credentials.
 *
 * It fails every call loudly. It deliberately does not pretend a connection
 * exists, return sample posts, or report success: a seller who sees "connected"
 * without a real connection will trust a storefront that is not being updated.
 */
@Injectable()
export class UnconfiguredInstagramProvider implements InstagramProvider {
  readonly configured = false;

  buildAuthorizationUrl(): string {
    throw new ServiceUnavailableException(REASON);
  }

  exchangeCode(): Promise<InstagramTokenGrant> {
    throw new ServiceUnavailableException(REASON);
  }

  refreshToken(): Promise<InstagramTokenGrant> {
    throw new ServiceUnavailableException(REASON);
  }

  fetchProfile(): Promise<InstagramProfile> {
    throw new ServiceUnavailableException(REASON);
  }

  fetchMedia(): Promise<{
    media: InstagramRemoteMedia[];
    skipped: Array<{ externalId: string; reason: string }>;
  }> {
    throw new ServiceUnavailableException(REASON);
  }

  downloadMedia(): Promise<{ bytes: Uint8Array; contentType: string }> {
    throw new ServiceUnavailableException(REASON);
  }
}
