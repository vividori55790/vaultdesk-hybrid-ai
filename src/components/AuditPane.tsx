import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Cpu,
  Download,
  FileJson,
  Info,
  Loader2,
  Lock,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { type AppError } from '../lib/errors';
import {
  type CloudEscalationResult,
  type LocalTriageResult,
  type OnDeviceProgressEvent,
} from '../lib/hybridRouter';
import { rehydrateText, type RedactionEntry } from '../lib/piiFirewall';
import { playRedactionClick } from '../lib/studioSound';

export interface ExecutionTraceStep {
  readonly label: string;
  readonly detail: string;
  readonly status: 'done' | 'active' | 'fallback';
}

export interface AuditPaneProps {
  readonly entries: readonly RedactionEntry[];
  readonly localTriage: LocalTriageResult | null;
  readonly cloudAudit: CloudEscalationResult | null;
  readonly traceSteps: readonly ExecutionTraceStep[];
  readonly activeError: AppError | null;
  readonly isRunningLocalTriage: boolean;
  readonly isRunningCloudEscalation: boolean;
  readonly livePhase?: OnDeviceProgressEvent['phase'] | null;
  readonly livePhaseDetail?: string;
  readonly liveStreamText?: string;
  readonly elapsedSeconds?: number;
  readonly onCancelInference: () => void;
  readonly onDismissError: () => void;
  readonly rehydrateEnabled: boolean;
  readonly onToggleRehydrate: (enabled: boolean) => void;
  readonly onExportJson: () => void;
  readonly onExportMarkdown: () => void;
  readonly onBackToFirewall?: () => void;
}

const GPU_STAGES: ReadonlyArray<{
  readonly id: 'load' | 'prefill' | 'generate' | 'verify';
  readonly title: string;
  readonly sub: string;
}> = [
  { id: 'load', title: 'Load GPU Model', sub: 'Gemma 4 / Nano' },
  { id: 'prefill', title: 'Read Masked Doc', sub: 'KV Cache Prefill' },
  { id: 'generate', title: 'Generate Audit', sub: 'Live GPU Stream' },
  { id: 'verify', title: 'Verify Output', sub: 'Schema & 0 B PII' },
];

const CLOUD_STAGES: ReadonlyArray<{
  readonly id: 'load' | 'prefill' | 'generate' | 'verify';
  readonly title: string;
  readonly sub: string;
}> = [
  { id: 'load', title: 'Verify App Check', sub: 'Firebase Attestation' },
  { id: 'prefill', title: 'Send Masked Text', sub: '0 B PII · 0 B Image' },
  { id: 'generate', title: 'Cloud Gemini Audit', sub: 'Live Cloud Stream' },
  { id: 'verify', title: 'Validate & Restore', sub: 'Zod Schema & Vault' },
];

function getActiveStageIndex(
  phase: OnDeviceProgressEvent['phase'] | null | undefined,
): number {
  switch (phase) {
    case 'probing':
    case 'loading_gpu':
      return 0;
    case 'prefill':
      return 1;
    case 'generating':
      return 2;
    case 'validating':
      return 3;
    default:
      return 0;
  }
}

function renderPossiblyRehydrated(
  text: string,
  entries: readonly RedactionEntry[],
  rehydrateEnabled: boolean,
): React.JSX.Element {
  if (!rehydrateEnabled) {
    return <span>{text}</span>;
  }
  const res = rehydrateText(text, entries);
  return (
    <>
      {res.segments.map((seg, idx) =>
        seg.kind === 'restored' ? (
          <span
            key={`${seg.token ?? 'restored'}-${idx}`}
            title={`Locally rehydrated from ${seg.token ?? 'token'} (never sent to cloud)`}
            className="mx-0.5 rounded border border-[#D97706]/45 bg-[#FEF3C7] px-1 py-0.5 font-semibold text-[#92400E]"
          >
            {seg.text}
          </span>
        ) : (
          <span key={`p-${idx}`}>{seg.text}</span>
        ),
      )}
    </>
  );
}

