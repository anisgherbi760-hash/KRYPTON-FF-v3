import { Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import { useState } from 'react';

interface VpnBlockedScreenProps {
  reason?: string;
  detail?: string;
  ipMasked?: string;
  onRetry: () => Promise<boolean>;
}

export function VpnBlockedScreen({
  reason = 'VPN',
  detail,
  ipMasked,
  onRetry,
}: VpnBlockedScreenProps) {
  const [checking, setChecking] = useState(false);
  const [stillBlockedMsg, setStillBlockedMsg] = useState<string | null>(null);

  const handleRetry = async () => {
    if (checking) return;
    setChecking(true);
    setStillBlockedMsg(null);
    try {
      const allowed = await onRetry();
      if (!allowed) {
        setStillBlockedMsg(
          'لا يزال اتصال VPN أو Proxy مفعلاً. يرجى إيقافه ثم المحاولة مرة أخرى.'
        );
      }
    } catch {
      setStillBlockedMsg('تعذّر التحقق من الاتصال حالياً. يرجى المحاولة مرة أخرى.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      role="alert"
      dir="rtl"
      className="min-h-dvh w-full flex items-center justify-center p-5 bg-[#080B16] text-[#F8FAFC] relative overflow-hidden"
    >
      {/* Matching KRYPTON FF ambient palette */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 18% 18%, rgba(147,51,234,0.34), transparent 52%), radial-gradient(ellipse at 82% 20%, rgba(0,229,255,0.28), transparent 50%), radial-gradient(ellipse at 70% 85%, rgba(255,61,154,0.22), transparent 48%), radial-gradient(ellipse at 25% 88%, rgba(0,255,135,0.16), transparent 52%), #080B16',
        }}
      />

      <main className="relative z-10 w-full max-w-[540px] rounded-3xl px-6 py-9 sm:px-9 sm:py-10 text-center bg-gradient-to-br from-[#0E1326]/95 to-[#080B16]/98 border border-[#FF3D9A]/45 shadow-[0_24px_64px_-18px_rgba(0,0,0,0.88),0_0_42px_-14px_rgba(147,51,234,0.52),0_0_32px_-16px_rgba(0,229,255,0.42)]">
        <div
          aria-hidden="true"
          className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-[22px] bg-gradient-to-br from-[#FF3D9A]/20 to-[#9333EA]/28 border border-[#FF3D9A]/65 shadow-[0_0_28px_rgba(255,61,154,0.4)]"
        >
          <ShieldAlert className="h-10 w-10 text-[#FF3D9A]" strokeWidth={2.1} />
        </div>

        <p className="mb-2.5 text-[11px] font-extrabold tracking-[0.22em] uppercase text-[#00E5FF]">
          KRYPTON FF SECURITY SHIELD
        </p>

        <h1 className="font-display text-[clamp(1.9rem,6vw,2.75rem)] font-black tracking-[0.04em] bg-gradient-to-r from-[#FF3D9A] via-[#9333EA] to-[#00E5FF] bg-clip-text text-transparent mb-3">
          VPN DETECTED
        </h1>

        <p className="text-[clamp(1.05rem,3.6vw,1.25rem)] font-extrabold text-[#F8FAFC] leading-relaxed mb-2.5">
          يرجى إيقاف تشغيل VPN للتمكن من الدخول إلى KRYPTON FF.
        </p>

        <p dir="ltr" className="text-sm text-[#CBD5E1] leading-relaxed mb-6">
          Please disable your VPN, Proxy, or Tor connection to access KRYPTON FF.
        </p>

        <div
          dir="ltr"
          className="flex flex-wrap items-center justify-center gap-2 mb-4 font-mono-tabular text-xs"
        >
          <span className="px-3 py-1.5 rounded-xl bg-[#080B16]/90 border border-[#FF3D9A]/45 text-[#FF3D9A]">
            REASON: {reason}
          </span>
          {ipMasked && (
            <span className="px-3 py-1.5 rounded-xl bg-[#080B16]/90 border border-[#00E5FF]/35 text-[#00E5FF]">
              IP: {ipMasked}
            </span>
          )}
          <span className="px-3 py-1.5 rounded-xl bg-[#080B16]/90 border border-[#00E5FF]/35 text-[#00E5FF]">
            HTTP 403
          </span>
        </div>

        {detail && (
          <p dir="ltr" className="text-xs text-[#94A3B8] mb-5 break-words">
            {detail}
          </p>
        )}

        {stillBlockedMsg && (
          <p
            role="status"
            aria-live="polite"
            className="text-xs font-semibold text-[#FF7AB8] mb-4"
          >
            {stillBlockedMsg}
          </p>
        )}

        <button
          type="button"
          disabled={checking}
          onClick={() => void handleRetry()}
          className="inline-flex w-full max-w-[300px] min-h-[50px] items-center justify-center gap-2.5 rounded-2xl px-7 text-sm font-extrabold text-[#080B16] bg-gradient-to-r from-[#00FF87] via-[#00E5FF] to-[#2563EB] shadow-[0_12px_28px_-8px_rgba(0,229,255,0.55)] hover:brightness-105 active:scale-[0.98] transition-all disabled:opacity-70 disabled:cursor-wait cursor-pointer"
        >
          {checking ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          <span>{checking ? 'جاري التحقق...' : 'إعادة المحاولة · Retry'}</span>
        </button>
      </main>
    </div>
  );
}
