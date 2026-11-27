import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Cpu,
  FileCheck2,
  Lock,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

/**
 * Continuous 3D layered visual storyboard cycling across 3 document domains
 * (Legal Contract -> Clinic Note -> Finance Ledger) so first-time users immediately see:
 *   Left: Tilted raw private doc behind + masked & de-specificized shield card stacked in front
 *   Center: 0 B PII Firewall + animated On-Device AI / LLM core
 *   Right: Generated Risk Audit Report
 */
type StoryBeat = 0 | 1 | 2 | 3 | 4;

interface HeroScenario {
  readonly id: string;
  readonly domain: string;
  readonly rows: ReadonlyArray<{
    readonly key: string;
    readonly raw: string;
    readonly masked: string;
    readonly kind: 'pii' | 'semantic' | 'clause';
  }>;
  readonly reportBadge: string;
  readonly reportTone: 'amber' | 'sky';
  readonly reportTitle: string;
  readonly reportLines: readonly [string, string];
}

const SCENARIOS: readonly HeroScenario[] = [
  {
    id: 'contract',
    domain: 'Legal Contract',
    rows: [
      { key: 'Name', raw: 'Maya Lin', masked: '[PERSON_1]', kind: 'pii' },
      { key: 'Email', raw: 'maya@acme.com', masked: '[EMAIL_1]', kind: 'pii' },
      {
        key: 'Action',
        raw: 'wired $47,382',
        masked: '[TRANSFER_1] [~50K_1]',
        kind: 'semantic',
      },
      {
        key: 'Clause',
        raw: 'Unlimited Liability · Net-90',
        masked: 'Unlimited Liability · Net-90',
        kind: 'clause',
      },
    ],
    reportBadge: 'High Risk',
    reportTone: 'amber',
    reportTitle: 'Contract Risk Audit',
    reportLines: ['Cap liability at total contract fee', 'Negotiate Net-90 down to Net-30'],
  },
  {
    id: 'health',
    domain: 'Clinic Note',
    rows: [
      { key: 'Patient', raw: 'Jimin Park', masked: '[PERSON_1]', kind: 'pii' },
      { key: 'ID', raw: '990101-1234567', masked: '[KR_RRN_1]', kind: 'pii' },
      {
        key: 'Event',
        raw: 'diagnosed 2026-03-14',
        masked: '[CLINICAL_EVAL_1] [Q1_2026]',
        kind: 'semantic',
      },
      {
        key: 'Note',
        raw: 'Follow-up MRI in 14d',
        masked: 'Follow-up MRI in 14d',
        kind: 'clause',
      },
    ],
    reportBadge: 'Follow-Up',
    reportTone: 'sky',
    reportTitle: 'Clinical Summary Report',
    reportLines: ['Schedule imaging check within 14 days', 'Verify specialist referral notes'],
  },
  {
    id: 'finance',
    domain: 'Card Ledger',
    rows: [
      { key: 'Holder', raw: 'Casey Rivera', masked: '[PERSON_1]', kind: 'pii' },
      { key: 'Card', raw: '4111-••••-1111', masked: '[CARD_1]', kind: 'pii' },
      {
        key: 'Entry',
        raw: 'remitted $12,450',
        masked: '[TRANSFER_1] [~10K_1]',
        kind: 'semantic',
      },
      {
        key: 'Flag',
        raw: 'Duplicate charge ×2',
        masked: 'Duplicate charge ×2',
        kind: 'clause',
      },
    ],
    reportBadge: 'Policy Flag',
    reportTone: 'amber',
    reportTitle: 'Expense Audit Report',
    reportLines: ['Duplicate vendor billing detected (×2)', 'Verify approval threshold policy'],
  },
];

export interface HeroPrivacyShowcaseProps {
  readonly onScenarioChange?: (domain: string) => void;
}

