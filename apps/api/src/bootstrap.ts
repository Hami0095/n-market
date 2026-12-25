import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import helmet from "helmet";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnvFile } from "node:process";
import { AppModule } from "./app.module";
import { usesLocalImageStorage } from "./infrastructure/providers/image-storage.config";

/**
 * Builds and configures the Nest application, without starting a listener.
 *
 * Two entry points share this: `main.ts`, which listens on a port for local
 * development and container hosts, and `api/index.ts`, which exports it as a
 * Vercel serverless handler. They must not configure the app differently --
 * CORS, helmet and the `/v1` prefix applied in one and not the other is how a
 * deployed API ends up behaving unlike the one that was tested.
 */
export async function createApp(): Promise<NestExpressApplication> {
  loadLocalEnvFile();

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // Keeps the unparsed body alongside the parsed one. Payment providers
    // sign the exact bytes they send, so a body that has been parsed and
    // re-serialised can never be verified — different key order or spacing is
    // a different signature. Without this, every webhook is unauthenticated
    // and must be refused.
    rawBody: true,
  });

  app.enableCors({
    origin: (process.env.CORS_ORIGIN ?? "").split(",").filter(Boolean),
    credentials: true,
  });
  app.use(helmet());

  // Only meaningful when images are written to local disk. On Vercel the
  // filesystem is read-only outside /tmp and nothing is ever stored here, so
  // serving this directory would advertise a path that always 404s.
  if (usesLocalImageStorage()) {
    app.useStaticAssets(resolve(process.cwd(), "uploads"), {
      prefix: "/uploads/",
    });
  }

  app.setGlobalPrefix("v1");
  return app;
}

/**
 * Local development reads configuration from a file; a deployed environment
 * provides it directly. `loadEnvFile` throws if the file is absent, hence the
 * existence check, and a serverless filesystem has no such file at all.
 */
function loadLocalEnvFile(): void {
  const envFile = [
    resolve(process.cwd(), ".env"),
    resolve(process.cwd(), "../../.env"),
  ].find((path) => existsSync(path));
  if (envFile) loadEnvFile(envFile);
}
