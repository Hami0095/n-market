import { createApp } from "./bootstrap";

/**
 * Port listener, for local development and any host that runs the container
 * image. The Vercel deployment does not use this file: it imports `createApp`
 * through `api/index.ts` and never listens on a port.
 */
async function bootstrap() {
  const app = await createApp();
  await app.listen(Number(process.env.API_PORT ?? 3001));
}
bootstrap();
