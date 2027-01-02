import type {
  FreeFireLikesOrderResult,
  LookupErrorCode,
  LookupProviderDiagnostics,
  ProviderStatusType,
} from '../types/krypton.ts';
import { apiUrl } from './api.ts';

export type AccountCheckStage =
  | 'idle'
  | 'initializing'
  | 'connecting'
  | 'fetching'
  | 'aggregating'
  | 'validating'
  | 'processing'
  | 'completed'
  | 'error';

export interface CheckProgressState {
  stage: AccountCheckStage;
  percent: number;
}

export function isStaleRequest(requestId: number, activeRequestId: number): boolean {
  return requestId !== activeRequestId;
}

const VALID_PROGRESS_STAGES = new Set<AccountCheckStage>([
  'initializing',
  'connecting',
  'fetching',
  'aggregating',
  'validating',
  'processing',
]);

export function mapStageToMinPercent(stage: AccountCheckStage): number {
  switch (stage) {
    case 'initializing':
      return 10;
    case 'connecting':
      return 25;
    case 'fetching':
      return 50;
    case 'aggregating':
      return 74;
    case 'validating':
      return 90;
    case 'processing':
      return 85;
    case 'completed':
      return 100;
    case 'idle':
    case 'error':
    default:
      return 0;
  }
}

interface StreamAccountCheckOptions<TProfile = unknown> {
  endpoint: string;
  body: Record<string, unknown>;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number;
  onProgress: (state: CheckProgressState) => void;
  onPartial?: (profile: TProfile, meta?: { isInitial?: boolean; confidenceScore?: number }) => void;
}

interface StreamAccountCheckResult<TProfile> {
  ok: boolean;
  status: number;
  profile?: TProfile;
  error?: string;
  errorCode?: LookupErrorCode;
  providerStatus?: ProviderStatusType;
  providerDiagnostics?: LookupProviderDiagnostics;
  featureDisabled?: boolean;
  featureId?: string;
  alertTitle?: string;
  alertMessage?: string;
  aborted?: boolean;
}