export function HeroPrivacyShowcase(props: HeroPrivacyShowcaseProps): React.JSX.Element {
  const [scenarioIdx, setScenarioIdx] = useState(0);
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
  const [isPaused, setIsPaused] = useState(false);

  const scenario = SCENARIOS[scenarioIdx] ?? SCENARIOS[0]!;
  const { onScenarioChange } = props;

  useEffect(() => {
    onScenarioChange?.(scenario.domain);
  }, [onScenarioChange, scenario.domain]);

  useEffect(() => {
    if (
      isPaused ||
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    ) {
      return;
    }

    setBeat(0);
    const t1 = window.setTimeout(() => setBeat(1), 1050);
    const t2 = window.setTimeout(() => setBeat(2), 2300);
    const t3 = window.setTimeout(() => setBeat(3), 3500);
    const tExit = window.setTimeout(() => setBeat(4), 5600);
    const tNext = window.setTimeout(() => {
      setScenarioIdx((prev) => (prev + 1) % SCENARIOS.length);
    }, 6150);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(tExit);
      window.clearTimeout(tNext);
    };
  }, [scenarioIdx, isPaused]);

  const isExiting = beat === 4;
  const isMasked = beat >= 1 && !isExiting;
  const isScanning = beat === 1;
  const isAiRunning = beat === 2;
  const isCrossingWall = beat >= 2 && !isExiting;
  const isResolved = beat === 3;

  return (
    <div
      aria-label="Continuous 3D demonstration of VaultDesk masking diverse private documents locally before On-Device AI / LLM generates an audit report"
      className="hero-3d-stage relative mx-auto mt-7 w-full max-w-[1260px] px-1 py-2"
    >
      {/* Top Scenario Switcher Dots + Pause Toggle */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {SCENARIOS.map((item, idx) => {
            const active = idx === scenarioIdx;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setScenarioIdx(idx);
                  setBeat(isPaused ? 3 : 0);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all duration-200 ${
                  active
                    ? 'border-[#14161B] bg-[#14161B] text-[#FFFFFF] shadow-xs'
                    : 'border-[#DDD7CB] bg-[#FFFFFF]/90 text-[#5A5F6D] hover:border-[#14161B]/40 hover:text-[#14161B]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-[#34D399]' : 'bg-[#CFC9BC]'}`}
                  aria-hidden="true"
                />
                {item.domain}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            setIsPaused((prev) => {
              const next = !prev;
              if (next) setBeat(3);
              return next;
            });
          }}
          aria-label={isPaused ? 'Resume animation' : 'Pause animation'}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD7CB] bg-[#FFFFFF]/90 px-2.5 py-1 text-[11px] font-semibold text-[#4B505C] transition-colors hover:border-[#14161B] hover:text-[#14161B]"
        >
          {isPaused ? (
            <>
              <Play className="h-3 w-3" aria-hidden="true" />
              Play
            </>
          ) : (
            <>
              <Pause className="h-3 w-3" aria-hidden="true" />
              Pause
            </>
          )}
        </button>
      </div>

      {/* Expansive Adaptive 3-Part Stage: [Stacked Raw + Shield Cards] -> [Animated AI/LLM Bridge] -> [Generated Report] */}
      <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-[1.15fr_auto_1.1fr] lg:gap-10">
        {/* LEFT: 3D Layered Dossier Stack (Always mounted for silky cross-glide!) */}
        <div
          className={`relative mx-auto w-full max-w-[440px] pb-3.5 pt-1.5 transition-all duration-500 ease-editorial ${
            isExiting ? 'translate-y-1.5 scale-[0.985] opacity-0' : 'translate-y-0 scale-100 opacity-100'
          }`}
        >
          {/* BACK LAYER: Raw Private Document (Tilts diagonally as shield locks in front) */}
          <div
            className={`relative rounded-2xl border p-4 transition-all duration-700 ease-editorial sm:p-5 ${
              isMasked
                ? '-translate-x-2 -translate-y-2 -rotate-3 border-[#FDA4AF]/80 bg-[#FFF5F5]/95 opacity-80 shadow-[0_8px_22px_rgba(159,18,57,0.09)]'
                : 'rotate-0 border-[#D4CFC4] bg-[#FFFFFF] shadow-[0_14px_30px_rgba(20,22,27,0.09)]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 pb-2.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#3F4450]">
                <Lock className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                {scenario.domain}
              </span>
              <span className="rounded-full bg-[#FFE4E6] px-2.5 py-0.5 text-[10px] font-bold text-[#9F1239]">
                Raw PII
              </span>
            </div>

            <div className="space-y-2 border-t border-[#ECE8DF] pt-3 font-mono text-xs">
              {scenario.rows.map((row) => (
                <div key={`raw-${row.key}`} className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#6B707D]">{row.key}</span>
                  <span
                    className={`truncate rounded px-2 py-0.5 font-semibold transition-all duration-500 ${
                      row.kind === 'pii'
                        ? 'bg-[#FFE4E6] text-[#9F1239]'
                        : row.kind === 'semantic'
                          ? 'bg-[#FEF3C7] text-[#92400E]'
                          : 'bg-[#F7F5F0] font-sans text-xs text-[#14161B]'
                    }`}
                  >
                    {row.raw}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* FRONT LAYER: Masked & De-Specificity Shield Card (Stays mounted & glides smoothly in/out!) */}
          <div
            aria-hidden={!isMasked}
            className={`absolute inset-0 overflow-hidden rounded-2xl border border-[#059669]/65 bg-[#FFFFFF] p-4 shadow-[0_22px_44px_rgba(20,22,27,0.15),0_2px_8px_rgba(5,150,105,0.12)] transition-all duration-700 ease-editorial sm:p-5 ${
              isMasked
                ? 'translate-x-2 translate-y-2.5 rotate-0 scale-100 opacity-100'
                : 'pointer-events-none translate-x-6 -translate-y-3 rotate-3 scale-[1.02] opacity-0'
            }`}
          >
            {isScanning && <div key={`scan-${scenario.id}`} className="hero-scan-beam" aria-hidden="true" />}

            <div className="flex items-center justify-between gap-2 pb-2.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#065F46]">
                <ShieldCheck className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                Shielded Layer
              </span>
              <span className="rounded-full bg-[#D1FAE5] px-2.5 py-0.5 text-[10px] font-bold text-[#065F46]">
                0 B PII
              </span>
            </div>

            <div className="space-y-2 border-t border-[#ECE8DF] pt-3 font-mono text-xs">
              {scenario.rows.map((row) => (
                <div key={`mask-${row.key}`} className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#6B707D]">{row.key}</span>
                  {row.kind === 'pii' ? (
                    <span className="rounded bg-[#18181B] px-2 py-0.5 font-semibold text-[#FFFFFF] transition-all duration-500">
                      {row.masked}
                    </span>
                  ) : row.kind === 'semantic' ? (
                    <span className="rounded border border-[#6366F1]/40 bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-semibold text-[#3730A3] transition-all duration-500">
                      {row.masked}
                    </span>
                  ) : (
                    <span
                      className={`truncate rounded px-2 py-0.5 font-sans text-xs font-semibold transition-colors duration-500 ${
                        isResolved
                          ? 'bg-[#FEF3C7] text-[#92400E]'
                          : 'bg-[#F7F5F0] text-[#14161B]'
                      }`}
                    >
                      {row.masked}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* CENTER: Animated AI / LLM Processing Bridge */}
        <div className="flex flex-row items-center justify-center gap-2 md:flex-col">
          <div
            className={`relative flex flex-col items-center gap-1.5 rounded-2xl border px-4 py-3.5 text-center transition-all duration-300 ease-editorial ${
              isAiRunning
                ? 'scale-105 border-[#0284C7] bg-[#F0F9FF] shadow-[0_10px_28px_rgba(2,132,199,0.22)] ring-2 ring-[#0284C7]/25'
                : isResolved
                  ? 'border-[#059669]/60 bg-[#ECFDF5] shadow-sm'
                  : 'border-[#DDD7CB] bg-[#FFFFFF] shadow-2xs'
            }`}
          >
            <div className="flex items-center gap-2">
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition-colors duration-300 ${
                  isAiRunning
                    ? 'bg-[#0284C7] text-[#FFFFFF]'
                    : isResolved
                      ? 'bg-[#059669] text-[#FFFFFF]'
                      : 'bg-[#F7F5F0] text-[#5A5F6D]'
                }`}
              >
                {isAiRunning ? (
                  <Sparkles className="h-4 w-4 animate-pulse" aria-hidden="true" />
                ) : (
                  <Cpu className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
              <ArrowRight
                className={`h-4 w-4 rotate-90 transition-transform duration-300 md:rotate-0 ${
                  isAiRunning
                    ? 'translate-x-0.5 text-[#0284C7]'
                    : isResolved
                      ? 'text-[#059669]'
                      : 'text-[#9CA3AF]'
                }`}
                aria-hidden="true"
              />
            </div>

            <span className="font-mono text-[11px] font-bold tracking-tight text-[#14161B]">
              Local AI / LLM
            </span>
            <span className="text-[10px] font-medium text-[#5A5F6D]">
              {isAiRunning ? 'Analyzing…' : 'Nano · Cloud'}
            </span>
          </div>
        </div>

        {/* RIGHT: Elevated 3D Generated Audit Report Card (Silky opacity & depth transition) */}
        <div
          className={`mx-auto flex min-h-[214px] w-full max-w-[440px] flex-col justify-between rounded-2xl border p-5 transition-all duration-700 ease-editorial ${
            isExiting
              ? 'translate-y-1.5 scale-[0.985] border-[#E2DDD3] bg-[#FFFFFF]/60 opacity-0'
              : isResolved
                ? '-translate-y-0.5 border-[#0284C7] bg-[#FFFFFF] opacity-100 shadow-[0_20px_40px_rgba(2,132,199,0.14)]'
                : isCrossingWall
                  ? 'border-[#BAE6FD] bg-[#F0F9FF]/85 opacity-100 shadow-sm'
                  : 'border-dashed border-[#D4CFC4] bg-[#FFFFFF]/70 opacity-90'
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#ECE8DF] pb-2.5">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-[#075985]">
              <FileCheck2 className="h-4 w-4" aria-hidden="true" />
              Generated Report
            </span>
            {isResolved && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                  scenario.reportTone === 'amber'
                    ? 'border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]'
                    : 'border-[#7DD3FC] bg-[#E0F2FE] text-[#075985]'
                }`}
              >
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                {scenario.reportBadge}
              </span>
            )}
          </div>

          {!isCrossingWall ? (
            <div className="my-auto flex flex-col items-center justify-center gap-2 py-6 text-center">
              <span className="h-1.5 w-20 rounded-full bg-[#E5E0D6]" />
              <span className="text-xs text-[#6B707D]">Waiting for shielded text…</span>
            </div>
          ) : !isResolved ? (
            <div className="my-auto space-y-2.5 py-4">
              <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-[#0369A1]">
                <Sparkles className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" />
                <span>LLM generating risk report…</span>
              </div>
              <div className="h-2.5 w-4/5 animate-pulse rounded-full bg-[#BAE6FD]" />
              <div className="h-2.5 w-3/5 animate-pulse rounded-full bg-[#E0F2FE]" />
            </div>
          ) : (
            <div key={`report-${scenario.id}`} className="dossier-enter mt-3 space-y-2">
              <p className="font-editorial text-base font-semibold text-[#14161B]">
                {scenario.reportTitle}
              </p>
              <ul className="space-y-1.5 text-xs text-[#3F4450]">
                {scenario.reportLines.map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#059669]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
              <span className="inline-block pt-1.5 font-mono text-[11px] font-semibold text-[#065F46]">
                ✓ AI-Generated · 0 B raw PII leaked
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
