import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import helmet from "helmet";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({
    origin: (process.env.CORS_ORIGIN ?? "").split(",").filter(Boolean),
    credentials: true,
  });
  app.use(helmet());
  app.setGlobalPrefix("v1");
  await app.listen(Number(process.env.API_PORT ?? 3001));
}
bootstrap();
