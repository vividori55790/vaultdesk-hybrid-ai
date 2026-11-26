import { useState, type FormEvent } from 'react';
import {
  Cloud,
  Code2,
  Columns2,
  Eye,
  Loader2,
  Lock,
  Plus,
  ShieldCheck,
  Tag,
  X,
} from 'lucide-react';
import { type FirewallSession } from '../lib/piiFirewall';

export interface FirewallPaneProps {
  readonly session: FirewallSession;
  readonly manualTerms: readonly string[];
  readonly suggestedManualTerm: string | null;
  readonly onAddManualTerm: (term: string) => void;
  readonly onRemoveManualTerm: (term: string) => void;
  readonly onToggleToken: (token: string) => void;
  readonly isOnline: boolean;
  readonly firebaseConfigured: boolean;
  readonly isRunningCloudEscalation: boolean;
  readonly onRunCloudEscalation: () => void;
}

export function FirewallPane(props: FirewallPaneProps): React.JSX.Element {
  const [viewMode, setViewMode] = useState<'diff' | 'split' | 'json'>('diff');
  const [customInput, setCustomInput] = useState('');

  const handleAddSubmit = (event: FormEvent): void => {
    event.preventDefault();
    const trimmed = customInput.trim();
    if (trimmed.length >= 2) {
      props.onAddManualTerm(trimmed);
      setCustomInput('');
    }
  };

  const canEscalate =
    props.isOnline &&
    props.session.sanitizedPayload.sanitizedText.trim().length > 0 &&
    props.session.leakedActiveCount === 0 &&
    !props.isRunningCloudEscalation;

  const showSuggestedChip =
    props.suggestedManualTerm !== null &&
    !props.manualTerms.some(
      (t) => t.toLowerCase() === props.suggestedManualTerm?.toLowerCase(),
    );

  return (
    <section
      aria-labelledby="pane-firewall-heading"
      className="flex h-full flex-col rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-sky-500/20 text-xs font-bold text-sky-300">
            2
          </span>
          <h2 id="pane-firewall-heading" className="text-sm font-semibold text-white">
            PII Firewall &amp; Payload Inspector
          </h2>
        </div>

        <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5">
          <button
            type="button"
            aria-pressed={viewMode === 'diff'}
            onClick={() => setViewMode('diff')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
              viewMode === 'diff'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Eye className="h-3 w-3" aria-hidden="true" />
            Sanitized
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'split'}
            onClick={() => setViewMode('split')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
              viewMode === 'split'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Columns2 className="h-3 w-3" aria-hidden="true" />
            Side-by-Side
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'json'}
            onClick={() => setViewMode('json')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
              viewMode === 'json'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Code2 className="h-3 w-3" aria-hidden="true" />
            Outbound JSON
          </button>
        </div>
      </div>

      {/* Ring 3 Manual Redaction Override */}
      <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-200">
            Manual Redaction Override (Human-in-the-Loop)
          </span>
          <span className="text-[11px] text-emerald-300">
            {props.session.sanitizedPayload.redactionCount} redaction(s) active
          </span>
        </div>

        <form onSubmit={handleAddSubmit} className="mt-2 flex gap-2">
          <label htmlFor="manual-redact-input" className="sr-only">
            Add custom sensitive term to mask
          </label>
          <input
            id="manual-redact-input"
            type="text"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            placeholder="Add custom term (e.g., Project Borealis, company name)..."
            className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={customInput.trim().length < 2}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Mask Term
          </button>
        </form>

        {(showSuggestedChip || props.manualTerms.length > 0) && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {showSuggestedChip && props.suggestedManualTerm !== null && (
              <button
                type="button"
                onClick={() => props.onAddManualTerm(props.suggestedManualTerm ?? '')}
                className="inline-flex items-center gap-1 rounded-full border border-dashed border-amber-400/60 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-200 hover:bg-amber-500/20"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                Mask "{props.suggestedManualTerm}"
              </button>
            )}
            {props.manualTerms.map((term) => (
              <span
                key={term}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-200"
              >
                <Tag className="h-2.5 w-2.5" aria-hidden="true" />
                <span>{term}</span>
                <button
                  type="button"
                  onClick={() => props.onRemoveManualTerm(term)}
                  aria-label={`Remove manual term ${term}`}
                  className="rounded-full p-0.5 hover:bg-emerald-500/30"
                >
                  <X className="h-2.5 w-2.5" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Token Toggle List */}
      {props.session.entries.length > 0 && (
        <div className="mt-2.5 max-h-28 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/50 p-2">
          <div className="flex flex-wrap gap-1.5">
            {props.session.entries.map((entry) => (
              <button
                key={entry.token}
                type="button"
                aria-pressed={entry.enabled}
                onClick={() => props.onToggleToken(entry.token)}
                title={
                  entry.enabled
                    ? `Click to unmask ${entry.token} (${entry.occurrences}x)`
                    : `Click to re-mask ${entry.token}`
                }
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                  entry.enabled
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                    : 'border-slate-700 bg-slate-900 text-slate-400 line-through'
                }`}
              >
                <span className="font-mono">{entry.token}</span>
                <span className="text-[10px] opacity-80">×{entry.occurrences}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Payload Inspector Body */}
      <div className="mt-3 flex-1 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 p-3">
        {props.session.rawText.trim().length === 0 ? (
          <div className="flex h-48 items-center justify-center text-center text-xs text-slate-500">
            Load a sample document or paste sensitive text to inspect the sanitized outbound payload.
          </div>
        ) : viewMode === 'diff' ? (
          <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-200">
            {props.session.sanitizedSegments.map((seg, idx) =>
              seg.kind === 'redacted' ? (
                <mark
                  key={`${seg.token ?? 'tok'}-${idx}`}
                  className="mx-0.5 rounded border border-emerald-400/50 bg-emerald-500/20 px-1 py-0.5 font-semibold text-emerald-200"
                >
                  {seg.text}
                </mark>
              ) : (
                <span key={`plain-${idx}`}>{seg.text}</span>
              ),
            )}
          </pre>
        ) : viewMode === 'split' ? (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="rounded-lg border border-rose-500/30 bg-slate-900/70 p-2">
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-rose-300">
                Local Raw (Stays in Browser)
              </p>
              <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-slate-300">
                {props.session.rawSegments.map((seg, idx) =>
                  seg.kind === 'redacted' ? (
                    <mark
                      key={`raw-${seg.token ?? 'tok'}-${idx}`}
                      className="mx-0.5 rounded border border-rose-400/50 bg-rose-500/20 px-1 py-0.5 font-semibold text-rose-200"
                    >
                      {seg.text}
                    </mark>
                  ) : (
                    <span key={`raw-p-${idx}`}>{seg.text}</span>
                  ),
                )}
              </pre>
            </div>
            <div className="rounded-lg border border-emerald-500/30 bg-slate-900/70 p-2">
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                Sanitized Outbound (0 B Raw PII)
              </p>
              <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-slate-200">
                {props.session.sanitizedSegments.map((seg, idx) =>
                  seg.kind === 'redacted' ? (
                    <mark
                      key={`san-${seg.token ?? 'tok'}-${idx}`}
                      className="mx-0.5 rounded border border-emerald-400/50 bg-emerald-500/20 px-1 py-0.5 font-semibold text-emerald-200"
                    >
                      {seg.text}
                    </mark>
                  ) : (
                    <span key={`san-p-${idx}`}>{seg.text}</span>
                  ),
                )}
              </pre>
            </div>
          </div>
        ) : (
          <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-sky-200">
            {JSON.stringify(props.session.sanitizedPayload, null, 2)}
          </pre>
        )}
      </div>

      {/* Explicit Human Consent Gate */}
      <div className="mt-3 space-y-2 border-t border-slate-800 pt-3">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Zero-Leak Check: {props.session.rawPiiSentBytes} B active PII ·{' '}
              {props.session.sanitizedPayload.imageBytesIncluded} B image
            </span>
          </span>
          <span className="inline-flex items-center gap-1 text-slate-400">
            <Lock className="h-3 w-3" aria-hidden="true" />
            <span>Human Gate Active</span>
          </span>
        </div>

        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] leading-relaxed text-amber-200">
          <strong>Gemini Unpaid Tier Notice:</strong> Under Google&apos;s Unpaid Gemini API Terms
          (outside EEA/UK/CH), escalated cloud prompts may be used for product improvement. Verify
          that all sensitive identifiers are redacted above before approving cloud escalation.
        </p>

        <button
          type="button"
          disabled={!canEscalate}
          onClick={props.onRunCloudEscalation}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-sky-400/50 bg-sky-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-md transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:border-slate-700 disabled:bg-slate-800 disabled:text-slate-400"
        >
          {props.isRunningCloudEscalation ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Escalating Sanitized Text via Firebase AI Logic...</span>
            </>
          ) : !props.isOnline ? (
            <>
              <Cloud className="h-4 w-4" aria-hidden="true" />
              <span>Cloud Escalation Paused (Browser Offline)</span>
            </>
          ) : (
            <>
              <Cloud className="h-4 w-4" aria-hidden="true" />
              <span>Approve &amp; Escalate Sanitized Text to Cloud (PREFER_IN_CLOUD)</span>
            </>
          )}
        </button>

        {!props.firebaseConfigured && (
          <p className="text-[11px] text-amber-300">
            Tip: Add Spark Free Tier <code>VITE_FIREBASE_*</code> vars to <code>.env</code> to call
            live Cloud Gemini. Local Privacy Firewall + On-Device Nano work without it.
          </p>
        )}
      </div>
    </section>
  );
}
