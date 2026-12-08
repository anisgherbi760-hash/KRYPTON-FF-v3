import type { IncomingMessage, ServerResponse } from 'http';
import { createApp } from '../server.ts';

let appPromise: ReturnType<typeof createApp> | null = null;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  appPromise ??= createApp({ enableFrontend: false });
  const app = await appPromise;
  (app as unknown as (a: IncomingMessage, b: ServerResponse) => void)(req, res);
}
