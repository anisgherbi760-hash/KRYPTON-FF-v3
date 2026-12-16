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
    }
  | {
      type: 'error';
      status?: number;
      error?: string;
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

  // Initial real connection state (before network response arrives; never hits 100%)
  publish('connecting', 12);

  // Subtle asymptotic ticker strictly capped below the next stage so 100% never shows early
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

    // Non-streaming JSON response (e.g. validation error, maintenance, rate limit, or reverse proxy JSON)
    if (!contentType.includes('application/x-ndjson') || !res.body) {
      const rawText = await res.text();
      let parsed: { profile?: TProfile; error?: string } | null = null;
      try {
        parsed = rawText ? (JSON.parse(rawText) as { profile?: TProfile; error?: string }) : null;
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
        };
      }

      publish('error', currentPercent);
      return {
        ok: false,
        status: res.status,
        error: parsed?.error,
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
        };
      } else if (event.type === 'error') {
        stopTicker();
        finished = true;
        publish('error', currentPercent);
        finalResult = {
          ok: false,
          status: typeof event.status === 'number' ? event.status : 500,
          error: event.error,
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
