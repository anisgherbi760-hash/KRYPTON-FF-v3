interface BannedScreenProps {
  onLogout?: () => void;
}

export function BannedScreen({ onLogout }: BannedScreenProps) {
  return (
    <div
      role="alert"
      aria-live="assertive"
      dir="rtl"
      className="fixed inset-0 z-[9999] flex min-h-dvh w-full flex-col items-center justify-center bg-[#000000] px-6 select-none"
    >
      <h1 className="krypton-hero-enter font-display text-[clamp(2.4rem,9vw,5rem)] font-extrabold tracking-tight text-[#EF4444] text-center leading-tight">
        أنت محظور
      </h1>
      {onLogout && (
        <button
          type="button"
          onClick={onLogout}
          className="fixed bottom-6 text-[11px] font-medium text-neutral-600 hover:text-neutral-400 transition-colors cursor-pointer"
        >
          تسجيل الخروج
        </button>
      )}
    </div>
  );
}
