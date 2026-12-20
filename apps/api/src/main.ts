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
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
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
