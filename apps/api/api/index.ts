import type { IncomingMessage, ServerResponse } from "node:http";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { createApp } from "../src/bootstrap";

/**
 * Vercel serverless entry point for the API.
 *
 * This file must not call `app.listen()`. Pointing Vercel at an entry that
 * starts a listener makes every request fail with FUNCTION_INVOCATION_FAILED:
 * the platform invokes an exported handler and never dials a port.
 *
 * `vercel.json` rewrites every path here, so the public surface is unchanged --
 * routes stay at /v1/... rather than moving under /api/.
 */
type Handler = (req: IncomingMessage, res: ServerResponse) => void;

/**
 * Held across invocations on purpose. A warm container reuses this app, and
 * with it the open Prisma connection pool; rebuilding per request would open a
 * new pool every time and exhaust the database's connection limit.
 *
 * The promise itself is cached, not the resolved app, so concurrent requests
 * arriving during a cold start all await one initialisation instead of racing
 * to build several.
 */
let cached: Promise<Handler> | null = null;

async function init(): Promise<Handler> {
  const app: NestExpressApplication = await createApp();
  // init(), never listen(): this wires the modules and runs lifecycle hooks,
  // leaving a configured Express instance to hand requests to.
  await app.init();
  return app.getHttpAdapter().getInstance() as unknown as Handler;
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
) {
  // A failed cold start must not be cached, or one transient fault -- an
  // unreachable database on the first request -- would be replayed to every
  // later request on this instance until it is recycled.
  if (!cached) {
    cached = init().catch((error: unknown) => {
      cached = null;
      throw error;
    });
  }
  (await cached)(req, res);
}
