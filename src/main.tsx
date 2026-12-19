import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

const CHUNK_RELOAD_KEY = 'krypton_chunk_reload_ts';
const CHUNK_RELOAD_COOLDOWN_MS = 20_000;

function isDynamicChunkError(text: string): boolean {
  return (
    text.includes('Failed to fetch dynamically imported module') ||
    text.includes('Importing a module script failed') ||
    text.includes('error loading dynamically imported module') ||
    text.includes('Loading chunk') ||
    text.includes('ChunkLoadError')
  );
}

function reloadOnceForStaleChunk(): void {
  try {
    const now = Date.now();
    const last = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
    if (last > 0 && now - last < CHUNK_RELOAD_COOLDOWN_MS) {
      return;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
  } catch {
    return;
  }

  const refresh = () => window.location.reload();
  if ('caches' in window) {
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('krypton-ff-'))
            .map((k) => caches.delete(k))
        )
      )
      .finally(refresh);
    return;
  }
  refresh();
}

// Vite's built-in preload error hook for stale hashed chunks after a new deploy
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  reloadOnceForStaleChunk();
});

window.addEventListener('error', (event) => {
  const message = String(event.message || event.error?.message || '');
  if (isDynamicChunkError(message)) {
    event.preventDefault();
    reloadOnceForStaleChunk();
  }
});

window.addEventListener('unhandledrejection', (event) => {
  const reason =
    event.reason instanceof Error
      ? event.reason.message
      : String(event.reason || '');
  if (isDynamicChunkError(reason)) {
    event.preventDefault();
    reloadOnceForStaleChunk();
  }
});

if (!import.meta.env.DEV && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        reg.update().catch(() => {});
      })
      .catch(() => {});
  });
}

document.addEventListener('contextmenu', (event) => {
  const target = event.target as HTMLElement | null;
  if (target?.tagName === 'IMG') {
    event.preventDefault();
  }
});

document.addEventListener('dragstart', (event) => {
  const target = event.target as HTMLElement | null;
  if (target?.tagName === 'IMG') {
    event.preventDefault();
  }
});

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