type NdjsonEvent<TProfile> =
  | {
      type: 'progress';
      stage?: AccountCheckStage;
      percent?: number;
    }
  | {
      type: 'partial';
      stage?: AccountCheckStage;
      percent?: number;
      isInitial?: boolean;
      confidenceScore?: number;
      profile: TProfile;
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
  signal,
  timeoutMs = 35000,
  onProgress,
  onPartial,
}: StreamAccountCheckOptions<TProfile>): Promise<StreamAccountCheckResult<TProfile>> {
  let currentStage: AccountCheckStage = 'initializing';
  let currentPercent = mapStageToMinPercent('initializing');
  let timedOut = false;

  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timeoutTimer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const cleanup = () => {
    clearTimeout(timeoutTimer);
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  };

  const publish = (stage: AccountCheckStage, percent: number) => {
    if (signal?.aborted && !timedOut) return;
    currentStage = stage;
    const ceiling = stage === 'completed' ? 100 : 95;
    currentPercent =
      stage === 'error'
        ? Math.max(0, Math.min(99, Math.round(percent)))
        : Math.max(0, Math.min(ceiling, Math.round(percent)));
    onProgress({ stage: currentStage, percent: currentPercent });
  };

  publish('initializing', currentPercent);

  try {
    const res = await fetch(apiUrl(endpoint), {
      method: 'POST',
      credentials: 'include',
      signal: controller.signal,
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
        featureDisabled?: boolean;
        featureId?: string;
        alertTitle?: string;
        alertMessage?: string;
      } | null = null;
      try {
        parsed = rawText
          ? (JSON.parse(rawText) as {
              profile?: TProfile;
              error?: string;
              errorCode?: LookupErrorCode;
              providerStatus?: ProviderStatusType;
              providerDiagnostics?: LookupProviderDiagnostics;
              featureDisabled?: boolean;
              featureId?: string;
              alertTitle?: string;
              alertMessage?: string;
            })
          : null;
      } catch {
        parsed = null;
      }

      cleanup();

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
        featureDisabled: parsed?.featureDisabled,
        featureId: parsed?.featureId,
        alertTitle: parsed?.alertTitle,
        alertMessage: parsed?.alertMessage,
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
          event.stage && VALID_PROGRESS_STAGES.has(event.stage)
            ? event.stage
            : currentStage;
        const stageFloor = mapStageToMinPercent(nextStage);
        const rawPercent =
          typeof event.percent === 'number' ? event.percent : Math.max(currentPercent, stageFloor);
        const clamped = Math.min(95, Math.max(currentPercent, stageFloor, rawPercent));
        publish(nextStage, clamped);
      } else if (event.type === 'partial' && event.profile) {
        const rawPercent =
          typeof event.percent === 'number'
            ? event.percent
            : Math.max(currentPercent, mapStageToMinPercent('aggregating'));
        publish('aggregating', Math.min(95, Math.max(currentPercent, rawPercent)));
        if (onPartial && !(signal?.aborted && !timedOut)) {
          onPartial(event.profile, {
            isInitial: event.isInitial,
            confidenceScore: event.confidenceScore,
          });
        }
      } else if (event.type === 'result' && event.profile) {
        cleanup();
        publish('completed', 100);
        finalResult = {
          ok: true,
          status: 200,
          profile: event.profile,
          providerStatus: event.providerStatus,
          providerDiagnostics: event.providerDiagnostics,
        };
      } else if (event.type === 'error') {
        cleanup();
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

    cleanup();

    if (finalResult) {
      return finalResult;
    }

    publish('error', currentPercent);
    return {
      ok: false,
      status: res.status || 500,
    };
  } catch (err) {
    const isAbort = (err as { name?: string })?.name === 'AbortError';
    cleanup();
    if (isAbort && !timedOut) {
      return {
        ok: false,
        status: 0,
        aborted: true,
      };
    }
    publish('error', currentPercent);
    if (timedOut) {
      return {
        ok: false,
        status: 504,
        errorCode: 'TIMEOUT',
        error: 'انتهت مهلة انتظار استجابة الخادم (Timeout). يرجى المحاولة مجدداً.',
      };
    }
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
  featureDisabled?: boolean;
  featureId?: string;
  alertTitle?: string;
  alertMessage?: string;
  aborted?: boolean;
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
  signal,
  timeoutMs = 45000,
  onProgress,
}: {
  body: Record<string, unknown>;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number;
  onProgress: (state: CheckProgressState) => void;
}): Promise<StreamLikesOrderResult> {
  let currentStage: AccountCheckStage = 'connecting';
  let currentPercent = 14;
  let finished = false;
  let timedOut = false;
  let tickTimer: ReturnType<typeof setInterval> | null = null;

  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timeoutTimer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const stopTicker = () => {
    if (tickTimer !== null) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  };

  const cleanup = () => {
    stopTicker();
    clearTimeout(timeoutTimer);
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
    finished = true;
  };

  const publish = (stage: AccountCheckStage, percent: number) => {
    if (signal?.aborted && !timedOut) return;
    currentStage = stage;
    currentPercent = Math.max(0, Math.min(100, Math.round(percent)));
    onProgress({ stage: currentStage, percent: currentPercent });
  };

  publish('connecting', 14);

  tickTimer = setInterval(() => {
    if (finished || controller.signal.aborted) return;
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
      signal: controller.signal,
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
        featureDisabled?: boolean;
        featureId?: string;
        alertTitle?: string;
        alertMessage?: string;
      } | null = null;
      try {
        parsed = rawText
          ? (JSON.parse(rawText) as {
              result?: FreeFireLikesOrderResult;
              error?: string;
              retryAfterSec?: number;
              featureDisabled?: boolean;
              featureId?: string;
              alertTitle?: string;
              alertMessage?: string;
            })
          : null;
      } catch {
        parsed = null;
      }

      cleanup();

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
        featureDisabled: parsed?.featureDisabled,
        featureId: parsed?.featureId,
        alertTitle: parsed?.alertTitle,
        alertMessage: parsed?.alertMessage,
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
        cleanup();
        publish('completed', 100);
        finalResult = {
          ok: true,
          status: 200,
          result: event.result,
        };
      } else if (event.type === 'error') {
        cleanup();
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

    cleanup();

    if (finalResult) return finalResult;
    publish('error', currentPercent);
    return { ok: false, status: res.status || 500 };
  } catch (err) {
    const isAbort = (err as { name?: string })?.name === 'AbortError';
    cleanup();
    if (isAbort && !timedOut) {
      return { ok: false, status: 0, aborted: true };
    }
    publish('error', currentPercent);
    if (timedOut) {
      return {
        ok: false,
        status: 504,
        error: 'انتهت مهلة تنفيذ طلب الإعجابات (Timeout). يرجى المحاولة مجدداً.',
      };
    }
    return { ok: false, status: 0 };
  }
}
