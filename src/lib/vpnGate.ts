export type VpnGateStatus = 'checking' | 'allowed' | 'blocked' | 'banned';

export interface VpnStrikeMeta {
  action?: string;
  strikes: number;
  maxStrikes: number;
  warning?: boolean;
  banned?: boolean;
  banReason?: string | null;
  bannedAt?: string | null;
  deduplicated?: boolean;
}

export interface PendingVpnWarning {
  strikes: number;
  maxStrikes: number;
  lastStrikeAt?: string | null;
  lastStrikeReason?: string | null;
}

export interface VpnAccessCheckResponse {
  ok?: boolean;
  allowed?: boolean;
  blocked?: boolean;
  banned?: boolean;
  adminExempt?: boolean;
  verified?: boolean;
  trustLevel?: 'verified' | 'unconfirmed' | 'blocked';
  reason?: string;
  detail?: string;
  description?: string;
  title?: string;
  message?: string;
  errorCode?: string;
  ipMasked?: string;
  banReason?: string | null;
  bannedAt?: string | null;
  vpnStrikes?: number;
  maxStrikes?: number;
  vpnStrike?: VpnStrikeMeta | null;
  vpnWarning?: PendingVpnWarning | null;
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
  banned?: boolean;
  banReason?: string | null;
  bannedAt?: string | null;
  vpnStrike?: VpnStrikeMeta | null;
  vpnWarning?: PendingVpnWarning | null;
}

const VPN_BLOCKED_EVENT = 'krypton:vpn-blocked';
const ACCOUNT_BANNED_EVENT = 'krypton:account-banned';

type VpnBlockedDetail = {
  reason?: string;
  detail?: string;
  ipMasked?: string;
  vpnStrike?: VpnStrikeMeta | null;
};

type AccountBannedDetail = {
  banReason?: string | null;
  bannedAt?: string | null;
  vpnStrikes?: number;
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

export function notifyAccountBanned(detail?: AccountBannedDetail): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent<AccountBannedDetail>(ACCOUNT_BANNED_EVENT, {
        detail: detail || {},
      })
    );
  } catch {
    // ignore event errors
  }
}

export function subscribeAccountBanned(
  listener: (detail: AccountBannedDetail) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const custom = event as CustomEvent<AccountBannedDetail>;
    listener(custom.detail || {});
  };
  window.addEventListener(ACCOUNT_BANNED_EVENT, handler);
  return () => window.removeEventListener(ACCOUNT_BANNED_EVENT, handler);
}

/**
 * Performs authoritative backend VPN/Proxy/Tor & account-ban verification.
 */
export async function checkBackendVpnAccess(opts?: {
  fresh?: boolean;
  timeoutMs?: number;
  authToken?: string | null;
}): Promise<VpnGateState> {
  const timeoutMs = opts?.timeoutMs ?? 6000;
  let response: Response | null = null;

  try {
    if (
      !opts?.fresh &&
      !opts?.authToken &&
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
        const headers: Record<string, string> = {
          Accept: 'application/json',
          'Cache-Control': 'no-cache',
        };
        if (opts?.authToken) {
          headers['Authorization'] = `Bearer ${opts.authToken}`;
        }
        response = await fetch('/api/security/access-check', {
          method: 'GET',
          cache: 'no-store',
          credentials: 'same-origin',
          headers,
          signal: controller.signal,
        });
      } finally {
        globalThis.clearTimeout(timer);
      }
    }
  } catch {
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
    (data?.banned === true || data?.errorCode === 'ACCOUNT_BANNED')
  ) {
    return {
      status: 'banned',
      banned: true,
      verified: true,
      trustLevel: 'blocked',
      banReason: data.banReason || null,
      bannedAt: data.bannedAt || null,
    };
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
      vpnStrike: data.vpnStrike || null,
    };
  }

  if (data?.banned === true) {
    return {
      status: 'banned',
      banned: true,
      verified: true,
      trustLevel: 'blocked',
      banReason: data.banReason || null,
      bannedAt: data.bannedAt || null,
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
      vpnStrike: data.vpnStrike || null,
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
    vpnWarning: data.vpnWarning || null,
    recheckAfterMs:
      typeof data.recheckAfterMs === 'number' && data.recheckAfterMs > 0
        ? data.recheckAfterMs
        : isVerified
        ? 300_000
        : 15_000,
  };
}
