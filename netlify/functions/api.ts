import serverless from 'serverless-http';
import { createApp } from '../../server.ts';

type ServerlessHandler = ReturnType<typeof serverless>;

let cachedHandlerPromise: Promise<ServerlessHandler> | null = null;

async function getHandler(): Promise<ServerlessHandler> {
  if (!cachedHandlerPromise) {
    cachedHandlerPromise = createApp({ enableFrontend: false }).then((app) =>
      serverless(app, {
        binary: ['image/*', 'application/octet-stream'],
      })
    );
  }
  return cachedHandlerPromise;
}

interface NetlifyEvent {
  path?: string;
  rawUrl?: string;
  headers?: Record<string, string | undefined>;
  [key: string]: unknown;
}

export const handler = async (
  event: NetlifyEvent,
  context: Record<string, unknown>
) => {
  // Ensure Express always receives /api/... even when invoked via /.netlify/functions/api/:splat
  if (
    typeof event.path === 'string' &&
    event.path.startsWith('/.netlify/functions/api')
  ) {
    const suffix = event.path.slice('/.netlify/functions/api'.length);
    event.path = `/api${suffix || ''}`;
  } else if (event.path && !event.path.startsWith('/api')) {
    event.path = `/api${event.path.startsWith('/') ? '' : '/'}${event.path}`;
  }

  const fn = await getHandler();
  return fn(event, context);
};
