import { Play } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

const PRIMARY_INTRO_VIDEO_SRC = '/assets/aistudio/krypton-intro.mp4';
const FALLBACK_INTRO_VIDEO_SRC = '/assets/aistudio/Krypton_logo_reveal_animation_1d7df2b2_813b6628.mp4';
const FADE_DURATION_MS = 600;
const INITIAL_LOAD_TIMEOUT_MS = 9000;
const MAX_INTRO_DURATION_MS = 16000;
const BLOCKED_AUTOPLAY_GRACE_MS = 4500;

interface WelcomeGateProps {
  onEnterPlatform: () => void;
}

export function WelcomeGate({ onEnterPlatform }: WelcomeGateProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const finishedRef = useRef(false);
  const hasPlayedFrameRef = useRef(false);
  const usedFallbackRef = useRef(false);
  const blockedTimerRef = useRef<number | null>(null);
  const stallTimerRef = useRef<number | null>(null);
  const lastProgressAtRef = useRef<number>(Date.now());
  const lastTimeRef = useRef<number>(0);

  const [videoSrc, setVideoSrc] = useState(PRIMARY_INTRO_VIDEO_SRC);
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

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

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
      document.body.style.overflow = prevOverflow;
    };
  }, [attemptPlay, clearTimers, enforceSilentInlineAttrs, finishIntro]);

  // Reload and play automatically if switching to fallback MP4 source
  useEffect(() => {
    if (videoSrc === PRIMARY_INTRO_VIDEO_SRC) return;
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
    if (!usedFallbackRef.current && videoSrc === PRIMARY_INTRO_VIDEO_SRC) {
      usedFallbackRef.current = true;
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

  return (
    <div
      aria-label="KRYPTON FF Intro"
      className={`fixed inset-0 z-[100] h-[100dvh] w-full overflow-hidden bg-[#05080E] transition-opacity ease-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{ transitionDuration: `${FADE_DURATION_MS}ms` }}
    >
      {/* Minimal loading spinner shown only before the first frame paints */}
      {!hasFrame && !autoplayBlocked && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#05080E]"
        >
          <div className="h-10 w-10 rounded-full border-2 border-[#00E5FF]/20 border-t-[#00FF87] animate-spin" />
        </div>
      )}

      {/* Single silent H.264 MP4 video surface: zero dual-decoder contention on mobile */}
      <video
        ref={videoRef}
        src={videoSrc}
        autoPlay
        muted
        playsInline
        preload="auto"
        controls={false}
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
        className="relative z-10 block h-full w-full bg-[#05080E] object-cover sm:object-contain object-center"
      />

      {/* Minimal tap-to-play overlay shown only if device policy strictly blocks muted autoplay */}
      {autoplayBlocked && !fadingOut && (
        <button
          type="button"
          onClick={handleManualStart}
          aria-label="Play intro video"
          className="absolute inset-0 z-30 flex items-center justify-center bg-black/35 cursor-pointer"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full border border-[#00E5FF]/60 bg-[#05080E]/80 text-[#00FF87] shadow-[0_0_28px_rgba(0,229,255,0.45)]">
            <Play className="h-7 w-7 translate-x-0.5 fill-current" />
          </span>
        </button>
      )}
    </div>
  );
}
