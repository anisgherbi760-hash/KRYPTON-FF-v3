export const COPY_ALLOWED_SELECTOR =
  'input, textarea, select, option, [contenteditable="true"], [contenteditable=""], code, pre, [data-allow-copy="true"], .allow-copy, [data-copy-btn="true"]';

export const PROTECTED_MEDIA_SELECTOR =
  'img, canvas, [data-protect-media="true"], .krypton-protect-media, .krypton-no-select';

export function isCopyAllowedTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== 'function') {
    return false;
  }
  const el = target as Element;
  return Boolean(el.closest(COPY_ALLOWED_SELECTOR));
}

export function isProtectedMediaTarget(target: EventTarget | null): boolean {
  if (!target) return false;
  if (typeof HTMLImageElement !== 'undefined' && target instanceof HTMLImageElement) {
    return true;
  }
  if (typeof HTMLCanvasElement !== 'undefined' && target instanceof HTMLCanvasElement) {
    return true;
  }
  if (typeof (target as Element).closest === 'function') {
    return Boolean((target as Element).closest(PROTECTED_MEDIA_SELECTOR));
  }
  return false;
}

/**
 * Client-side deterrence layer for images and branded UI showcase panels.
 * Note: Client-side right-click/drag/selection controls are deterrence measures only
 * and cannot prevent browser DevTools or OS-level screenshots.
 */
export function installCopyProtection(): () => void {
  if (typeof document === 'undefined') {
    return () => {};
  }

  const onContextMenu = (e: MouseEvent) => {
    if (isCopyAllowedTarget(e.target)) return;
    if (isProtectedMediaTarget(e.target)) {
      e.preventDefault();
    }
  };

  const onDragStart = (e: DragEvent) => {
    if (isCopyAllowedTarget(e.target)) return;
    if (isProtectedMediaTarget(e.target)) {
      e.preventDefault();
    }
  };

  document.addEventListener('contextmenu', onContextMenu, true);
  document.addEventListener('dragstart', onDragStart, true);

  return () => {
    document.removeEventListener('contextmenu', onContextMenu, true);
    document.removeEventListener('dragstart', onDragStart, true);
  };
}
