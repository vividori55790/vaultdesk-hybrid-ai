import { useEffect, useState } from 'react';
import { ArrowRight, Lock, ShieldCheck, Sparkles } from 'lucide-react';

type ShowcasePhase = 0 | 1 | 2;

const PHASE_DURATION_MS = 2800;

export function HeroPrivacyShowcase(): React.JSX.Element {
  const [phase, setPhase] = useState<ShowcasePhase>(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const id = window.setInterval(() => {
      setPhase((prev) => ((prev + 1) % 3) as ShowcasePhase);
    }, PHASE_DURATION_MS);
    return () => window.clearInterval(id);
  }, [paused]);

  return (
    <div
      aria-label="Animated 3-step demonstration of how VaultDesk protects private documents"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="mt-7 rounded-2xl border border-[#E2DDD3] bg-[#F7F5F0] p-4 sm:p-5"
    >
      {/* Interactive Stage Progress Pills */}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5" role="group" aria-label="Animation stage selector">
          {(
            [
              { idx: 0, label: '1. Private Doc' },
              { idx: 1, label: '2. Local Masking' },
              { idx: 2, label: '3. Safe AI Output' },
            ] as const
          ).map((item) => {
            const isActive = phase === item.idx;
            return (
              <button
                key={item.idx}
                type="button"
                onClick={() => setPhase(item.idx)}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all duration-300 ease-editorial ${
                  isActive
                    ? 'bg-[#14161B] text-[#FFFFFF] shadow-xs'
                    : 'bg-[#FFFFFF] text-[#5A5F6D] hover:text-[#14161B]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full transition-colors ${
                    isActive ? 'led-beacon bg-[#34D399]' : 'bg-[#CFC9BC]'
                  }`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#6B707D]">
          {paused ? 'Paused · Hover off to resume' : 'Auto-playing workflow preview'}
        </span>
      </div>

      {/* 3 Choreographed Stage Cards */}
      <div className="grid grid-cols-1 items-stretch gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
        {/* Stage 1: Raw Doc on PC */}
        <div
          onClick={() => setPhase(0)}
          className={`relative cursor-pointer overflow-hidden rounded-xl border p-4 transition-all duration-400 ease-editorial ${
            phase === 0
              ? 'border-[#E11D48] bg-[#FFFFFF] shadow-[0_8px_24px_rgba(225,29,72,0.10)] ring-2 ring-[#E11D48]/15'
              : 'border-[#E2DDD3] bg-[#FFFFFF]/70 opacity-70 hover:opacity-100'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#BE123C]">
              <Lock className="h-3 w-3" aria-hidden="true" />
              1. Your Private Doc
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider transition-all ${
                phase === 0
                  ? 'bg-[#FFE4E6] text-[#9F1239]'
                  : 'bg-[#F3F0E9] text-[#6B707D]'
              }`}
            >
              {phase === 0 && <span className="led-beacon h-1.5 w-1.5 rounded-full bg-[#E11D48]" />}
              {phase === 0 ? 'Stays on PC' : 'Local'}
            </span>
          </div>
          <p className="mt-2.5 font-mono text-[11px] leading-relaxed text-[#2C3038]">
            Agreement with{' '}
            <span
              className={`rounded px-1 py-0.5 font-semibold transition-all duration-300 ${
                phase === 0
                  ? 'bg-[#FFE4E6] text-[#9F1239] ring-1 ring-[#FB7185]'
                  : 'bg-[#F3F0E9] text-[#4B505C]'
              }`}
            >
              Maya Lin
            </span>{' '}
            (
            <span
              className={`rounded px-1 py-0.5 font-semibold transition-all duration-300 ${
                phase === 0
                  ? 'bg-[#FFE4E6] text-[#9F1239] ring-1 ring-[#FB7185]'
                  : 'bg-[#F3F0E9] text-[#4B505C]'
              }`}
            >
              maya@acme.com
            </span>
            ) — Unlimited liability, Net-90 payment.
          </p>
        </div>

        {/* Arrow 1 -> 2 */}
        <div className="hidden items-center justify-center md:flex" aria-hidden="true">
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-full border transition-all duration-300 ${
              phase === 1
                ? 'border-[#059669] bg-[#ECFDF5] text-[#059669] shadow-xs'
                : 'border-[#DDD7CB] bg-[#FFFFFF] text-[#9CA3AF]'
            }`}
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </div>

        {/* Stage 2: Local Masking (Ink Sweep) */}
        <div
          onClick={() => setPhase(1)}
          className={`relative cursor-pointer overflow-hidden rounded-xl border p-4 transition-all duration-400 ease-editorial ${
            phase === 1
              ? 'border-[#059669] bg-[#FFFFFF] shadow-[0_8px_24px_rgba(5,150,105,0.12)] ring-2 ring-[#059669]/20'
              : 'border-[#E2DDD3] bg-[#FFFFFF]/70 opacity-70 hover:opacity-100'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#065F46]">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              2. Masked Locally
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider transition-all ${
                phase === 1
                  ? 'bg-[#D1FAE5] text-[#065F46]'
                  : 'bg-[#F3F0E9] text-[#6B707D]'
              }`}
            >
              {phase === 1 && <span className="led-beacon h-1.5 w-1.5 rounded-full bg-[#059669]" />}
              0 B PII Leaked
            </span>
          </div>
          <p className="mt-2.5 font-mono text-[11px] leading-relaxed text-[#2C3038]">
            Agreement with{' '}
            <span
              key={`p1-${phase === 1 ? 'active' : 'idle'}`}
              className={`inline-block rounded bg-[#18181B] px-1.5 py-0.5 font-semibold text-[#FFFFFF] ${
                phase === 1 ? 'ink-wipe' : ''
              }`}
            >
              [PERSON_1]
            </span>{' '}
            (
            <span
              key={`e1-${phase === 1 ? 'active' : 'idle'}`}
              className={`inline-block rounded bg-[#18181B] px-1.5 py-0.5 font-semibold text-[#FFFFFF] ${
                phase === 1 ? 'ink-wipe' : ''
              }`}
            >
              [EMAIL_1]
            </span>
            ) — Unlimited liability, Net-90 payment.
          </p>
        </div>

        {/* Arrow 2 -> 3 */}
        <div className="hidden items-center justify-center md:flex" aria-hidden="true">
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-full border transition-all duration-300 ${
              phase === 2
                ? 'border-[#0284C7] bg-[#F0F9FF] text-[#0284C7] shadow-xs'
                : 'border-[#DDD7CB] bg-[#FFFFFF] text-[#9CA3AF]'
            }`}
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </div>

        {/* Stage 3: Safe AI Risk Insight */}
        <div
          onClick={() => setPhase(2)}
          className={`relative cursor-pointer overflow-hidden rounded-xl border p-4 transition-all duration-400 ease-editorial ${
            phase === 2
              ? 'border-[#0284C7] bg-[#FFFFFF] shadow-[0_8px_24px_rgba(2,132,199,0.12)] ring-2 ring-[#0284C7]/20'
              : 'border-[#E2DDD3] bg-[#FFFFFF]/70 opacity-70 hover:opacity-100'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#075985]">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              3. Safe AI Risk Triage
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider transition-all ${
                phase === 2
                  ? 'bg-[#E0F2FE] text-[#075985]'
                  : 'bg-[#F3F0E9] text-[#6B707D]'
              }`}
            >
              {phase === 2 && <span className="led-beacon h-1.5 w-1.5 rounded-full bg-[#0284C7]" />}
              {phase === 2 ? 'High Risk' : 'AI Output'}
            </span>
          </div>
          <div className={`mt-2 ${phase === 2 ? 'dossier-enter' : ''}`}>
            <p className="text-xs font-bold text-[#14161B]">
              High Risk Flagged (Offline or Cloud)
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#4B505C]">
              “Unlimited liability &amp; 90-day payment delay found — suggest capping liability at
              contract value.”
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
