import { Play } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

const MOBILE_INTRO_VIDEO_SRC = '/assets/aistudio/krypton-intro.mp4';
const DESKTOP_INTRO_VIDEO_SRC = '/assets/aistudio/krypton-intro-desktop.mp4';
const FALLBACK_INTRO_VIDEO_SRC =
  '/assets/aistudio/Krypton_logo_reveal_animation_1d7df2b2_813b6628.mp4';
const STATIC_FALLBACK_IMAGE_SRC = '/assets/aistudio/krypton-intro-poster.webp';
const STATIC_FALLBACK_AVIF_SRC = '/assets/aistudio/krypton-intro-poster.avif';
const DESKTOP_FALLBACK_IMAGE_SRC =
  '/assets/aistudio/krypton-intro-poster-desktop.webp';
const DESKTOP_FALLBACK_AVIF_SRC =
  '/assets/aistudio/krypton-intro-poster-desktop.avif';

const FADE_DURATION_MS = 320;
const INITIAL_LOAD_TIMEOUT_MS = 5000;
const STALL_TIMEOUT_MS = 3500;
const MAX_INTRO_DURATION_MS = 11500;
const BLOCKED_AUTOPLAY_GRACE_MS = 3500;
const DESKTOP_MEDIA_QUERY = '(min-width: 640px) and (orientation: landscape)';

