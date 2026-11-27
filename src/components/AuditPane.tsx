import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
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
import { type CloudEscalationResult, type LocalTriageResult } from '../lib/hybridRouter';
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
  readonly livePhaseDetail?: string;
  readonly liveStreamText?: string;
  readonly elapsedSeconds?: number;
  readonly onCancelInference: () => void;
  readonly onDismissError: () => void;
  readonly rehydrateEnabled: boolean;
  readonly onToggleRehydrate: (enabled: boolean) => void;
  readonly onExportJson: () => void;
  readonly onExportMarkdown: () => void;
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
  const hasAnyOutput = props.localTriage !== null || props.cloudAudit !== null;

  return (
    <section
      aria-labelledby="pane-audit-heading"
      className={`flex h-full flex-col rounded-2xl border bg-[#FFFFFF] p-5 shadow-[0_1px_3px_rgba(20,22,27,0.05)] transition-colors duration-300 ease-editorial ${
        hasAnyOutput ? 'border-[#059669]/45' : 'border-[#E2DDD3]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E4DB] pb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-md border border-[#D97706]/35 bg-[#FEF3C7] text-xs font-bold text-[#92400E]">
            3
          </span>
          <h2 id="pane-audit-heading" className="text-sm font-semibold tracking-tight text-[#14161B]">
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

      {/* Live AI Execution Pipeline Trace — proves exactly WHICH engine ran & WHY */}
      {props.traceSteps.length > 0 && (
        <div
          aria-label="AI Execution Trace"
          className="mt-3.5 rounded-xl border border-[#E2DDD3] bg-[#F7F5F0] p-3.5"
        >
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#4B505C]">
            <Sparkles className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
            Live AI Pipeline Trace
          </p>
          <ol className="mt-2 space-y-1.5 text-xs">
            {props.traceSteps.map((step, idx) => (
              <li key={`trace-${idx}`} className="flex items-start gap-2">
                {step.status === 'active' ? (
                  <Loader2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-[#0369A1]"
                    aria-hidden="true"
                  />
                ) : step.status === 'fallback' ? (
                  <Info
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B45309]"
                    aria-hidden="true"
                  />
                ) : (
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0">
                  <span className="font-semibold text-[#14161B]">{step.label}: </span>
                  <span className="text-[#4B505C]">{step.detail}</span>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="mt-3.5 flex-1 space-y-3.5 overflow-y-auto pr-0.5">
        {(props.isRunningLocalTriage || props.isRunningCloudEscalation) && (
          <div
            role="status"
            aria-live="polite"
            className="dossier-enter space-y-2.5 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-3.5 text-xs text-[#075985]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#0369A1]" aria-hidden="true" />
                <div>
                  <p className="font-semibold text-[#0C4A6E]">
                    {props.isRunningCloudEscalation
                      ? 'Cloud Deep Audit in Progress'
                      : 'On-Device GPU AI in Progress'}
                    {props.elapsedSeconds !== undefined && props.elapsedSeconds > 0
                      ? ` · ${props.elapsedSeconds.toFixed(1)}s`
                      : ''}
                  </p>
                  <p className="text-[11px] text-[#075985]">
                    {props.livePhaseDetail && props.livePhaseDetail.length > 0
                      ? props.livePhaseDetail
                      : props.isRunningCloudEscalation
                        ? 'Sending sanitized text only through Firebase App Check…'
                        : 'Preparing local PII redaction and on-device model…'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={props.onCancelInference}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-2.5 text-[11px] font-semibold text-[#9F1239] hover:bg-[#FFE4E6]"
              >
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Cancel
              </button>
            </div>

            {props.liveStreamText && props.liveStreamText.trim().length > 0 && (
              <div className="rounded-lg border border-[#BAE6FD] bg-[#FFFFFF] p-3">
                <p className="mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#059669]">
                  ● Live On-Device GPU Output Stream ({props.liveStreamText.length} chars)
                </p>
                <pre className="max-h-44 overflow-y-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-[#14161B]">
                  {props.liveStreamText}
                  <span className="ml-0.5 inline-block h-3 w-1.5 animate-pulse bg-[#059669]" />
                </pre>
              </div>
            )}
          </div>
        )}

        {!hasAnyOutput &&
          props.activeError === null &&
          !props.isRunningLocalTriage &&
          !props.isRunningCloudEscalation && (
            <div className="flex h-60 flex-col items-center justify-center rounded-xl border border-dashed border-[#D4CFC4] bg-[#F7F5F0]/65 p-6 text-center">
              <ShieldAlert className="h-8 w-8 text-[#6B707D]" aria-hidden="true" />
              <p className="mt-2.5 text-xs font-semibold text-[#14161B]">
                No triage or cloud audit run yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-[#4B505C]">
                Click <strong>Run Local Redact &amp; Triage</strong> in Step 1 to run On-Device AI,
                or inspect the masked text in Step 2 and approve Cloud Deep Audit.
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
