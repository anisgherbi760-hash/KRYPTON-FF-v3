import {
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ImagePlus,
  Loader2,
  Search,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { apiJson, apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import type {
  DiamondPackage,
  FreeFireAccountProfile,
  PublicAppConfig,
  ServerRegion,
  TopUpOrder,
} from '../types/krypton.ts';
import {
  TurnstileWidget,
  type TurnstilePayload,
  type CaptchaPayload,
} from './TurnstileWidget.tsx';

interface PaymentSectionProps {
  authToken: string | null;
  publicConfig?: PublicAppConfig | null;
  selectedPackage: DiamondPackage | undefined;
  flexyOoredooNumber: string;
  prefilledUid?: string;
  prefilledRegion?: ServerRegion;
  prefilledNickname?: string;
}

export function PaymentSection({
  authToken,
  publicConfig,
  selectedPackage,
  flexyOoredooNumber,
  prefilledUid,
  prefilledRegion,
  prefilledNickname,
}: PaymentSectionProps) {
  const [displayNumber, setDisplayNumber] = useState<string>(
    flexyOoredooNumber || publicConfig?.flexyOoredooNumber || ''
  );

  useEffect(() => {
    const num = flexyOoredooNumber || publicConfig?.flexyOoredooNumber || '';
    if (num) {
      setDisplayNumber(num);
    }
  }, [flexyOoredooNumber, publicConfig?.flexyOoredooNumber]);

  useEffect(() => {
    if (!displayNumber) {
      apiJson<{ flexyOoredooNumber?: string }>('/api/config/public')
        .then((cfg) => {
          if (cfg?.flexyOoredooNumber) {
            setDisplayNumber(cfg.flexyOoredooNumber);
          }
        })
        .catch(() => {});
    }
  }, [displayNumber]);

  const [playerUid, setPlayerUid] = useState(prefilledUid || '');
  const [region, setRegion] = useState<ServerRegion>(prefilledRegion || 'ME');
  const [verifiedNickname, setVerifiedNickname] = useState<string | null>(
    prefilledNickname || null
  );
  const [verifyingUid, setVerifyingUid] = useState(false);
  const [showVerifyCaptcha, setShowVerifyCaptcha] = useState(false);
  const [captcha, setCaptcha] = useState<CaptchaPayload>({});
  const [captchaRefresh, setCaptchaRefresh] = useState(0);

  const [paymentReference, setPaymentReference] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [proofBase64, setProofBase64] = useState<string | null>(null);
  const [proofName, setProofName] = useState<string | null>(null);
  const proofInputRef = useRef<HTMLInputElement | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<TopUpOrder | null>(null);

  const [trackCode, setTrackCode] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<TopUpOrder | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [copiedNum, setCopiedNum] = useState(false);

  useEffect(() => {
    if (prefilledUid) setPlayerUid(prefilledUid);
    if (prefilledRegion) setRegion(prefilledRegion);
    if (prefilledNickname) setVerifiedNickname(prefilledNickname);
  }, [prefilledUid, prefilledRegion, prefilledNickname]);

  const handleVerifyUid = async () => {
    const cleanUid = playerUid.trim();
    if (!/^\d{6,12}$/.test(cleanUid)) {
      setError('أدخل معرف Free Fire UID مكوّن من 6 إلى 12 رقماً أولاً.');
      return;
    }
    const hasCaptcha = Boolean(captcha.turnstileToken || captcha.challengeProof);
    if (!showVerifyCaptcha || !hasCaptcha) {
      setShowVerifyCaptcha(true);
      setError('أكمل التحقق البشري (Cloudflare Turnstile) ثم اضغط Verify UID.');
      return;
    }
    setVerifyingUid(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/freefire/check-account'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: cleanUid,
          region: region === 'IND' ? 'IND' : 'AUTO',
          ...captcha,
        }),
      });
      const parsed = await readJsonSafe<{
        profile?: FreeFireAccountProfile;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.profile) {
        if (res.status === 503) {
          setError(
            'صيغة UID صحيحة، لكن خدمة فحص Free Fire API غير مفعّلة حاليًا على الخادم؛ يمكنك المتابعة في إرسال الطلب للتحقق اليدوي.'
          );
        } else {
          setError(
            parsed.error ||
              parsed.data?.error ||
              'تعذّر التحقق من معرف اللاعب UID.'
          );
        }
      } else {
        setVerifiedNickname(parsed.data.profile.nickname);
        setShowVerifyCaptcha(false);
      }
    } catch {
      setError('خطأ في الشبكة أثناء التحقق من UID.');
    } finally {
      setVerifyingUid(false);
      setCaptcha({});
      setCaptchaRefresh((n) => n + 1);
    }
  };

  const handleProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('يجب أن تكون صورة إثبات الدفع بصيغة PNG أو JPEG أو WEBP فقط.');
      e.target.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('حجم صورة إثبات الدفع يجب ألا يتجاوز 2MB.');
      e.target.value = '';
      return;
    }
    setError(null);
    setProofName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setProofBase64(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPackage) {
      setError('اختر باقة جواهر Free Fire من القائمة أعلاه أولاً.');
      return;
    }
    const cleanUid = playerUid.trim();
    if (!/^\d{6,12}$/.test(cleanUid)) {
      setError('معرف Free Fire UID يجب أن يكون من 6 إلى 12 رقماً.');
      return;
    }
    const cleanRef = paymentReference.trim();
    if (cleanRef.length < 4 || cleanRef.length > 80) {
      setError('أدخل مرجع تحويل Flexy Ooredoo بشكل صحيح (4 أحرف على الأقل).');
      return;
    }
    const cleanPhone = customerPhone.trim().replace(/[\s-]/g, '');
    if (!/^(?:\+?213|0)(?:5|6|7)\d{8}$/.test(cleanPhone)) {
      setError('أدخل رقم هاتف جزائري صالح (مثل 0550123456 أو 0770123456).');
      return;
    }
    setError(null);
    setSubmitting(true);

    try {
      const headers = getAuthHeaders(authToken, {
        'Content-Type': 'application/json',
      });

      const res = await fetch(apiUrl('/api/orders'), {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          playerUid: cleanUid,
          region,
          packageId: selectedPackage.id,
          paymentMethod: 'flexy_ooredoo',
          paymentReference: cleanRef,
          customerPhone: cleanPhone,
          proofImageBase64: proofBase64 ?? undefined,
        }),
      });
      const parsed = await readJsonSafe<{
        order?: TopUpOrder;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.order) {
        setError(
          parsed.error || parsed.data?.error || 'تعذّر تسجيل الطلب.'
        );
      } else {
        setCreatedOrder(parsed.data.order);
        setVerifiedNickname(parsed.data.order.playerNickname);
        setPaymentReference('');
        setProofBase64(null);
        setProofName(null);
        if (proofInputRef.current) proofInputRef.current.value = '';
        setTrackCode(parsed.data.order.orderCode);
        setTrackedOrder(parsed.data.order);
      }
    } catch {
      setError('خطأ في الشبكة أثناء إرسال طلب الشحن.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError(null);
    setTrackedOrder(null);
    const code = trackCode.trim().toUpperCase();
    if (!/^KFF-[A-F0-9]{6}$/.test(code)) {
      setTrackError('كود الطلب يجب أن يكون بالصيغة KFF-XXXXXX.');
      return;
    }
    try {
      const res = await fetch(
        apiUrl(`/api/orders/track/${encodeURIComponent(code)}`)
      );
      const parsed = await readJsonSafe<{
        order?: TopUpOrder;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.order) {
        setTrackError(
          parsed.error || parsed.data?.error || 'لم يتم العثور على الطلب.'
        );
      } else {
        setTrackedOrder(parsed.data.order);
      }
    } catch {
      setTrackError('تعذّر الاتصال بخادم تتبع الطلبات.');
    }
  };

  const handleCopyNumber = () => {
    const numToCopy = (displayNumber || flexyOoredooNumber || '').replace(/\s+/g, '');
    if (!numToCopy) return;
    navigator.clipboard?.writeText(numToCopy);
    setCopiedNum(true);
    window.setTimeout(() => setCopiedNum(false), 1800);
  };

  return (
    <section id="payment" className="relative z-10 py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#9333EA]">
              03. FLEXY OOREDOO PAYMENT
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-4xl font-bold text-[#F8FAFC] text-balance">
              Manual Verification Payment Desk
            </h2>
          </div>
          <p className="max-w-md text-sm text-[#94A3B8]">
            Payments are accepted exclusively via Flexy Ooredoo and reviewed
            manually by our admin before diamonds are credited.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Flexy Ooredoo Instructions & Order Tracker */}
          <div className="lg:col-span-5 min-w-0 space-y-6">
            <div className="rounded-2xl krypton-surface p-4 sm:p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                  Flexy Ooredoo Instructions
                </h3>
                <span className="text-xs font-semibold text-[#22D3EE]">
                  Manual Verification
                </span>
              </div>

              <ol className="space-y-3 text-xs sm:text-sm text-[#94A3B8]">
                <li>
                  1. Send the exact DZD amount{' '}
                  {selectedPackage ? (
                    <span className="font-mono-tabular font-bold text-[#18B982]">
                      ({selectedPackage.priceDzd.toLocaleString()} DZD)
                    </span>
                  ) : null}{' '}
                  via Ooredoo Flexy (`*115#` or My Ooredoo) to the official
                  merchant line below.
                </li>
                <li>
                  2. Save the Ooredoo SMS transaction reference or take a
                  screenshot of your transfer confirmation.
                </li>
                <li>
                  3. Submit your Free Fire UID, Flexy reference, and proof
                  screenshot in the payment form.
                </li>
                <li>
                  4. Your order stays in{' '}
                  <span className="text-[#F8FAFC] font-medium">
                    Awaiting Manual Verification
                  </span>{' '}
                  until the admin confirms receipt and sends your diamonds.
                </li>
              </ol>

              <div className="rounded-xl border border-white/10 bg-[#06090D] p-4 space-y-2">
                <div className="text-xs text-[#94A3B8]">
                  Official Ooredoo Merchant Line
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono-tabular text-base sm:text-lg font-bold text-[#18B982] break-all min-w-0">
                    {displayNumber || flexyOoredooNumber || '...'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyNumber}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#111820] px-3 py-2 min-h-[40px] text-xs font-semibold text-[#F8FAFC] hover:border-[#18B982] shrink-0 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{copiedNum ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <div className="flex items-start gap-2.5 text-xs text-[#94A3B8] pt-2 border-t border-white/10">
                <ShieldCheck className="h-4 w-4 text-[#18B982] shrink-0 mt-0.5" />
                <span>
                  We do not claim automated Ooredoo billing. Every transfer is
                  audited manually by our single admin account before approval.
                </span>
              </div>
            </div>

            {/* Live Order Status Tracker */}
            <div className="rounded-2xl krypton-surface p-4 sm:p-6 space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-[#F8FAFC]">
                  Order Verification Status
                </h3>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Track whether the admin has verified your Flexy Ooredoo
                  transfer.
                </p>
              </div>

              <form onSubmit={handleTrackOrder} className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={trackCode}
                    onChange={(e) => setTrackCode(e.target.value.toUpperCase())}
                    placeholder="KFF-XXXXXX"
                    className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-xs font-mono-tabular text-[#F8FAFC] placeholder:text-[#94A3B8]/50 focus:border-[#18B982] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] rounded-xl bg-[#111820] border border-white/15 px-4 py-2.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#18B982] cursor-pointer whitespace-nowrap"
                  >
                    Check Status
                  </button>
                </div>

                {trackError && (
                  <div className="text-xs text-red-300">{trackError}</div>
                )}

                {trackedOrder && (
                  <div className="rounded-xl border border-white/10 bg-[#06090D] p-4 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 font-mono-tabular">
                      <span className="text-[#94A3B8]">Order Code</span>
                      <span className="text-[#F8FAFC] font-bold text-end break-words">
                        {trackedOrder.orderCode}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[#94A3B8]">Player</span>
                      <span className="text-[#F8FAFC] text-end break-words">
                        {trackedOrder.playerNickname} ({trackedOrder.playerUid})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[#94A3B8]">Package</span>
                      <span className="text-[#F8FAFC] text-end break-words">
                        {trackedOrder.packageName} ·{' '}
                        {trackedOrder.amountDzd.toLocaleString()} DZD
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[#94A3B8]">Status</span>
                      <span
                        className={`font-semibold text-end break-words ${
                          trackedOrder.status === 'completed'
                            ? 'text-[#18B982]'
                            : trackedOrder.status === 'rejected'
                            ? 'text-red-300'
                            : 'text-[#22D3EE]'
                        }`}
                      >
                        {trackedOrder.status === 'awaiting_verification'
                          ? 'Awaiting Manual Admin Verification'
                          : trackedOrder.status === 'completed'
                          ? 'Approved & Credited'
                          : 'Rejected'}
                      </span>
                    </div>
                  </div>
                )}
              </form>
            </div>
          </div>

          {/* Right: Flexy Ooredoo Payment Proof Submission Form */}
          <div className="lg:col-span-7 min-w-0 rounded-2xl krypton-surface-elevated p-4 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-4">
              <div>
                <div className="text-xs text-[#94A3B8]">
                  Selected Package for Payment
                </div>
                <div className="font-display text-xl font-bold text-[#F8FAFC]">
                  {selectedPackage ? selectedPackage.name : 'Select a package'}
                </div>
              </div>
              {selectedPackage && (
                <div className="font-mono-tabular text-2xl font-bold text-[#18B982]">
                  {selectedPackage.priceDzd.toLocaleString()} DZD
                </div>
              )}
            </div>

            <form onSubmit={handleSubmitOrder} className="space-y-5">
              {/* Step 1: Player UID */}
              <div className="space-y-2">
                <label
                  htmlFor="pay-uid"
                  className="block text-xs font-medium text-[#94A3B8]"
                >
                  1. Free Fire Player UID & Server
                </label>
                <div className="grid grid-cols-2 sm:flex gap-2">
                  <input
                    id="pay-uid"
                    type="text"
                    inputMode="numeric"
                    required
                    value={playerUid}
                    onChange={(e) => {
                      setPlayerUid(e.target.value.replace(/[^\d]/g, ''));
                      setVerifiedNickname(null);
                    }}
                    placeholder="Enter 6-12 digit UID"
                    className="col-span-2 sm:flex-1 min-w-0 min-h-[46px] rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                  />
                  <select
                    aria-label="Top-up server region"
                    value={region}
                    onChange={(e) => setRegion(e.target.value as ServerRegion)}
                    className="min-h-[46px] rounded-xl border border-white/15 bg-[#06090D] px-3 py-2.5 text-sm text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                  >
                    <option value="ME">ME</option>
                    <option value="EU">EU</option>
                    <option value="BR">BR</option>
                    <option value="IND">IND</option>
                    <option value="SG">SG</option>
                    <option value="ID">ID</option>
                    <option value="TH">TH</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleVerifyUid}
                    disabled={verifyingUid}
                    className="min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#18B982]/40 bg-[#18B982]/10 px-4 py-2.5 text-xs font-semibold text-[#18B982] hover:bg-[#18B982] hover:text-[#06090D] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {verifyingUid ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Search className="h-3.5 w-3.5" />
                    )}
                    <span>Verify UID</span>
                  </button>
                </div>

                {showVerifyCaptcha && (
                  <TurnstileWidget
                    config={publicConfig ?? null}
                    refreshSignal={captchaRefresh}
                    action="uid_check"
                    onChange={setCaptcha}
                  />
                )}

                {verifiedNickname && (
                  <div className="inline-flex items-center gap-1.5 text-xs text-[#18B982]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Verified Free Fire Player: {verifiedNickname}</span>
                  </div>
                )}
              </div>

              {/* Step 2: Reference & Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="flexy-ref"
                    className="block text-xs font-medium text-[#94A3B8] mb-1.5"
                  >
                    2. Flexy Ooredoo Reference / SMS Code
                  </label>
                  <div className="relative">
                    <CreditCard className="h-4 w-4 text-[#94A3B8] absolute left-3 top-3.5" />
                    <input
                      id="flexy-ref"
                      type="text"
                      required
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                      placeholder="e.g. OOREDOO-849201"
                      className="w-full min-h-[46px] rounded-xl border border-white/15 bg-[#06090D] pl-9 pr-3 py-2.5 text-sm text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="flexy-phone"
                    className="block text-xs font-medium text-[#94A3B8] mb-1.5"
                  >
                    3. Your Algerian Phone Number
                  </label>
                  <div className="relative">
                    <Smartphone className="h-4 w-4 text-[#94A3B8] absolute left-3 top-3.5" />
                    <input
                      id="flexy-phone"
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="0550123456"
                      className="w-full min-h-[46px] rounded-xl border border-white/15 bg-[#06090D] pl-9 pr-3 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Step 3: Payment Proof Screenshot Upload */}
              <div className="space-y-2">
                <label
                  htmlFor="flexy-proof"
                  className="block text-xs font-medium text-[#94A3B8]"
                >
                  4. Upload Payment Proof Screenshot (Optional, PNG/JPG/WEBP ≤ 2MB)
                </label>
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="flexy-proof"
                    className="flex-1 min-w-0 min-h-[46px] flex items-center justify-between gap-3 rounded-xl border border-dashed border-white/20 bg-[#06090D] px-4 py-2.5 text-xs text-[#94A3B8] hover:border-[#18B982]/60 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <ImagePlus className="h-4 w-4 text-[#22D3EE] shrink-0" />
                      <span className="truncate">
                        {proofName || 'Attach Flexy Ooredoo transfer receipt screenshot'}
                      </span>
                    </span>
                    <span className="text-[#18B982] font-semibold shrink-0">
                      Choose File
                    </span>
                  </label>
                  {proofName && (
                    <button
                      type="button"
                      aria-label="Remove attached proof"
                      onClick={() => {
                        setProofBase64(null);
                        setProofName(null);
                        if (proofInputRef.current) proofInputRef.current.value = '';
                      }}
                      className="min-h-[46px] min-w-[46px] flex items-center justify-center rounded-xl border border-white/15 bg-[#06090D] p-3 text-[#94A3B8] hover:text-red-300 cursor-pointer shrink-0"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <input
                  ref={proofInputRef}
                  id="flexy-proof"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleProofFileChange}
                  className="sr-only"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-200"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !selectedPackage}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#18B982] px-6 py-3.5 text-sm font-bold text-[#06090D] hover:bg-[#1fd195] disabled:opacity-60 transition-colors min-h-[48px] cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Clock className="h-4 w-4" />
                )}
                <span>
                  {submitting
                    ? 'Recording Order...'
                    : `Submit Flexy Ooredoo Payment · ${
                        selectedPackage
                          ? `${selectedPackage.priceDzd.toLocaleString()} DZD`
                          : ''
                      }`}
                </span>
              </button>
            </form>

            {createdOrder && (
              <div className="rounded-xl border border-[#22D3EE]/40 bg-[#22D3EE]/10 p-4 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-[#22D3EE]">
                  <Clock className="h-4 w-4" />
                  <span>
                    Order Recorded ({createdOrder.orderCode}) — Awaiting Manual
                    Admin Verification
                  </span>
                </div>
                <p className="text-[#F8FAFC]">
                  {createdOrder.totalDiamonds.toLocaleString()} Diamonds for{' '}
                  <span className="font-semibold">
                    {createdOrder.playerNickname}
                  </span>{' '}
                  (UID {createdOrder.playerUid}) via Flexy Ooredoo (Ref:{' '}
                  {createdOrder.paymentReference}). The admin will confirm your
                  transfer before crediting diamonds.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
