import { useState, type FormEvent } from 'react';
import {
  Cloud,
  Code2,
  Columns2,
  Eye,
  Loader2,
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
      className="flex h-full flex-col rounded-2xl border border-white/10 bg-[#11141c] p-4 shadow-xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-sky-500/20 text-xs font-bold text-sky-300">
            2
          </span>
          <h2 id="pane-firewall-heading" className="text-sm font-semibold text-white">
            PII Firewall
          </h2>
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
            {props.session.sanitizedPayload.redactionCount} redaction(s) active
          </span>
        </div>

        <div className="inline-flex rounded-lg border border-white/10 bg-[#090b10] p-0.5">
          <button
            type="button"
            aria-pressed={viewMode === 'diff'}
            onClick={() => setViewMode('diff')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
              viewMode === 'diff'
                ? 'bg-white/10 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Eye className="h-3 w-3" aria-hidden="true" />
            Masked
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'split'}
            onClick={() => setViewMode('split')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
              viewMode === 'split'
                ? 'bg-white/10 text-white'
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
                ? 'bg-white/10 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Code2 className="h-3 w-3" aria-hidden="true" />
            JSON
          </button>
        </div>
      </div>

      {/* Compact Manual Redaction Bar */}
      <div className="mt-3">
        <form onSubmit={handleAddSubmit} className="flex gap-2">
          <label htmlFor="manual-redact-input" className="sr-only">
            Add custom sensitive term to mask
          </label>
          <input
            id="manual-redact-input"
            type="text"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            placeholder="Mask extra word or name…"
            className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#090b10] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
          />
          <button
            type="submit"
            disabled={customInput.trim().length < 2}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Mask
          </button>
        </form>

        {(showSuggestedChip || props.manualTerms.length > 0 || props.session.entries.length > 0) && (
          <div className="mt-2 flex max-h-24 flex-wrap items-center gap-1.5 overflow-y-auto">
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
            {props.session.entries.map((entry) => (
              <button
                key={entry.token}
                type="button"
                aria-pressed={entry.enabled}
                onClick={() => props.onToggleToken(entry.token)}
                title={entry.enabled ? `Click to unmask ${entry.token}` : `Click to mask ${entry.token}`}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium transition ${
                  entry.enabled
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                    : 'border-white/10 bg-[#090b10] text-slate-500 line-through'
                }`}
              >
                <span>{entry.token}</span>
                <span className="text-[10px] opacity-75">×{entry.occurrences}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Payload Inspector Body */}
      <div className="mt-3 flex-1 overflow-y-auto rounded-xl border border-white/10 bg-[#090b10] p-3.5">
        {props.session.rawText.trim().length === 0 ? (
          <div className="flex h-48 items-center justify-center text-center text-xs text-slate-500">
            Masked preview appears here automatically.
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
            <div className="rounded-lg border border-rose-500/25 bg-[#11141c] p-2.5">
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
            <div className="rounded-lg border border-emerald-500/25 bg-[#11141c] p-2.5">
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
      <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
        <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-300">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {props.session.rawPiiSentBytes} B PII ·{' '}
              {props.session.sanitizedPayload.imageBytesIncluded} B image
            </span>
          </span>
          {!props.firebaseConfigured && (
            <span className="text-slate-400">Cloud requires Spark .env</span>
          )}
        </div>

        <button
          type="button"
          disabled={!canEscalate}
          onClick={props.onRunCloudEscalation}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-md transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-slate-500"
        >
          {props.isRunningCloudEscalation ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Running Cloud Deep Audit…</span>
            </>
          ) : !props.isOnline ? (
            <>
              <Cloud className="h-4 w-4" aria-hidden="true" />
              <span>Cloud Paused (Offline)</span>
            </>
          ) : (
            <>
              <Cloud className="h-4 w-4" aria-hidden="true" />
              <span>Approve &amp; Run Cloud Deep Audit</span>
            </>
          )}
        </button>

        <p className="text-[10px] leading-snug text-slate-500">
          <strong className="text-slate-400">Gemini Unpaid Tier Notice:</strong> Free-tier cloud
          prompts (outside EEA/UK/CH) may be used by Google for product improvement. Only masked
          text above is sent.
        </p>
      </div>
    </section>
  );
}
