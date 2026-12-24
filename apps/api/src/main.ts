import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import helmet from "helmet";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnvFile } from "node:process";
import { AppModule } from "./app.module";

async function bootstrap() {
  const envFile = [
    resolve(process.cwd(), ".env"),
    resolve(process.cwd(), "../../.env"),
  ].find((path) => existsSync(path));
  if (envFile) loadEnvFile(envFile);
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
  app.useStaticAssets(resolve(process.cwd(), "uploads"), {
    prefix: "/uploads/",
  });
  app.setGlobalPrefix("v1");
  await app.listen(Number(process.env.API_PORT ?? 3001));
}
bootstrap();