function getSeverityStyle(severity: 'low' | 'medium' | 'high' | 'critical'): {
  readonly label: string;
  readonly className: string;
} {
  switch (severity) {
    case 'critical':
      return {
        label: 'CRITICAL',
        className: 'border-[#FDA4AF] bg-[#FFE4E6] text-[#9F1239]',
      };
    case 'high':
      return {
        label: 'HIGH',
        className: 'border-[#FDBA74] bg-[#FFEDD5] text-[#9A3412]',
      };
    case 'medium':
      return {
        label: 'MEDIUM',
        className: 'border-[#7DD3FC] bg-[#E0F2FE] text-[#075985]',
      };
    case 'low':
      return {
        label: 'LOW',
        className: 'border-[#6EE7B7] bg-[#D1FAE5] text-[#065F46]',
      };
  }
}

export function AuditPane(props: AuditPaneProps): React.JSX.Element {
  const [traceExpanded, setTraceExpanded] = useState(false);
  const hasAnyOutput = props.localTriage !== null || props.cloudAudit !== null;
  const isRunning = props.isRunningLocalTriage || props.isRunningCloudEscalation;
  const activeStageIdx = getActiveStageIndex(props.livePhase);
  const pipelineStages = props.isRunningCloudEscalation ? CLOUD_STAGES : GPU_STAGES;

  return (
    <section
      aria-labelledby="pane-audit-heading"
      className={`flex h-full flex-col rounded-2xl border bg-[#FFFFFF] p-5 shadow-[0_1px_3px_rgba(20,22,27,0.05)] transition-colors duration-300 ease-editorial ${
        hasAnyOutput ? 'border-[#059669]/45' : 'border-[#E2DDD3]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E4DB] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {props.onBackToFirewall && (
            <button
              type="button"
              onClick={props.onBackToFirewall}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#D4CFC4] bg-[#F7F5F0] px-2 text-[11px] font-semibold text-[#3F4450] transition-colors hover:bg-[#ECE8DF] hover:text-[#14161B]"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              <span>2. Firewall</span>
            </button>
          )}
          <span className="flex h-6 w-6 items-center justify-center rounded-md border border-[#D97706]/35 bg-[#FEF3C7] text-xs font-bold text-[#92400E]">
            3
          </span>
          <h2
            id="pane-audit-heading"
            className="font-editorial text-base font-semibold tracking-tight text-[#14161B]"
          >
            Hybrid AI Triage &amp; Risk Audit
          </h2>
        </div>

        {hasAnyOutput && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                playRedactionClick(true);
                props.onExportJson();
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#D4CFC4] bg-[#F7F5F0] px-2.5 text-[11px] font-semibold text-[#14161B] transition-colors duration-200 ease-editorial hover:bg-[#ECE8DF]"
            >
              <FileJson className="h-3.5 w-3.5 text-[#0369A1]" aria-hidden="true" />
              JSON
            </button>
            <button
              type="button"
              onClick={() => {
                playRedactionClick(true);
                props.onExportMarkdown();
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#D4CFC4] bg-[#F7F5F0] px-2.5 text-[11px] font-semibold text-[#14161B] transition-colors duration-200 ease-editorial hover:bg-[#ECE8DF]"
            >
              <Download className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
              MD Report
            </button>
          </div>
        )}
      </div>

      {/* Explicit Recoverable Error Alert */}
      {props.activeError !== null && (
        <div
          role="alert"
          className="dossier-enter mt-3.5 rounded-xl border border-[#FDA4AF] bg-[#FFF1F2] p-3.5 text-xs text-[#9F1239]"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#BE123C]" aria-hidden="true" />
              <div>
                <p className="font-bold">
                  [{props.activeError.code}] {props.activeError.message}
                </p>
                <p className="mt-1 text-[#881337]">{props.activeError.recoveryHint}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={props.onDismissError}
              className="rounded-lg border border-[#FDA4AF] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-semibold text-[#9F1239] hover:bg-[#FFE4E6]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="mt-3.5 flex-1 space-y-3.5 overflow-y-auto pr-0.5">
        {/* Single Animated 4-Stage Visual GPU Progress Track (Zero repetitive text!) */}
        {isRunning && (
          <div
            role="status"
            aria-live="polite"
            className="dossier-enter space-y-4 rounded-2xl border border-[#BAE6FD] bg-[#F8FCFF] p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="led-beacon h-2.5 w-2.5 rounded-full bg-[#0284C7]" />
                <span className="text-sm font-bold text-[#0C4A6E]">
                  {props.isRunningCloudEscalation
                    ? 'Cloud Deep Audit Running'
                    : 'On-Device GPU AI Running'}
                </span>
                <span className="rounded-full border border-[#BAE6FD] bg-[#FFFFFF] px-2.5 py-0.5 font-mono text-xs font-bold text-[#0369A1]">
                  {(props.elapsedSeconds ?? 0).toFixed(1)}s
                </span>
              </div>
              <button
                type="button"
                onClick={props.onCancelInference}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-3 text-[11px] font-semibold text-[#9F1239] hover:bg-[#FFE4E6]"
              >
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Cancel
              </button>
            </div>

            {/* Animated 4-Node Visual Pipeline */}
            <div className="relative grid grid-cols-2 gap-3 sm:grid-cols-4">
              {pipelineStages.map((stage, idx) => {
                const isDone = idx < activeStageIdx;
                const isActive = idx === activeStageIdx;
                return (
                  <div
                    key={stage.id}
                    className={`relative overflow-hidden rounded-xl border p-3 transition-all duration-300 ${
                      isActive
                        ? 'border-[#0284C7] bg-[#FFFFFF] shadow-[0_6px_18px_rgba(2,132,199,0.12)] ring-2 ring-[#0284C7]/20'
                        : isDone
                          ? 'border-[#059669]/40 bg-[#ECFDF5]'
                          : 'border-[#E2DDD3] bg-[#F7F5F0]/70 opacity-60'
                    }`}
                  >
                    {isActive && <div className="hero-scan-beam" aria-hidden="true" />}
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                          isDone
                            ? 'bg-[#059669] text-[#FFFFFF]'
                            : isActive
                              ? 'bg-[#0284C7] text-[#FFFFFF]'
                              : 'bg-[#DDD7CB] text-[#5A5F6D]'
                        }`}
                      >
                        {isDone ? (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : isActive ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          idx + 1
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#14161B]">{stage.title}</p>
                        <p className="truncate text-[10px] text-[#5A5F6D]">{stage.sub}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Single Active Status Line */}
            <p className="text-[11px] text-[#075985]">
              {props.livePhaseDetail && props.livePhaseDetail.length > 0
                ? props.livePhaseDetail
                : props.isRunningCloudEscalation
                  ? 'Sending masked text only through Firebase App Check…'
                  : 'Running strictly on your local GPU (0 B sent to cloud)…'}
            </p>

            {props.liveStreamText && props.liveStreamText.trim().length > 0 && (
              <div className="rounded-xl border border-[#BAE6FD] bg-[#FFFFFF] p-3">
                <p
                  className={`mb-1 font-mono text-[10px] font-bold uppercase tracking-wider ${
                    props.isRunningCloudEscalation ? 'text-[#0369A1]' : 'text-[#059669]'
                  }`}
                >
                  {props.isRunningCloudEscalation
                    ? `● Live Cloud Gemini Output Stream (${props.liveStreamText.length} chars)`
                    : `● Live On-Device GPU Output Stream (${props.liveStreamText.length} chars)`}
                </p>
                <pre className="max-h-44 overflow-y-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-[#14161B]">
                  {props.liveStreamText}
                  <span
                    className={`ml-0.5 inline-block h-3 w-1.5 animate-pulse ${
                      props.isRunningCloudEscalation ? 'bg-[#0369A1]' : 'bg-[#059669]'
                    }`}
                  />
                </pre>
              </div>
            )}
          </div>
        )}

        {/* Completed Execution Provenance Trace — collapsed by default to keep audit report crisp */}
        {!isRunning && props.traceSteps.length > 0 && (
          <div
            aria-label="AI Execution Trace"
            className="rounded-xl border border-[#E2DDD3] bg-[#F7F5F0]"
          >
            <button
              type="button"
              aria-expanded={traceExpanded}
              onClick={() => setTraceExpanded((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-[11px] font-semibold text-[#4B505C] transition-colors hover:text-[#14161B]"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                <span className="font-bold uppercase tracking-[0.06em]">
                  Live AI Pipeline Trace
                </span>
                <span className="rounded-full border border-[#DDD7CB] bg-[#FFFFFF] px-2 py-0.5 font-mono text-[10px] font-medium text-[#065F46]">
                  {props.traceSteps.length} steps verified
                </span>
              </span>
              {traceExpanded ? (
                <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
            </button>
            {traceExpanded && (
              <ol className="dossier-enter space-y-1.5 border-t border-[#E5E0D6] px-3.5 py-2.5 text-[11px]">
                {props.traceSteps.map((step, idx) => (
                  <li key={`trace-${idx}`} className="flex items-start gap-1.5">
                    {step.status === 'fallback' ? (
                      <Info className="mt-0.5 h-3 w-3 shrink-0 text-[#B45309]" aria-hidden="true" />
                    ) : (
                      <CheckCircle2
                        className="mt-0.5 h-3 w-3 shrink-0 text-[#059669]"
                        aria-hidden="true"
                      />
                    )}
                    <div>
                      <span className="font-semibold text-[#14161B]">{step.label}: </span>
                      <span className="text-[#4B505C]">{step.detail}</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}

        {!hasAnyOutput && props.activeError === null && !isRunning && (
          <div className="flex h-60 flex-col items-center justify-center rounded-xl border border-dashed border-[#D4CFC4] bg-[#F7F5F0]/65 p-6 text-center">
            <ShieldAlert className="h-8 w-8 text-[#6B707D]" aria-hidden="true" />
            <p className="mt-2.5 text-xs font-semibold text-[#14161B]">
              No AI audit run yet
            </p>
            <p className="mt-1 max-w-xs text-xs text-[#4B505C]">
              Review your masked document in <strong>Step 2</strong> and click{' '}
              <strong>Run Local Redact &amp; Triage</strong> or{' '}
              <strong>Approve &amp; Run Cloud Deep Audit</strong>.
            </p>
          </div>
        )}

        {/* Step 1: Local Triage Output Card */}
        {props.localTriage !== null && (
          <article className="dossier-enter rounded-xl border border-[#DDD7CB] bg-[#FAFAF7] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  props.localTriage.inferenceSource === 'on_device'
                    ? 'border-[#6EE7B7] bg-[#D1FAE5] text-[#065F46]'
                    : props.localTriage.inferenceSource === 'in_cloud'
                      ? 'border-[#7DD3FC] bg-[#E0F2FE] text-[#075985]'
                      : 'border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]'
                }`}
              >
                {props.localTriage.inferenceSource === 'on_device' ? (
                  <Cpu className="h-3 w-3" aria-hidden="true" />
                ) : props.localTriage.inferenceSource === 'in_cloud' ? (
                  <Cloud className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <Lock className="h-3 w-3" aria-hidden="true" />
                )}
                <span>
                  {props.localTriage.aiGenerated
                    ? `AI-Generated · ${props.localTriage.inferenceSource.toUpperCase()}`
                    : 'LOCAL_DETERMINISTIC_ONLY'}
                </span>
              </span>

              <span className="font-mono text-[11px] text-[#4B505C]">
                {props.localTriage.latencyMs} ms · Urgency:{' '}
                <strong className="uppercase text-[#14161B]">
                  {props.localTriage.output.urgency}
                </strong>
              </span>
            </div>

            {!props.localTriage.aiGenerated && (
              <p className="mt-2.5 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[11px] text-[#92400E]">
                <strong>Honest Mode Note:</strong>{' '}
                {props.localTriage.fallbackReason ??
                  'Chrome Gemini Nano is not active in this browser yet, so VaultDesk transparently ran its local deterministic rule analyzer (0 B sent to cloud).'}
              </p>
            )}

            <h3 className="mt-3 text-sm font-semibold text-[#14161B]">
              {props.localTriage.output.documentType}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#3F4450]">
              {renderPossiblyRehydrated(
                props.localTriage.output.summary,
                props.entries,
                props.rehydrateEnabled,
              )}
            </p>

            <ul className="mt-3 space-y-1.5 text-xs text-[#3F4450]">
              {props.localTriage.output.keyObservations.map((obs, idx) => (
                <li key={`obs-${idx}`} className="flex items-start gap-2">
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]"
                    aria-hidden="true"
                  />
                  <span>{renderPossiblyRehydrated(obs, props.entries, props.rehydrateEnabled)}</span>
                </li>
              ))}
            </ul>

            <p className="mt-3 rounded-lg border border-[#E2DDD3] bg-[#FFFFFF] px-3 py-2 text-xs text-[#14161B]">
              <strong>Recommended Next Step:</strong> {props.localTriage.output.recommendedNextStep}
            </p>
            <p className="mt-2.5 text-[10px] text-[#5A5F6D]">
              Engine: {props.localTriage.modelName} · {props.localTriage.disclaimer}
            </p>

            {/* Safe Escalation Bridge: Cloud ALWAYS goes through Step 2 Firewall first! */}
            {props.cloudAudit === null && props.onBackToFirewall && (
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-2.5 text-xs">
                <span className="text-[#075985]">
                  Want deeper clause-by-clause <strong>Cloud AI</strong> analysis? Masking in Step 2
                  is required first.
                </span>
                <button
                  type="button"
                  onClick={props.onBackToFirewall}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#0369A1] px-3 text-[11px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#075985]"
                >
                  <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Review &amp; Mask in Step 2 →</span>
                </button>
              </div>
            )}
          </article>
        )}

        {/* Step 2: Cloud Escalation Risk Audit Card */}
        {props.cloudAudit !== null && (
          <article className="dossier-enter rounded-xl border border-[#7DD3FC] bg-[#F8FCFF] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#7DD3FC] bg-[#E0F2FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#075985]">
                <Cloud className="h-3 w-3" aria-hidden="true" />
                <span>AI-Generated · {props.cloudAudit.inferenceSource.toUpperCase()}</span>
              </span>

              <button
                type="button"
                aria-pressed={props.rehydrateEnabled}
                onClick={() => {
                  playRedactionClick(!props.rehydrateEnabled);
                  props.onToggleRehydrate(!props.rehydrateEnabled);
                }}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors duration-200 ease-editorial ${
                  props.rehydrateEnabled
                    ? 'border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]'
                    : 'border-[#D4CFC4] bg-[#FFFFFF] text-[#3F4450] hover:bg-[#F7F5F0]'
                }`}
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Local Rehydration: {props.rehydrateEnabled ? 'ON' : 'OFF'}</span>
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#14161B]">Cloud Deep Risk Audit</h3>
              <span
                className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold ${
                  getSeverityStyle(props.cloudAudit.audit.overallRisk).className
                }`}
              >
                {getSeverityStyle(props.cloudAudit.audit.overallRisk).label} ·{' '}
                {props.cloudAudit.audit.riskScore}/100
              </span>
            </div>

            <p className="mt-1.5 text-xs leading-relaxed text-[#3F4450]">
              {renderPossiblyRehydrated(
                props.cloudAudit.audit.executiveSummary,
                props.entries,
                props.rehydrateEnabled,
              )}
            </p>

            <div className="mt-3 space-y-2.5">
              {props.cloudAudit.audit.clauses.map((clause, idx) => {
                const sev = getSeverityStyle(clause.severity);
                return (
                  <div
                    key={`clause-${idx}`}
                    className="rounded-xl border border-[#E2DDD3] bg-[#FFFFFF] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#14161B]">{clause.clauseTitle}</span>
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${sev.className}`}
                      >
                        {sev.label}
                      </span>
                    </div>
                    <p className="mt-1 text-[#3F4450]">
                      {renderPossiblyRehydrated(
                        clause.summary,
                        props.entries,
                        props.rehydrateEnabled,
                      )}
                    </p>
                    <p className="mt-1.5 text-[11px] text-[#065F46]">
                      <strong>Mitigation / Check:</strong>{' '}
                      {renderPossiblyRehydrated(
                        clause.negotiationTip,
                        props.entries,
                        props.rehydrateEnabled,
                      )}
                    </p>
                  </div>
                );
              })}
            </div>

            {props.cloudAudit.audit.missingContextWarnings.length > 0 && (
              <div className="mt-3 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-2.5 text-[11px] text-[#92400E]">
                <p className="flex items-center gap-1 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Missing Context Notes
                </p>
                <ul className="mt-1 list-disc pl-4">
                  {props.cloudAudit.audit.missingContextWarnings.map((warn, i) => (
                    <li key={`warn-${i}`}>{warn}</li>
                  ))}
                </ul>
              </div>
            )}

            <p className="mt-3 text-[10px] text-[#5A5F6D]">
              Model: {props.cloudAudit.modelName} ({props.cloudAudit.latencyMs} ms) ·{' '}
              {props.cloudAudit.disclaimer}
            </p>
          </article>
        )}
      </div>
    </section>
  );
}
