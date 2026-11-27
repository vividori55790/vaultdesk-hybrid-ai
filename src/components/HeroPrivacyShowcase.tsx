import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

/**
 * Ultra-minimal 1-shot visual storyboard (~3.6s, plays ONCE on landing and stops cleanly).
 * Minimal words — visual ink-wipe & firewall crossing communicate the product in 2 seconds.
 */
type StoryBeat = 0 | 1 | 2 | 3;

export function HeroPrivacyShowcase(): React.JSX.Element {
  const [beat, setBeat] = useState<StoryBeat>(() => {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return 3;
    }
    return 0;
  });
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setBeat(3);
      return;
    }

    setBeat(0);
    const t1 = window.setTimeout(() => setBeat(1), 1050);
    const t2 = window.setTimeout(() => setBeat(2), 2250);
    const t3 = window.setTimeout(() => setBeat(3), 3350);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [runId]);

  const isMasked = beat >= 1;
  const isScanning = beat === 1;
  const isCrossingWall = beat >= 2;
  const isResolved = beat === 3;

  return (
    <div
      aria-label="Visual demonstration of VaultDesk masking private data locally before AI analysis"
      className="relative mt-6 overflow-hidden rounded-2xl border border-[#DDD7CB] bg-[#F7F5F0] p-4 sm:p-5"
    >
      {/* Visual 3-Part Stage: [Doc on PC] -> [0 B Firewall] -> [AI Result] */}
      <div className="grid grid-cols-1 items-center gap-3.5 md:grid-cols-[1.1fr_auto_1fr]">
        {/* LEFT: Mini Document Card */}
        <div className="relative overflow-hidden rounded-xl border border-[#D4CFC4] bg-[#FFFFFF] p-4 shadow-[0_6px_18px_rgba(20,22,27,0.05)]">
          {isScanning && <div className="hero-scan-beam" aria-hidden="true" />}

          <div className="flex items-center justify-between gap-2 pb-2.5">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#3F4450]">
              <Lock className="h-3 w-3 text-[#059669]" aria-hidden="true" />
              Your Browser
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition-colors duration-300 ${
                isMasked
                  ? 'bg-[#D1FAE5] text-[#065F46]'
                  : 'bg-[#FFE4E6] text-[#9F1239]'
              }`}
            >
              {isMasked ? 'Masked' : 'Raw PII'}
            </span>
          </div>

          <div className="space-y-2 border-t border-[#ECE8DF] pt-2.5 font-mono text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#6B707D]">Name</span>
              <span
                key={`n-${runId}-${isMasked ? 'm' : 'r'}`}
                className={`rounded px-2 py-0.5 font-semibold transition-all duration-300 ${
                  isMasked
                    ? 'ink-wipe bg-[#18181B] text-[#FFFFFF]'
                    : 'bg-[#FFE4E6] text-[#9F1239]'
                }`}
              >
                {isMasked ? '[PERSON_1]' : 'Maya Lin'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#6B707D]">Email</span>
              <span
                key={`e-${runId}-${isMasked ? 'm' : 'r'}`}
                className={`rounded px-2 py-0.5 font-semibold transition-all duration-300 ${
                  isMasked
                    ? 'ink-wipe bg-[#18181B] text-[#FFFFFF]'
                    : 'bg-[#FFE4E6] text-[#9F1239]'
                }`}
              >
                {isMasked ? '[EMAIL_1]' : 'maya@acme.com'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-[#6B707D]">Clause</span>
              <span
                className={`rounded px-2 py-0.5 font-sans text-[11px] font-semibold transition-colors duration-300 ${
                  isResolved
                    ? 'bg-[#FEF3C7] text-[#92400E]'
                    : 'bg-[#F7F5F0] text-[#14161B]'
                }`}
              >
                Unlimited Liability · Net-90
              </span>
            </div>
          </div>
        </div>

        {/* CENTER: Firewall Shield Gate */}
        <div className="flex flex-row items-center justify-center gap-2 md:flex-col">
          <div
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[10px] font-bold transition-all duration-300 ease-editorial ${
              isCrossingWall
                ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46]'
                : 'border-[#DDD7CB] bg-[#FFFFFF] text-[#6B707D]'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>0 B PII</span>
          </div>
          <div
            className={`flex h-8 w-8 items-center justify-center rounded-full border transition-all duration-300 ease-editorial ${
              isCrossingWall
                ? 'border-[#059669] bg-[#059669] text-[#FFFFFF]'
                : 'border-[#DDD7CB] bg-[#FFFFFF] text-[#9CA3AF]'
            }`}
            aria-hidden="true"
          >
            <ArrowRight className="h-4 w-4 rotate-90 md:rotate-0" />
          </div>
        </div>

        {/* RIGHT: AI Verdict Card */}
        <div
          className={`flex min-h-[146px] flex-col justify-between rounded-xl border p-4 transition-all duration-400 ease-editorial ${
            isResolved
              ? 'border-[#0284C7] bg-[#FFFFFF] shadow-[0_6px_20px_rgba(2,132,199,0.10)]'
              : isCrossingWall
                ? 'border-[#BAE6FD] bg-[#F0F9FF]/70'
                : 'border-dashed border-[#D4CFC4] bg-[#FAF9F6]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#075985]">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              AI Risk Audit
            </span>
            {isResolved && (
              <button
                type="button"
                onClick={() => setRunId((prev) => prev + 1)}
                aria-label="Replay animation"
                className="inline-flex items-center gap-1 rounded-md border border-[#DDD7CB] bg-[#F7F5F0] px-2 py-0.5 text-[10px] font-semibold text-[#4B505C] transition-colors hover:border-[#14161B] hover:text-[#14161B]"
              >
                <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
                Replay
              </button>
            )}
          </div>

          {!isCrossingWall ? (
            <div className="my-auto flex items-center justify-center py-4">
              <span className="h-1.5 w-16 rounded-full bg-[#E5E0D6]" />
            </div>
          ) : !isResolved ? (
            <div className="my-auto space-y-2 py-3">
              <div className="h-2 w-3/4 animate-pulse rounded-full bg-[#BAE6FD]" />
              <div className="h-2 w-1/2 animate-pulse rounded-full bg-[#E0F2FE]" />
            </div>
          ) : (
            <div className="dossier-enter mt-2.5 space-y-2">
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#FCD34D] bg-[#FEF3C7] px-2.5 py-1 text-xs font-bold text-[#92400E]">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>High Risk</span>
              </div>
              <p className="text-xs font-semibold text-[#14161B]">
                Cap liability · Switch to Net-30
              </p>
              <span className="inline-block font-mono text-[10px] font-semibold text-[#065F46]">
                ✓ On-Device or Cloud · 0 B leaked
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Subtle 1-Run Progress Hairline */}
      <div className="mt-3.5 h-1 w-full overflow-hidden rounded-full bg-[#E5E0D6]" aria-hidden="true">
        <div
          className="h-full rounded-full bg-[#059669] transition-all duration-700 ease-editorial"
          style={{ width: beat === 0 ? '24%' : beat === 1 ? '56%' : beat === 2 ? '82%' : '100%' }}
        />
      </div>
    </div>
  );
}
