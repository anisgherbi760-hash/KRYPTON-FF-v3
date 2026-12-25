import { Play } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

const MOBILE_INTRO_VIDEO_SRC = '/assets/aistudio/krypton-intro.mp4';
const DESKTOP_INTRO_VIDEO_SRC = '/assets/aistudio/krypton-intro-desktop.mp4';
const FALLBACK_INTRO_VIDEO_SRC = '/assets/aistudio/Krypton_logo_reveal_animation_1d7df2b2_813b6628.mp4';
const STATIC_FALLBACK_IMAGE_SRC = '/assets/aistudio/krypton-intro-poster.webp';
const FADE_DURATION_MS = 600;
const INITIAL_LOAD_TIMEOUT_MS = 9000;
const MAX_INTRO_DURATION_MS = 16000;
const BLOCKED_AUTOPLAY_GRACE_MS = 4500;
const DESKTOP_MEDIA_QUERY = '(min-width: 640px) and (orientation: landscape)';

function getInitialIsDesktop(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
}

interface WelcomeGateProps {
  onEnterPlatform: () => void;
}

export function WelcomeGate({ onEnterPlatform }: WelcomeGateProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const finishedRef = useRef(false);
  const hasPlayedFrameRef = useRef(false);
  const fallbackStepRef = useRef(0);
  const blockedTimerRef = useRef<number | null>(null);
  const stallTimerRef = useRef<number | null>(null);
  const lastProgressAtRef = useRef<number>(Date.now());
  const lastTimeRef = useRef<number>(0);

  const [isDesktop, setIsDesktop] = useState<boolean>(getInitialIsDesktop);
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
    if (stallTimerRef.current !== null) {
      window.clearTimeout(stallTimerRef.current);
      stallTimerRef.current = null;
    }
  }, []);

  const finishIntro = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearTimers();
    setFadingOut(true);
    window.setTimeout(() => {
      onEnterPlatform();
    }, FADE_DURATION_MS);
  }, [clearTimers, onEnterPlatform]);

  const enforceSilentInlineAttrs = useCallback((el: HTMLVideoElement) => {
    // React does not reliably write the HTML `muted` attribute during hydration,
    // which Android Chrome and iOS Safari inspect before permitting autoplay.
    el.muted = true;
    el.defaultMuted = true;
    el.volume = 0;
    el.playsInline = true;
    el.loop = false;
    el.setAttribute('muted', '');
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');
    el.setAttribute('autoplay', '');
    el.setAttribute('fetchpriority', 'high');
    el.removeAttribute('loop');
  }, []);

  const attemptPlay = useCallback(
    (el: HTMLVideoElement | null, fromUserGesture = false) => {
      if (!el || finishedRef.current) return;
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

            // Do not abort while still buffering; wait for loadeddata/canplay retries
            if (errName === 'NotAllowedError' && (el.readyState >= 2 || fromUserGesture)) {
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
    [enforceSilentInlineAttrs, finishIntro]
  );

  // Switch between desktop 16:9 and phone 9:16 video only when crossing the orientation threshold
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia(DESKTOP_MEDIA_QUERY);
    const handleChange = (e: MediaQueryListEvent) => {
      if (finishedRef.current) return;
      setIsDesktop(e.matches);
      if (fallbackStepRef.current === 0) {
        setVideoSrc(e.matches ? DESKTOP_INTRO_VIDEO_SRC : MOBILE_INTRO_VIDEO_SRC);
      }
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, []);

  // Strictly lock scrolling, touch drag, wheel, and keyboard navigation while intro plays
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
    const blockedKeys = new Set([
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      ' ',
      'Spacebar',
      'PageUp',
      'PageDown',
      'Home',
      'End',
    ]);
    const preventScrollKey = (e: KeyboardEvent) => {
      if (blockedKeys.has(e.key)) {
        e.preventDefault();
      }
    };

    window.addEventListener('touchmove', preventMove, { passive: false });
    window.addEventListener('wheel', preventMove, { passive: false });
    window.addEventListener('keydown', preventScrollKey, { passive: false });

    const video = videoRef.current;
    if (video) {
      enforceSilentInlineAttrs(video);
      attemptPlay(video);
    }

    // Retry playback when the browser tab becomes visible again
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !finishedRef.current) {
        attemptPlay(videoRef.current);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    // Bail out only if no frame renders within the initial buffering window
    stallTimerRef.current = window.setTimeout(() => {
      if (!hasPlayedFrameRef.current && !finishedRef.current) {
        finishIntro();
      }
    }, INITIAL_LOAD_TIMEOUT_MS);

    // Hard safety net so the user can never remain stuck on the intro screen
    const maxTimer = window.setTimeout(() => {
      finishIntro();
    }, MAX_INTRO_DURATION_MS);

    // Watchdog in case playback stalls mid-stream on an unstable mobile network
    const watchdog = window.setInterval(() => {
      if (finishedRef.current) return;
      const el = videoRef.current;
      if (!el || !hasPlayedFrameRef.current) return;
      if (el.ended) {
        finishIntro();
        return;
      }
      if (!el.paused && el.currentTime === lastTimeRef.current) {
        if (Date.now() - lastProgressAtRef.current > 3500) {
          finishIntro();
        }
      }
    }, 800);

    return () => {
      clearTimers();
      window.clearTimeout(maxTimer);
      window.clearInterval(watchdog);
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
  }, [attemptPlay, clearTimers, enforceSilentInlineAttrs, finishIntro]);

  // Reload and play automatically whenever the video source changes
  const initialSrcRef = useRef(videoSrc);
  useEffect(() => {
    if (videoSrc === initialSrcRef.current) return;
    initialSrcRef.current = videoSrc;
    const video = videoRef.current;
    if (!video) return;
    enforceSilentInlineAttrs(video);
    video.load();
    attemptPlay(video);
  }, [attemptPlay, enforceSilentInlineAttrs, videoSrc]);

  const markFrameReady = useCallback(() => {
    if (!hasPlayedFrameRef.current) {
      hasPlayedFrameRef.current = true;
      setHasFrame(true);
      if (stallTimerRef.current !== null) {
        window.clearTimeout(stallTimerRef.current);
        stallTimerRef.current = null;
      }
    }
  }, []);

  const handleVideoError = () => {
    if (fallbackStepRef.current === 0 && videoSrc === DESKTOP_INTRO_VIDEO_SRC) {
      fallbackStepRef.current = 1;
      setVideoSrc(MOBILE_INTRO_VIDEO_SRC);
      return;
    }
    if (fallbackStepRef.current <= 1 && videoSrc !== FALLBACK_INTRO_VIDEO_SRC) {
      fallbackStepRef.current = 2;
      setVideoSrc(FALLBACK_INTRO_VIDEO_SRC);
      return;
    }
    finishIntro();
  };

  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.currentTime > 0.02 || el.readyState >= 2) {
      markFrameReady();
    }
    if (el.currentTime !== lastTimeRef.current) {
      lastTimeRef.current = el.currentTime;
      lastProgressAtRef.current = Date.now();
    }
    // Some Android Chrome builds pause on the final frame without dispatching `ended`
    if (Number.isFinite(el.duration) && el.duration > 1 && el.currentTime >= el.duration - 0.1) {
      finishIntro();
    }
  };

  const handleManualStart = () => {
    attemptPlay(videoRef.current, true);
  };

  // Match object-fit to the active video orientation so phones and computers both fill cleanly
  const isPortraitFallbackOnDesktop = isDesktop && videoSrc !== DESKTOP_INTRO_VIDEO_SRC;
  const videoFitClass = isPortraitFallbackOnDesktop ? 'object-contain' : 'object-cover';

  return (
    <div
      aria-label="KRYPTON FF Intro"
      className={`fixed inset-0 z-[100] h-[100dvh] w-screen overflow-hidden overscroll-none touch-none select-none bg-[#05080E] transition-opacity ease-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{ transitionDuration: `${FADE_DURATION_MS}ms` }}
    >
      {/* Static visual backdrop while video loads or if playback cannot start */}
      <img
        src={STATIC_FALLBACK_IMAGE_SRC}
        alt=""
        aria-hidden="true"
        fetchPriority="high"
        decoding="async"
        className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover object-center opacity-50"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-b from-[#05080E]/80 via-[#05080E]/70 to-[#05080E]/90"
      />

      {/* Minimal loading spinner shown only before the first frame paints */}
      {!hasFrame && !autoplayBlocked && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-3"
        >
          <div className="h-10 w-10 rounded-full border-2 border-[#00E5FF]/25 border-t-[#00FF87] animate-spin" />
          <span className="font-display text-xs tracking-[0.22em] text-[#CBD5E1]/90">
            KRYPTON FF
          </span>
        </div>
      )}

      {/* Single silent H.264 MP4 video surface matched to device orientation */}
      <video
        ref={videoRef}
        src={videoSrc}
        poster={STATIC_FALLBACK_IMAGE_SRC}
        autoPlay
        muted
        playsInline
        preload="auto"
        {...({ fetchpriority: 'high' } as Record<string, string>)}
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
        onCanPlayThrough={() => attemptPlay(videoRef.current)}
        onPlaying={() => {
          markFrameReady();
          setAutoplayBlocked(false);
          lastProgressAtRef.current = Date.now();
        }}
        onTimeUpdate={handleTimeUpdate}
        onEnded={finishIntro}
        onError={handleVideoError}
        className={`pointer-events-none relative z-10 block h-full w-full select-none object-center transition-opacity duration-300 ${videoFitClass} ${
          hasFrame ? 'opacity-100 bg-[#05080E]' : 'opacity-0'
        }`}
      />

      {/* Minimal tap-to-play overlay shown only if device policy strictly blocks muted autoplay */}
      {autoplayBlocked && !fadingOut && (
        <button
          type="button"
          onClick={handleManualStart}
          aria-label="Play intro video"
          className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-black/35 cursor-pointer"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full border border-[#00E5FF]/60 bg-[#05080E]/80 text-[#00FF87] shadow-[0_0_28px_rgba(0,229,255,0.45)]">
            <Play className="h-7 w-7 translate-x-0.5 fill-current" />
          </span>
        </button>
      )}
    </div>
  );
}
