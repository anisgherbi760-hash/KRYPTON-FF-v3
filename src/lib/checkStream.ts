import type {
  FreeFireLikesOrderResult,
  LookupErrorCode,
  LookupProviderDiagnostics,
  ProviderStatusType,
} from '../types/krypton.ts';
import { apiUrl } from './api.ts';

export type AccountCheckStage =
  | 'idle'
  | 'connecting'
  | 'fetching'
  | 'processing'
  | 'completed'
  | 'error';

export interface CheckProgressState {
  stage: AccountCheckStage;
  percent: number;
}

interface StreamAccountCheckOptions {
  endpoint: string;
  body: Record<string, unknown>;
  headers?: Record<string, string>;
  onProgress: (state: CheckProgressState) => void;
}

interface StreamAccountCheckResult<TProfile> {
  ok: boolean;
  status: number;
  profile?: TProfile;
  error?: string;
  errorCode?: LookupErrorCode;
  providerStatus?: ProviderStatusType;
  providerDiagnostics?: LookupProviderDiagnostics;
}

type NdjsonEvent<TProfile> =
  | {
      type: 'progress';
      stage?: AccountCheckStage;
      percent?: number;
    }
  | {
      type: 'result';
      stage?: 'completed';
      percent?: number;
      profile: TProfile;
      providerStatus?: ProviderStatusType;
      providerDiagnostics?: LookupProviderDiagnostics;
    }
  | {
      type: 'error';
      status?: number;
      error?: string;
      errorCode?: LookupErrorCode;
      providerStatus?: ProviderStatusType;
      providerDiagnostics?: LookupProviderDiagnostics;
    };

