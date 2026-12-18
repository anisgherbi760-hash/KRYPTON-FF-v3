import { useCallback, useEffect, useRef, useState } from 'react';

const INTRO_VIDEO_SRC = '/assets/aistudio/Krypton_logo_reveal_animation_1d7df2b2_813b6628.mp4';
const FADE_DURATION_MS = 650;
const STALL_LOAD_TIMEOUT_MS = 4500;
const MAX_INTRO_DURATION_MS = 14000;

interface WelcomeGateProps {
  onEnterPlatform: () => void;
}

export function WelcomeGate({ onEnterPlatform }: WelcomeGateProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);
  const finishedRef = useRef(false);
  const readyRef = useRef(false);
  const [fadingOut, setFadingOut] = useState(false);

  const finishIntro = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setFadingOut(true);
    window.setTimeout(() => {
      onEnterPlatform();
    }, FADE_DURATION_MS);
  }, [onEnterPlatform]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const video = videoRef.current;
    const bgVideo = bgVideoRef.current;

    const tryPlay = (el: HTMLVideoElement | null, isPrimary: boolean) => {
      if (!el) return;
      el.muted = true;
      el.defaultMuted = true;
      el.playsInline = true;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // If primary video autoplay is blocked by browser policy, enter smoothly instead of trapping user
          if (isPrimary && !readyRef.current) {
            finishIntro();
          }
        });
      }
    };

    tryPlay(bgVideo, false);
    tryPlay(video, true);

    // Fallback if video fails to load/buffer quickly on slow or restricted networks
    const stallTimer = window.setTimeout(() => {
      if (!readyRef.current && !finishedRef.current) {
        finishIntro();
      }
    }, STALL_LOAD_TIMEOUT_MS);

    // Hard upper bound safety net so user is never stuck on intro
    const maxTimer = window.setTimeout(() => {
      finishIntro();
    }, MAX_INTRO_DURATION_MS);

    return () => {
      window.clearTimeout(stallTimer);
      window.clearTimeout(maxTimer);
      document.body.style.overflow = prevOverflow;
    };
  }, [finishIntro]);

  const handleCanPlay = () => {
    readyRef.current = true;
    const video = videoRef.current;
    const bgVideo = bgVideoRef.current;
    if (video && video.paused) {
      video.muted = true;
      video.play().catch(() => {});
    }
    if (bgVideo && bgVideo.paused) {
      bgVideo.muted = true;
      bgVideo.play().catch(() => {});
    }
  };

  return (
    <div
      aria-label="KRYPTON FF Intro"
      className={`fixed inset-0 z-[100] w-screen h-[100dvh] overflow-hidden bg-[#05080E] transition-opacity ease-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{ transitionDuration: `${FADE_DURATION_MS}ms` }}
    >
      {/* Edge-to-edge ambient blurred layer so wide desktop screens have zero black bars */}
      <video
        ref={bgVideoRef}
        src={INTRO_VIDEO_SRC}
        autoPlay
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover object-center scale-110 blur-2xl opacity-55"
      />

      {/* Subtle Neon Green / Cyan / Blue / Purple atmospheric wash behind foreground video */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_25%_20%,rgba(0,255,135,0.22),transparent_52%),radial-gradient(ellipse_at_80%_25%,rgba(37,99,235,0.22),transparent_55%),radial-gradient(ellipse_at_70%_80%,rgba(147,51,234,0.24),transparent_52%),radial-gradient(ellipse_at_30%_85%,rgba(0,229,255,0.18),transparent_50%)]"
      />

      {/* Primary full-screen video (object-cover on portrait mobile, full-height uncropped logo on widescreen) */}
      <video
        ref={videoRef}
        src={INTRO_VIDEO_SRC}
        autoPlay
        muted
        playsInline
        preload="auto"
        onCanPlay={handleCanPlay}
        onLoadedData={handleCanPlay}
        onEnded={finishIntro}
        onError={finishIntro}
        className="relative z-10 h-full w-full object-cover sm:object-contain object-center"
      />
    </div>
  );
}
