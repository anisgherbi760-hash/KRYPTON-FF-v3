import { ArrowRight, CheckCircle2, Gem, Loader2, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import type { DiamondPackage } from '../types/krypton.ts';

interface DiamondTopUpSectionProps {
  packages: DiamondPackage[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  selectedPkgId: string;
  onSelectPackage: (pkg: DiamondPackage) => void;
  onProceedToPayment: (pkg: DiamondPackage) => void;
}

export function DiamondTopUpSection({
  packages,
  loading = false,
  error = null,
  onRetry,
  selectedPkgId,
  onSelectPackage,
  onProceedToPayment,
}: DiamondTopUpSectionProps) {
  const [filter, setFilter] = useState<'all' | 'diamonds' | 'membership'>('all');

  const filteredPackages = packages.filter((pkg) => {
    if (filter === 'all') return true;
    if (filter === 'diamonds') return pkg.category === 'diamonds';
    return pkg.category === 'membership' || pkg.category === 'pass';
  });

  const activePackage =
    packages.find((p) => p.id === selectedPkgId) || packages[0];

  return (
    <section id="topup" className="relative z-10 py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#22D3EE]">
              02. FREE FIRE DIAMOND TOP-UP
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-4xl font-bold text-[#F8FAFC] text-balance">
              Select Your Free Fire Diamond Pack (DZD)
            </h2>
            <p className="mt-2 text-sm text-[#94A3B8]">
              Dedicated exclusively to Garena Free Fire · Starting from 100
              Diamonds at 270 DZD.
            </p>
          </div>

          <div className="flex flex-wrap sm:inline-flex items-center gap-1 rounded-xl bg-[#111820] p-1 border border-white/10 w-full sm:w-auto self-start">
            {(
              [
                { id: 'all', label: 'All Packs' },
                { id: 'diamonds', label: 'Diamonds' },
                { id: 'membership', label: 'Memberships & Pass' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`flex-1 sm:flex-none justify-center rounded-lg px-3 sm:px-3.5 py-2 min-h-[40px] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[#18B982] text-[#06090D]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Loading / Error / Empty Catalog Guard */}
        {loading && packages.length === 0 && (
          <div className="rounded-2xl krypton-surface p-8 flex items-center justify-center gap-3 text-sm text-[#94A3B8]">
            <Loader2 className="h-5 w-5 animate-spin text-[#18B982]" />
            <span>Loading Free Fire diamond catalog...</span>
          </div>
        )}

        {!loading && (error || packages.length === 0) && (
          <div className="rounded-2xl krypton-surface p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-amber-500/30">
            <div>
              <div className="text-sm font-bold text-[#F8FAFC]">
                {error || 'No active Free Fire diamond packages found in the database.'}
              </div>
              <p className="mt-1 text-xs text-[#94A3B8]">
                Ensure the backend server is reachable and diamond packages are active in the Admin Console / Supabase.
              </p>
            </div>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-2 rounded-xl bg-[#18B982] px-4 py-2.5 text-xs font-bold text-[#06090D] hover:bg-[#1fd195] transition-colors shrink-0 cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                <span>إعادة المحاولة · Retry</span>
              </button>
            )}
          </div>
        )}

        {/* Dedicated Free Fire Diamond Catalog Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPackages.map((pkg) => {
            const isSelected = activePackage?.id === pkg.id;
            return (
              <button
                key={pkg.id}
                type="button"
                onClick={() => onSelectPackage(pkg)}
                className={`text-left rounded-2xl p-6 transition-colors border cursor-pointer flex flex-col justify-between gap-5 ${
                  isSelected
                    ? 'bg-[#111820] border-[#18B982]'
                    : 'krypton-surface hover:border-white/25'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-[#94A3B8]">
                      {pkg.category === 'diamonds'
                        ? 'Free Fire Diamonds'
                        : pkg.category === 'membership'
                        ? 'VIP Membership'
                        : 'Seasonal Pass'}
                      {pkg.popular ? ' · Best Seller' : ''}
                    </div>
                    <div className="mt-1 font-display text-xl font-bold text-[#F8FAFC]">
                      {pkg.name}
                    </div>
                  </div>
                  <div
                    className={`rounded-lg p-2.5 border ${
                      isSelected
                        ? 'bg-[#18B982]/15 border-[#18B982]/40 text-[#18B982]'
                        : 'bg-[#06090D] border-white/10 text-[#22D3EE]'
                    }`}
                  >
                    {isSelected ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : (
                      <Gem className="h-5 w-5" />
                    )}
                  </div>
                </div>

                <div className="flex items-baseline justify-between pt-4 border-t border-white/10">
                  <span className="font-mono-tabular text-2xl font-bold text-[#18B982]">
                    {pkg.priceDzd.toLocaleString()} DZD
                  </span>
                  <span className="text-xs text-[#94A3B8] font-mono-tabular">
                    {(pkg.diamonds + pkg.bonusDiamonds).toLocaleString()} total
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Pack Callout Bar routing cleanly to the Payment section */}
        {activePackage && (
          <div className="rounded-2xl krypton-surface-elevated p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs text-[#94A3B8]">
                Selected Free Fire Package
              </div>
              <div className="mt-0.5 font-display text-lg sm:text-xl font-bold text-[#F8FAFC]">
                {activePackage.name}{' '}
                <span className="text-[#18B982] font-mono-tabular ml-2">
                  {activePackage.priceDzd.toLocaleString()} DZD
                </span>
              </div>
              <div className="mt-1 text-xs text-[#94A3B8]">
                {activePackage.deliveryEta} · Proceed to the Payment section
                below to submit your Flexy Ooredoo transfer.
              </div>
            </div>

            <button
              type="button"
              onClick={() => onProceedToPayment(activePackage)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#18B982] px-5 sm:px-6 py-3.5 text-sm font-bold text-[#06090D] hover:bg-[#1fd195] transition-colors sm:whitespace-nowrap text-center shrink-0 min-h-[46px] cursor-pointer"
            >
              <span>Continue to Flexy Ooredoo Payment</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
