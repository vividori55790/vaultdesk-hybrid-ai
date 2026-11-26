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
            className="mx-0.5 rounded border border-amber-400/50 bg-amber-500/20 px-1 py-0.5 font-semibold text-amber-200"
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
        className: 'border-rose-500/70 bg-rose-500/20 text-rose-200',
      };
    case 'high':
      return {
        label: 'HIGH',
        className: 'border-amber-500/70 bg-amber-500/20 text-amber-200',
      };
    case 'medium':
      return {
        label: 'MEDIUM',
        className: 'border-sky-500/60 bg-sky-500/15 text-sky-200',
      };
    case 'low':
      return {
        label: 'LOW',
        className: 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200',
      };
  }
}

export function AuditPane(props: AuditPaneProps): React.JSX.Element {
  const hasAnyOutput = props.localTriage !== null || props.cloudAudit !== null;

  return (
    <section
      aria-labelledby="pane-audit-heading"
      className={`flex h-full flex-col rounded-2xl border bg-slate-900/85 p-4 shadow-lg transition ${
        hasAnyOutput ? 'border-emerald-500/40' : 'border-slate-800'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-500/20 text-xs font-bold text-amber-300">
            3
          </span>
          <h2 id="pane-audit-heading" className="text-sm font-semibold text-white">
            Hybrid AI Triage &amp; Risk Audit
          </h2>
        </div>

        {hasAnyOutput && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={props.onExportJson}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
            >
              <FileJson className="h-3 w-3 text-sky-400" aria-hidden="true" />
              JSON
            </button>
            <button
              type="button"
              onClick={props.onExportMarkdown}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
            >
              <Download className="h-3 w-3 text-emerald-400" aria-hidden="true" />
              MD Report
            </button>
          </div>
        )}
      </div>

      {/* Explicit Recoverable Error Alert */}
      {props.activeError !== null && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-rose-500/60 bg-rose-500/15 p-3 text-xs text-rose-100"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
              <div>
                <p className="font-bold">
                  [{props.activeError.code}] {props.activeError.message}
                </p>
                <p className="mt-1 text-rose-200/90">{props.activeError.recoveryHint}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={props.onDismissError}
              className="rounded border border-rose-400/40 px-2 py-0.5 text-[11px] hover:bg-rose-500/20"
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
          className="mt-3 rounded-xl border border-slate-800 bg-slate-950/90 p-3"
        >
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            Live AI Pipeline Trace
          </p>
          <ol className="mt-2 space-y-1.5 text-xs">
            {props.traceSteps.map((step, idx) => (
              <li key={`trace-${idx}`} className="flex items-start gap-2">
                {step.status === 'active' ? (
                  <Loader2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-sky-400"
                    aria-hidden="true"
                  />
                ) : step.status === 'fallback' ? (
                  <Info
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400"
                    aria-hidden="true"
                  />
                ) : (
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0">
                  <span className="font-semibold text-slate-200">{step.label}: </span>
                  <span className="text-slate-400">{step.detail}</span>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="mt-3 flex-1 space-y-3 overflow-y-auto pr-0.5">
        {(props.isRunningLocalTriage || props.isRunningCloudEscalation) && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-between gap-3 rounded-xl border border-sky-500/40 bg-sky-500/10 p-3 text-xs text-sky-100"
          >
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-sky-300" aria-hidden="true" />
              <span>
                {props.isRunningCloudEscalation
                  ? 'Running App-Check-protected Cloud Escalation (sanitized text only)...'
                  : 'Running Local Redact & On-Device Triage...'}
              </span>
            </div>
            <button
              type="button"
              onClick={props.onCancelInference}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-500/50 bg-rose-500/15 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25"
            >
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel
            </button>
          </div>
        )}

        {!hasAnyOutput &&
          props.activeError === null &&
          !props.isRunningLocalTriage &&
          !props.isRunningCloudEscalation && (
            <div className="flex h-60 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950/50 p-6 text-center">
              <ShieldAlert className="h-8 w-8 text-slate-500" aria-hidden="true" />
              <p className="mt-2 text-xs font-semibold text-slate-200">
                No triage or cloud audit run yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-400">
                Click <strong>Run Local Redact &amp; Triage</strong> in Step 1 to run On-Device AI,
                or inspect the masked text in Step 2 and approve Cloud Deep Audit.
              </p>
            </div>
          )}

        {/* Step 1: Local Triage Output Card */}
        {props.localTriage !== null && (
          <article className="rounded-xl border border-slate-700 bg-slate-950/85 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  props.localTriage.inferenceSource === 'on_device'
                    ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                    : props.localTriage.inferenceSource === 'in_cloud'
                      ? 'border-sky-400/60 bg-sky-500/15 text-sky-200'
                      : 'border-amber-400/60 bg-amber-500/15 text-amber-200'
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

              <span className="text-[11px] text-slate-400">
                {props.localTriage.latencyMs} ms · Urgency:{' '}
                <strong className="uppercase text-slate-200">
                  {props.localTriage.output.urgency}
                </strong>
              </span>
            </div>

            {!props.localTriage.aiGenerated && (
              <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                <strong>Honest Mode Note:</strong> Chrome Gemini Nano is not active in this browser
                yet, so VaultDesk transparently ran its local deterministic rule analyzer (0 B sent
                to cloud). Click <em>&ldquo;How to enable Live AI engines&rdquo;</em> above to turn
                on live Gemini Nano or Cloud Gemini.
              </p>
            )}

            <h3 className="mt-2.5 text-sm font-semibold text-white">
              {props.localTriage.output.documentType}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              {renderPossiblyRehydrated(
                props.localTriage.output.summary,
                props.entries,
                props.rehydrateEnabled,
              )}
            </p>

            <ul className="mt-2.5 space-y-1.5 text-xs text-slate-300">
              {props.localTriage.output.keyObservations.map((obs, idx) => (
                <li key={`obs-${idx}`} className="flex items-start gap-1.5">
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>{renderPossiblyRehydrated(obs, props.entries, props.rehydrateEnabled)}</span>
                </li>
              ))}
            </ul>

            <p className="mt-2.5 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-2 text-xs text-slate-200">
              <strong>Recommended Next Step:</strong> {props.localTriage.output.recommendedNextStep}
            </p>
            <p className="mt-2 text-[10px] text-slate-500">
              Engine: {props.localTriage.modelName} · {props.localTriage.disclaimer}
            </p>
          </article>
        )}

        {/* Step 2: Cloud Escalation Risk Audit Card */}
        {props.cloudAudit !== null && (
          <article className="rounded-xl border border-sky-500/40 bg-slate-950/90 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/60 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-200">
                <Cloud className="h-3 w-3" aria-hidden="true" />
                <span>AI-Generated · {props.cloudAudit.inferenceSource.toUpperCase()}</span>
              </span>

              <button
                type="button"
                aria-pressed={props.rehydrateEnabled}
                onClick={() => props.onToggleRehydrate(!props.rehydrateEnabled)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  props.rehydrateEnabled
                    ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Local Rehydration: {props.rehydrateEnabled ? 'ON' : 'OFF'}</span>
              </button>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">Cloud Deep Risk Audit</h3>
              <span
                className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                  getSeverityStyle(props.cloudAudit.audit.overallRisk).className
                }`}
              >
                {getSeverityStyle(props.cloudAudit.audit.overallRisk).label} ·{' '}
                {props.cloudAudit.audit.riskScore}/100
              </span>
            </div>

            <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
              {renderPossiblyRehydrated(
                props.cloudAudit.audit.executiveSummary,
                props.entries,
                props.rehydrateEnabled,
              )}
            </p>

            <div className="mt-3 space-y-2">
              {props.cloudAudit.audit.clauses.map((clause, idx) => {
                const sev = getSeverityStyle(clause.severity);
                return (
                  <div
                    key={`clause-${idx}`}
                    className="rounded-lg border border-slate-800 bg-slate-900/80 p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{clause.clauseTitle}</span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${sev.className}`}
                      >
                        {sev.label}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-300">
                      {renderPossiblyRehydrated(
                        clause.summary,
                        props.entries,
                        props.rehydrateEnabled,
                      )}
                    </p>
                    <p className="mt-1 text-[11px] text-emerald-300">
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
              <div className="mt-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-200">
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

            <p className="mt-2.5 text-[10px] text-slate-500">
              Model: {props.cloudAudit.modelName} ({props.cloudAudit.latencyMs} ms) ·{' '}
              {props.cloudAudit.disclaimer}
            </p>
          </article>
        )}
      </div>
    </section>
  );
}
