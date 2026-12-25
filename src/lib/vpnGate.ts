export type VpnGateStatus = 'checking' | 'allowed' | 'blocked';

export interface VpnAccessCheckResponse {
  ok?: boolean;
  allowed?: boolean;
  blocked?: boolean;
  verified?: boolean;
  trustLevel?: 'verified' | 'unconfirmed' | 'blocked';
  reason?: string;
  detail?: string;
  description?: string;
  title?: string;
  message?: string;
  errorCode?: string;
  ipMasked?: string;
  recheckAfterMs?: number;
}

export interface VpnGateState {
  status: VpnGateStatus;
  reason?: string;
  detail?: string;
  ipMasked?: string;
  verified: boolean;
  trustLevel: 'verified' | 'unconfirmed' | 'blocked';
  recheckAfterMs?: number;
}

const VPN_BLOCKED_EVENT = 'krypton:vpn-blocked';

type VpnBlockedDetail = {
  reason?: string;
  detail?: string;
  ipMasked?: string;
};

declare global {
  interface Window {
    __KRYPTON_ACCESS_PROMISE__?: Promise<Response> | null;
  }
}

export function notifyVpnBlocked(detail?: VpnBlockedDetail): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent<VpnBlockedDetail>(VPN_BLOCKED_EVENT, {
        detail: detail || {},
      })
    );
  } catch {
    // ignore event errors
  }
}

export function subscribeVpnBlocked(
  listener: (detail: VpnBlockedDetail) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const custom = event as CustomEvent<VpnBlockedDetail>;
    listener(custom.detail || {});
  };
  window.addEventListener(VPN_BLOCKED_EVENT, handler);
  return () => window.removeEventListener(VPN_BLOCKED_EVENT, handler);
}

/**
 * Performs authoritative backend VPN/Proxy/Tor access verification.
 * Uses the early in-flight request started in index.html on first boot
 * so verification finishes in parallel with JavaScript bundle loading.
 */
export async function checkBackendVpnAccess(opts?: {
  fresh?: boolean;
  timeoutMs?: number;
}): Promise<VpnGateState> {
  const timeoutMs = opts?.timeoutMs ?? 6000;
  let response: Response | null = null;

  try {
    if (
      !opts?.fresh &&
      typeof window !== 'undefined' &&
      window.__KRYPTON_ACCESS_PROMISE__
    ) {
      const earlyPromise = window.__KRYPTON_ACCESS_PROMISE__;
      window.__KRYPTON_ACCESS_PROMISE__ = null;
      response = await Promise.race([
        earlyPromise,
        new Promise<never>((_, reject) =>
          window.setTimeout(() => reject(new Error('vpn-check-timeout')), timeoutMs)
        ),
      ]);
    } else {
      const controller = new AbortController();
      const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
      try {
        response = await fetch('/api/security/access-check', {
          method: 'GET',
          cache: 'no-store',
          credentials: 'same-origin',
          headers: {
            Accept: 'application/json',
            'Cache-Control': 'no-cache',
          },
          signal: controller.signal,
        });
      } finally {
        globalThis.clearTimeout(timer);
      }
    }
  } catch {
    // Network unreachable or timed out: do NOT block legitimate users on unconfirmed errors,
    // and never treat them as permanently verified — schedule quick re-verification.
    return {
      status: 'allowed',
      verified: false,
      trustLevel: 'unconfirmed',
      reason: 'ERROR_FAIL_OPEN',
      recheckAfterMs: 15_000,
    };
  }

  let data: VpnAccessCheckResponse | null = null;
  try {
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('application/json')) {
      data = (await response.json()) as VpnAccessCheckResponse;
    }
  } catch {
    data = null;
  }

  if (
    response.status === 403 &&
    (data?.blocked === true || data?.errorCode === 'VPN_OR_PROXY_DETECTED')
  ) {
    return {
      status: 'blocked',
      verified: true,
      trustLevel: 'blocked',
      reason: data.reason || 'VPN',
      detail: data.detail || data.description,
      ipMasked: data.ipMasked,
    };
  }

  if (data?.blocked === true || data?.allowed === false) {
    return {
      status: 'blocked',
      verified: true,
      trustLevel: 'blocked',
      reason: data.reason || 'VPN',
      detail: data.detail || data.description,
      ipMasked: data.ipMasked,
    };
  }

  if (!response.ok || !data) {
    return {
      status: 'allowed',
      verified: false,
      trustLevel: 'unconfirmed',
      reason: 'ERROR_FAIL_OPEN',
      recheckAfterMs: 20_000,
    };
  }

  const isVerified = data.verified === true && data.trustLevel === 'verified';
  return {
    status: 'allowed',
    verified: isVerified,
    trustLevel: isVerified ? 'verified' : 'unconfirmed',
    reason: data.reason || 'ALLOWED',
    ipMasked: data.ipMasked,
    recheckAfterMs:
      typeof data.recheckAfterMs === 'number' && data.recheckAfterMs > 0
        ? data.recheckAfterMs
        : isVerified
        ? 300_000
        : 15_000,
  };
}