function getInitialIsDesktop(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isDataSaverEnabled(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return Boolean(conn?.saveData || conn?.effectiveType === 'slow-2g');
}

interface WelcomeGateProps {
  onEnterPlatform: () => void;
}

export function WelcomeGate({ onEnterPlatform }: WelcomeGateProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const finishedRef = useRef(false);
  const hasPlayedFrameRef = useRef(false);
  const fallbackStepRef = useRef(0);
  const retryCountRef = useRef(0);
  const blockedTimerRef = useRef<number | null>(null);
  const initialTimeoutRef = useRef<number | null>(null);
  const stallTimerRef = useRef<number | null>(null);
  const maxTimerRef = useRef<number | null>(null);
  const fadeTimerRef = useRef<number | null>(null);

  const [initialIsDesktop] = useState<boolean>(getInitialIsDesktop);
  const [skipVideo] = useState<boolean>(
    () => prefersReducedMotion() || isDataSaverEnabled()
  );
  const [hasBootPoster] = useState<boolean>(() =>
    typeof document !== 'undefined'
      ? Boolean(document.getElementById('krypton-boot-poster'))
      : false
  );
  // Lock initial video source so rotating a phone or resizing never aborts/restarts playback mid-intro
  const [videoSrc, setVideoSrc] = useState<string>(() =>
    getInitialIsDesktop() ? DESKTOP_INTRO_VIDEO_SRC : MOBILE_INTRO_VIDEO_SRC
  );
  const [fadingOut, setFadingOut] = useState(false);
  const [hasFrame, setHasFrame] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const clearTimers = useCallback(() => {
    if (blockedTimerRef.current !== null) {
      window.clearTimeout(blockedTimerRef.current);
      blockedTimerRef.current = null;
    }
    if (initialTimeoutRef.current !== null) {
      window.clearTimeout(initialTimeoutRef.current);
      initialTimeoutRef.current = null;
    }
    if (stallTimerRef.current !== null) {
      window.clearTimeout(stallTimerRef.current);
      stallTimerRef.current = null;
    }
    if (maxTimerRef.current !== null) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
  }, []);

  const finishIntro = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearTimers();
    setFadingOut(true);
    const bootPoster = document.getElementById('krypton-boot-poster');
    if (bootPoster) {
      bootPoster.style.opacity = '0';
    }
    fadeTimerRef.current = window.setTimeout(() => {
      document.getElementById('krypton-boot-poster')?.remove();
      onEnterPlatform();
    }, FADE_DURATION_MS);
  }, [clearTimers, onEnterPlatform]);

  const clearStallTimer = useCallback(() => {
    if (stallTimerRef.current !== null) {
      window.clearTimeout(stallTimerRef.current);
      stallTimerRef.current = null;
    }
  }, []);

  const scheduleStallTimeout = useCallback(() => {
    if (finishedRef.current || stallTimerRef.current !== null) return;
    stallTimerRef.current = window.setTimeout(() => {
      stallTimerRef.current = null;
      if (finishedRef.current) return;
      const el = videoRef.current;
      if (el && !el.paused && !el.ended && el.readyState >= 3) {
        return;
      }
      finishIntro();
    }, STALL_TIMEOUT_MS);
  }, [finishIntro]);

  const enforceSilentInlineAttrs = useCallback((el: HTMLVideoElement) => {
    el.muted = true;
    el.defaultMuted = true;
    el.volume = 0;
    el.playsInline = true;
    el.loop = false;
    el.setAttribute('muted', '');
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');
    el.setAttribute('autoplay', '');
    el.removeAttribute('loop');
  }, []);

  const attemptPlay = useCallback(
    (el: HTMLVideoElement | null, fromUserGesture = false) => {
      if (!el || finishedRef.current || skipVideo) return;
      enforceSilentInlineAttrs(el);

      if (!el.paused && !el.ended) {
        setAutoplayBlocked(false);
        return;
      }

      const playPromise = el.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (finishedRef.current) return;
            setAutoplayBlocked(false);
            if (blockedTimerRef.current !== null) {
              window.clearTimeout(blockedTimerRef.current);
              blockedTimerRef.current = null;
            }
          })
          .catch((err: unknown) => {
            if (finishedRef.current) return;
            const errName =
              err && typeof err === 'object' && 'name' in err
                ? String((err as { name?: unknown }).name)
                : '';

            if (
              errName === 'NotAllowedError' &&
              (el.readyState >= 2 || fromUserGesture)
            ) {
              setAutoplayBlocked(true);
              if (blockedTimerRef.current === null) {
                blockedTimerRef.current = window.setTimeout(() => {
                  finishIntro();
                }, BLOCKED_AUTOPLAY_GRACE_MS);
              }
            }
          });
      }
    },
    [enforceSilentInlineAttrs, finishIntro, skipVideo]
  );

  // Immediately skip animated intro for reduced-motion / data-saver users
  useEffect(() => {
    if (!skipVideo) return;
    const t = window.setTimeout(() => finishIntro(), 450);
    return () => window.clearTimeout(t);
  }, [finishIntro, skipVideo]);

  // Scroll lock, visibility resume, and single-shot load safety timers (zero setInterval polling)
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const savedScrollY = window.scrollY;

    const prevHtmlStyles = {
      overflow: html.style.overflow,
      overscrollBehavior: html.style.overscrollBehavior,
      touchAction: html.style.touchAction,
    };
    const prevBodyStyles = {
      overflow: body.style.overflow,
      overscrollBehavior: body.style.overscrollBehavior,
      touchAction: body.style.touchAction,
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      height: body.style.height,
    };

    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    html.style.touchAction = 'none';

    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
    body.style.touchAction = 'none';
    body.style.position = 'fixed';
    body.style.top = `-${savedScrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.height = '100%';

    const preventMove = (e: Event) => {
      e.preventDefault();
    };
    const preventScrollKey = (e: KeyboardEvent) => {
      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight' ||
        e.key === ' ' ||
        e.key === 'Spacebar' ||
        e.key === 'PageUp' ||
        e.key === 'PageDown'
      ) {
        e.preventDefault();
      }
    };

    window.addEventListener('touchmove', preventMove, { passive: false });
    window.addEventListener('wheel', preventMove, { passive: false });
    window.addEventListener('keydown', preventScrollKey, { passive: false });

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !finishedRef.current) {
        attemptPlay(videoRef.current);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    if (!skipVideo) {
      attemptPlay(videoRef.current);

      initialTimeoutRef.current = window.setTimeout(() => {
        initialTimeoutRef.current = null;
        if (!hasPlayedFrameRef.current && !finishedRef.current) {
          finishIntro();
        }
      }, INITIAL_LOAD_TIMEOUT_MS);

      maxTimerRef.current = window.setTimeout(() => {
        maxTimerRef.current = null;
        finishIntro();
      }, MAX_INTRO_DURATION_MS);
    }

    return () => {
      clearTimers();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('touchmove', preventMove);
      window.removeEventListener('wheel', preventMove);
      window.removeEventListener('keydown', preventScrollKey);

      html.style.overflow = prevHtmlStyles.overflow;
      html.style.overscrollBehavior = prevHtmlStyles.overscrollBehavior;
      html.style.touchAction = prevHtmlStyles.touchAction;

      body.style.overflow = prevBodyStyles.overflow;
      body.style.overscrollBehavior = prevBodyStyles.overscrollBehavior;
      body.style.touchAction = prevBodyStyles.touchAction;
      body.style.position = prevBodyStyles.position;
      body.style.top = prevBodyStyles.top;
      body.style.left = prevBodyStyles.left;
      body.style.right = prevBodyStyles.right;
      body.style.width = prevBodyStyles.width;
      body.style.height = prevBodyStyles.height;

      window.scrollTo(0, savedScrollY);
    };
  }, [attemptPlay, clearTimers, finishIntro, skipVideo]);

  const markFrameReady = useCallback(() => {
    clearStallTimer();
    if (!hasPlayedFrameRef.current) {
      hasPlayedFrameRef.current = true;
      setHasFrame(true);
      if (initialTimeoutRef.current !== null) {
        window.clearTimeout(initialTimeoutRef.current);
        initialTimeoutRef.current = null;
      }
    }
  }, [clearStallTimer]);

  const handleVideoError = useCallback(() => {
    if (finishedRef.current) return;
    clearStallTimer();
    if (fallbackStepRef.current === 0 && videoSrc === DESKTOP_INTRO_VIDEO_SRC) {
      fallbackStepRef.current = 1;
      retryCountRef.current += 1;
      setVideoSrc(MOBILE_INTRO_VIDEO_SRC);
      return;
    }
    if (
      fallbackStepRef.current <= 1 &&
      videoSrc !== FALLBACK_INTRO_VIDEO_SRC &&
      retryCountRef.current < 2
    ) {
      fallbackStepRef.current = 2;
      retryCountRef.current += 1;
      setVideoSrc(FALLBACK_INTRO_VIDEO_SRC);
      return;
    }
    finishIntro();
  }, [clearStallTimer, finishIntro, videoSrc]);

  const handleTimeUpdate = useCallback(() => {
    const el = videoRef.current;
    if (!el || finishedRef.current) return;
    if (el.currentTime > 0.02 || el.readyState >= 2) {
      markFrameReady();
    }
    if (
      Number.isFinite(el.duration) &&
      el.duration > 1 &&
      el.currentTime >= el.duration - 0.1
    ) {
      finishIntro();
    }
  }, [finishIntro, markFrameReady]);

  const handleManualStart = useCallback(() => {
    attemptPlay(videoRef.current, true);
  }, [attemptPlay]);

  const isPortraitFallbackOnDesktop =
    initialIsDesktop && videoSrc !== DESKTOP_INTRO_VIDEO_SRC;
  const videoFitClass = isPortraitFallbackOnDesktop
    ? 'object-contain'
    : 'object-cover';
  const posterSrc = initialIsDesktop
    ? DESKTOP_FALLBACK_IMAGE_SRC
    : STATIC_FALLBACK_IMAGE_SRC;

  return (
    <div
      aria-label="KRYPTON FF Intro"
      className={`fixed inset-0 z-[100] h-[100dvh] w-screen overflow-hidden overscroll-none select-none transition-opacity ease-out ${
        hasBootPoster && !hasFrame ? 'bg-transparent' : 'bg-[#05080E]'
      } ${fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}
      style={{ transitionDuration: `${FADE_DURATION_MS}ms` }}
    >
      {/* Reuse static #krypton-boot-poster when present so Chromium keeps early HTML LCP without duplicate image paint */}
      {!hasBootPoster && (
        <picture className="pointer-events-none absolute inset-0 z-0 block h-full w-full opacity-100">
          <source
            media={DESKTOP_MEDIA_QUERY}
            srcSet={DESKTOP_FALLBACK_AVIF_SRC}
            type="image/avif"
          />
          <source
            media={DESKTOP_MEDIA_QUERY}
            srcSet={DESKTOP_FALLBACK_IMAGE_SRC}
            type="image/webp"
          />
          <source srcSet={STATIC_FALLBACK_AVIF_SRC} type="image/avif" />
          <img
            src={STATIC_FALLBACK_IMAGE_SRC}
            alt="KRYPTON FF"
            fetchPriority="high"
            decoding="sync"
            width={initialIsDesktop ? 1280 : 540}
            height={initialIsDesktop ? 720 : 960}
            className="h-full w-full object-cover object-center opacity-100"
          />
        </picture>
      )}

      {/* Faststart progressive H.264 HD MP4 (720x1280 mobile / 1280x720 desktop) — starts immediately without artificial boot delay */}
      {!skipVideo && (
        <video
          ref={videoRef}
          src={videoSrc}
          poster={posterSrc}
          autoPlay
          muted
          playsInline
          preload="metadata"
          controls={false}
          draggable={false}
          disablePictureInPicture
          disableRemotePlayback
          onLoadedMetadata={() => attemptPlay(videoRef.current)}
          onLoadedData={() => {
            markFrameReady();
            attemptPlay(videoRef.current);
          }}
          onCanPlay={() => {
            markFrameReady();
            attemptPlay(videoRef.current);
          }}
          onCanPlayThrough={() => {
            clearStallTimer();
            attemptPlay(videoRef.current);
          }}
          onPlaying={() => {
            markFrameReady();
            setAutoplayBlocked(false);
          }}
          onWaiting={scheduleStallTimeout}
          onStalled={scheduleStallTimeout}
          onTimeUpdate={handleTimeUpdate}
          onEnded={finishIntro}
          onError={handleVideoError}
          className={`pointer-events-none relative z-10 block h-full w-full select-none object-center transition-opacity duration-200 ${videoFitClass} ${
            hasFrame ? 'opacity-100 bg-[#05080E]' : 'opacity-0'
          }`}
        />
      )}

      {/* Tap-to-play overlay shown only if device policy strictly blocks muted autoplay */}
      {autoplayBlocked && !fadingOut && !skipVideo && (
        <button
          type="button"
          onClick={handleManualStart}
          aria-label="Play intro video"
          className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-black/35 cursor-pointer"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full border border-[#00E5FF]/60 bg-[#05080E]/85 text-[#00FF87] shadow-[0_0_28px_rgba(0,229,255,0.45)]">
            <Play className="h-7 w-7 translate-x-0.5 fill-current" />
          </span>
        </button>
      )}
    </div>
  );
}