export async function streamAccountCheck<TProfile>({
  endpoint,
  body,
  headers = {},
  onProgress,
}: StreamAccountCheckOptions): Promise<StreamAccountCheckResult<TProfile>> {
  let currentStage: AccountCheckStage = 'connecting';
  let currentPercent = 12;
  let finished = false;
  let tickTimer: ReturnType<typeof setInterval> | null = null;

  const stopTicker = () => {
    if (tickTimer !== null) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  };

  const publish = (stage: AccountCheckStage, percent: number) => {
    currentStage = stage;
    currentPercent = Math.max(0, Math.min(100, Math.round(percent)));
    onProgress({ stage: currentStage, percent: currentPercent });
  };

  publish('connecting', 12);

  tickTimer = setInterval(() => {
    if (finished) return;
    if (currentStage === 'connecting' && currentPercent < 34) {
      publish('connecting', currentPercent + 3);
    } else if (currentStage === 'fetching' && currentPercent < 78) {
      publish('fetching', currentPercent + 2);
    } else if (currentStage === 'processing' && currentPercent < 94) {
      publish('processing', currentPercent + 2);
    }
  }, 160);

  try {
    const res = await fetch(apiUrl(endpoint), {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/x-ndjson, application/json',
        'x-krypton-progress': '1',
        ...headers,
      },
      body: JSON.stringify(body),
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();

    if (!contentType.includes('application/x-ndjson') || !res.body) {
      const rawText = await res.text();
      let parsed: {
        profile?: TProfile;
        error?: string;
        errorCode?: LookupErrorCode;
        providerStatus?: ProviderStatusType;
        providerDiagnostics?: LookupProviderDiagnostics;
      } | null = null;
      try {
        parsed = rawText
          ? (JSON.parse(rawText) as {
              profile?: TProfile;
              error?: string;
              errorCode?: LookupErrorCode;
              providerStatus?: ProviderStatusType;
              providerDiagnostics?: LookupProviderDiagnostics;
            })
          : null;
      } catch {
        parsed = null;
      }

      stopTicker();
      finished = true;

      if (res.ok && parsed?.profile) {
        publish('completed', 100);
        return {
          ok: true,
          status: res.status,
          profile: parsed.profile,
          providerStatus: parsed.providerStatus,
          providerDiagnostics: parsed.providerDiagnostics,
        };
      }

      publish('error', currentPercent);
      return {
        ok: false,
        status: res.status,
        error: parsed?.error,
        errorCode: parsed?.errorCode,
        providerStatus: parsed?.providerStatus,
        providerDiagnostics: parsed?.providerDiagnostics,
      };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalResult: StreamAccountCheckResult<TProfile> | null = null;

    const processLine = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      let event: NdjsonEvent<TProfile> | null = null;
      try {
        event = JSON.parse(trimmed) as NdjsonEvent<TProfile>;
      } catch {
        return;
      }
      if (!event || typeof event !== 'object') return;

      if (event.type === 'progress') {
        const nextStage: AccountCheckStage =
          event.stage === 'connecting' ||
          event.stage === 'fetching' ||
          event.stage === 'processing'
            ? event.stage
            : currentStage;
        const rawPercent = typeof event.percent === 'number' ? event.percent : currentPercent;
        const clamped = Math.min(95, Math.max(currentPercent, rawPercent));
        publish(nextStage, clamped);
      } else if (event.type === 'result' && event.profile) {
        stopTicker();
        finished = true;
        publish('completed', 100);
        finalResult = {
          ok: true,
          status: 200,
          profile: event.profile,
          providerStatus: event.providerStatus,
          providerDiagnostics: event.providerDiagnostics,
        };
      } else if (event.type === 'error') {
        stopTicker();
        finished = true;
        publish('error', currentPercent);
        finalResult = {
          ok: false,
          status: typeof event.status === 'number' ? event.status : 500,
          error: event.error,
          errorCode: event.errorCode,
          providerStatus: event.providerStatus,
          providerDiagnostics: event.providerDiagnostics,
        };
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        processLine(line);
      }
    }

    const tail = buffer + decoder.decode();
    if (tail.trim()) {
      for (const line of tail.split('\n')) {
        processLine(line);
      }
    }

    stopTicker();
    finished = true;

    if (finalResult) {
      return finalResult;
    }

    publish('error', currentPercent);
    return {
      ok: false,
      status: res.status || 500,
    };
  } catch {
    stopTicker();
    finished = true;
    publish('error', currentPercent);
    return {
      ok: false,
      status: 0,
    };
  }
}

export interface StreamLikesOrderResult {
  ok: boolean;
  status: number;
  result?: FreeFireLikesOrderResult;
  error?: string;
  retryAfterSec?: number;
}

type LikesNdjsonEvent =
  | {
      type: 'progress';
      stage?: AccountCheckStage;
      percent?: number;
    }
  | {
      type: 'result';
      stage?: 'completed';
      percent?: number;
      result: FreeFireLikesOrderResult;
    }
  | {
      type: 'error';
      status?: number;
      error?: string;
      retryAfterSec?: number;
    };

export async function streamFreeFireLikesOrder({
  body,
  headers = {},
  onProgress,
}: {
  body: Record<string, unknown>;
  headers?: Record<string, string>;
  onProgress: (state: CheckProgressState) => void;
}): Promise<StreamLikesOrderResult> {
  let currentStage: AccountCheckStage = 'connecting';
  let currentPercent = 14;
  let finished = false;
  let tickTimer: ReturnType<typeof setInterval> | null = null;

  const stopTicker = () => {
    if (tickTimer !== null) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  };

  const publish = (stage: AccountCheckStage, percent: number) => {
    currentStage = stage;
    currentPercent = Math.max(0, Math.min(100, Math.round(percent)));
    onProgress({ stage: currentStage, percent: currentPercent });
  };

  publish('connecting', 14);

  tickTimer = setInterval(() => {
    if (finished) return;
    if (currentStage === 'connecting' && currentPercent < 38) {
      publish('connecting', currentPercent + 3);
    } else if (currentStage === 'fetching' && currentPercent < 72) {
      publish('fetching', currentPercent + 3);
    } else if (currentStage === 'processing' && currentPercent < 92) {
      publish('processing', currentPercent + 2);
    }
  }, 160);

  try {
    const res = await fetch(apiUrl('/api/freefire/likes'), {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/x-ndjson, application/json',
        'x-krypton-progress': '1',
        ...headers,
      },
      body: JSON.stringify(body),
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/x-ndjson') || !res.body) {
      const rawText = await res.text();
      let parsed: {
        result?: FreeFireLikesOrderResult;
        error?: string;
        retryAfterSec?: number;
      } | null = null;
      try {
        parsed = rawText
          ? (JSON.parse(rawText) as {
              result?: FreeFireLikesOrderResult;
              error?: string;
              retryAfterSec?: number;
            })
          : null;
      } catch {
        parsed = null;
      }

      stopTicker();
      finished = true;

      if (res.ok && parsed?.result) {
        publish('completed', 100);
        return {
          ok: true,
          status: res.status,
          result: parsed.result,
        };
      }

      publish('error', currentPercent);
      return {
        ok: false,
        status: res.status,
        error: parsed?.error,
        retryAfterSec: parsed?.retryAfterSec,
      };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalResult: StreamLikesOrderResult | null = null;

    const processLine = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      let event: LikesNdjsonEvent | null = null;
      try {
        event = JSON.parse(trimmed) as LikesNdjsonEvent;
      } catch {
        return;
      }
      if (!event || typeof event !== 'object') return;

      if (event.type === 'progress') {
        const nextStage: AccountCheckStage =
          event.stage === 'connecting' ||
          event.stage === 'fetching' ||
          event.stage === 'processing'
            ? event.stage
            : currentStage;
        const rawPercent = typeof event.percent === 'number' ? event.percent : currentPercent;
        publish(nextStage, Math.min(95, Math.max(currentPercent, rawPercent)));
      } else if (event.type === 'result' && event.result) {
        stopTicker();
        finished = true;
        publish('completed', 100);
        finalResult = {
          ok: true,
          status: 200,
          result: event.result,
        };
      } else if (event.type === 'error') {
        stopTicker();
        finished = true;
        publish('error', currentPercent);
        finalResult = {
          ok: false,
          status: typeof event.status === 'number' ? event.status : 500,
          error: event.error,
          retryAfterSec: event.retryAfterSec,
        };
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        processLine(line);
      }
    }

    const tail = buffer + decoder.decode();
    if (tail.trim()) {
      for (const line of tail.split('\n')) {
        processLine(line);
      }
    }

    stopTicker();
    finished = true;

    if (finalResult) return finalResult;
    publish('error', currentPercent);
    return { ok: false, status: res.status || 500 };
  } catch {
    stopTicker();
    finished = true;
    publish('error', currentPercent);
    return { ok: false, status: 0 };
  }
}
