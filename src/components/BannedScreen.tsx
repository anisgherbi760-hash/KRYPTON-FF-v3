interface BannedScreenProps {
  onLogout?: () => void;
}

export function BannedScreen({ onLogout }: BannedScreenProps) {
  return (
    <div
      role="alert"
      aria-live="assertive"
      dir="ltr"
      className="fixed inset-0 z-[9999] flex min-h-dvh w-full flex-col items-center justify-center bg-[#000000] px-6 select-none"
    >
      <div className="krypton-hero-enter flex flex-col items-center gap-3 text-center">
        <h1 className="font-display text-[clamp(2.3rem,8.5vw,5rem)] font-black tracking-[0.08em] text-[#EF4444] leading-tight">
          YOU ARE BANNED
        </h1>
        <p className="text-xs sm:text-sm font-medium tracking-wide text-[#EF4444]/75">
          This account has been suspended for repeated VPN/Proxy violations.
        </p>
      </div>
      {onLogout && (
        <button
          type="button"
          onClick={onLogout}
          className="fixed bottom-6 text-xs font-medium text-neutral-600 hover:text-neutral-300 transition-colors cursor-pointer"
        >
          Sign out
        </button>
      )}
    </div>
  );
}
