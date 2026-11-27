import { useState, type FormEvent } from 'react';
import {
  Cloud,
  Code2,
  Columns2,
  Cpu,
  Eye,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { type SemanticRedactionSuggestion } from '../lib/hybridRouter';
import { type FirewallSession } from '../lib/piiFirewall';
import { playRedactionClick } from '../lib/studioSound';
import { PrivacyBoundaryIndicator } from './PrivacyBoundaryIndicator';

export interface FirewallPaneProps {
  readonly session: FirewallSession;
  readonly manualTerms: readonly string[];
  readonly suggestedManualTerm: string | null;
  readonly aiMaskSuggestions: readonly SemanticRedactionSuggestion[];
  readonly aiMaskSource: 'on_device_ai' | 'local_heuristic' | null;
  readonly isSuggestingMasks: boolean;
  readonly onSuggestAiMasks: () => void;
  readonly onAddManualTerm: (term: string) => void;
  readonly onRemoveManualTerm: (term: string) => void;
  readonly onToggleToken: (token: string) => void;
  readonly isOnline: boolean;
  readonly firebaseConfigured: boolean;
  readonly isRunningLocalTriage: boolean;
  readonly isRunningCloudEscalation: boolean;
  readonly onRunLocalTriage: () => void;
  readonly onRunCloudEscalation: () => void;
}

export function FirewallPane(props: FirewallPaneProps): React.JSX.Element {
  const [viewMode, setViewMode] = useState<'diff' | 'split' | 'json'>('diff');
  const [customInput, setCustomInput] = useState('');

  const handleAddSubmit = (event: FormEvent): void => {
    event.preventDefault();
    const trimmed = customInput.trim();
    if (trimmed.length >= 2) {
      playRedactionClick(true);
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

  const renderTactileRedactionBar = (
    token: string | undefined,
    category: string | undefined,
    keyId: string,
  ): React.JSX.Element => {
    const label = token ?? '[REDACTED]';
    const cat = category ?? 'PII';
    return (
      <button
        key={keyId}
        type="button"
        onClick={() => {
          if (token) {
            playRedactionClick(false);
            props.onToggleToken(token);
          }
        }}
        title={`Tactile redaction (${cat}) — click to toggle ${label}`}
        aria-label={`Toggle redaction for ${label} (${cat})`}
        className="redaction-bar group relative mx-0.5 inline-flex items-center gap-1 rounded-[4px] border border-[#18181B] bg-[#18181B] px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none text-[#FAF8F5] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:border-[#047857] hover:bg-[#27272A]"
      >
        <span>{label}</span>
        <span className="pointer-events-none hidden rounded bg-[#FFFFFF] px-1 py-0.5 text-[9px] font-sans font-semibold text-[#14161B] shadow-sm group-hover:inline-block">
          Unmask
        </span>
      </button>
    );
  };

  return (
    <section
      aria-labelledby="pane-firewall-heading"
      className="flex h-full flex-col rounded-2xl border border-[#E2DDD3] bg-[#FFFFFF] p-5 shadow-[0_1px_3px_rgba(20,22,27,0.05)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E4DB] pb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-md border border-[#0369A1]/30 bg-[#E0F2FE] text-xs font-bold text-[#075985]">
            2
          </span>
          <h2 id="pane-firewall-heading" className="text-sm font-semibold tracking-tight text-[#14161B]">
            Firewall &amp; X-Ray
          </h2>
          <span className="rounded-full border border-[#059669]/30 bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#065F46]">
            {props.session.sanitizedPayload.redactionCount} redaction(s) active
          </span>
        </div>

        <div className="inline-flex rounded-lg border border-[#DDD7CB] bg-[#F7F5F0] p-0.5">
          <button
            type="button"
            aria-pressed={viewMode === 'diff'}
            onClick={() => setViewMode('diff')}
            className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold transition-colors duration-200 ease-editorial ${
              viewMode === 'diff'
                ? 'bg-[#FFFFFF] text-[#14161B] shadow-xs'
                : 'text-[#5A5F6D] hover:text-[#14161B]'
            }`}
          >
            <Eye className="h-3 w-3" aria-hidden="true" />
            Masked
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'split'}
            onClick={() => setViewMode('split')}
            className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold transition-colors duration-200 ease-editorial ${
              viewMode === 'split'
                ? 'bg-[#FFFFFF] text-[#14161B] shadow-xs'
                : 'text-[#5A5F6D] hover:text-[#14161B]'
            }`}
          >
            <Columns2 className="h-3 w-3" aria-hidden="true" />
            Side-by-Side
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'json'}
            onClick={() => setViewMode('json')}
            className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold transition-colors duration-200 ease-editorial ${
              viewMode === 'json'
                ? 'bg-[#FFFFFF] text-[#14161B] shadow-xs'
                : 'text-[#5A5F6D] hover:text-[#14161B]'
            }`}
          >
            <Code2 className="h-3 w-3" aria-hidden="true" />
            JSON
          </button>
        </div>
      </div>

      {/* Compact Manual Redaction Bar */}
      <div className="mt-3.5">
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
            className="h-9 min-w-0 flex-1 rounded-lg border border-[#D4CFC4] bg-[#FAFAF7] px-3 text-xs text-[#14161B] placeholder:text-[#6B707D] transition-colors duration-200 ease-editorial focus:border-[#059669] focus:bg-[#FFFFFF]"
          />
          <button
            type="submit"
            disabled={customInput.trim().length < 2}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#059669]/40 bg-[#ECFDF5] px-3 text-xs font-semibold text-[#065F46] transition-colors duration-200 ease-editorial hover:bg-[#D1FAE5] disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Mask
          </button>
          <button
            type="button"
            disabled={
              props.isSuggestingMasks || props.session.rawText.trim().length === 0
            }
            onClick={props.onSuggestAiMasks}
            title="Use On-Device Local AI (0 B sent to cloud) to spot confidential names, codenames & organizations regex missed"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#0284C7]/40 bg-[#F0F9FF] px-3 text-xs font-semibold text-[#075985] transition-colors duration-200 ease-editorial hover:bg-[#E0F2FE] disabled:opacity-45"
          >
            {props.isSuggestingMasks ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{props.isSuggestingMasks ? 'Scanning…' : 'AI Suggest Masks'}</span>
          </button>
        </form>

        {/* Local AI Semantic Mask Suggestions */}
        {props.aiMaskSuggestions.length > 0 && (
          <div className="dossier-enter mt-2.5 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF]/80 p-2.5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[#075985]">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                {props.aiMaskSource === 'on_device_ai'
                  ? 'On-Device AI Mask Suggestions (0 B Cloud)'
                  : 'Local Entity Suggestions (0 B Cloud)'}
              </span>
              <button
                type="button"
                onClick={() => {
                  playRedactionClick(true);
                  for (const s of props.aiMaskSuggestions) {
                    props.onAddManualTerm(s.term);
                  }
                }}
                className="text-[11px] font-semibold text-[#075985] underline-offset-2 hover:underline"
              >
                Mask All ({props.aiMaskSuggestions.length})
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {props.aiMaskSuggestions.map((item) => (
                <button
                  key={`ai-sug-${item.term}`}
                  type="button"
                  onClick={() => {
                    playRedactionClick(true);
                    props.onAddManualTerm(item.term);
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[#0284C7]/45 bg-[#FFFFFF] px-2.5 py-0.5 text-[11px] font-medium text-[#0C4A6E] transition-colors hover:bg-[#E0F2FE]"
                >
                  <Plus className="h-3 w-3 text-[#0284C7]" aria-hidden="true" />
                  <span>{item.term}</span>
                  <span className="text-[10px] text-[#5A5F6D]">· {item.reason}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {(showSuggestedChip || props.manualTerms.length > 0 || props.session.entries.length > 0) && (
          <div className="mt-2.5 flex max-h-24 flex-wrap items-center gap-1.5 overflow-y-auto">
            {showSuggestedChip && props.suggestedManualTerm !== null && (
              <button
                type="button"
                onClick={() => {
                  playRedactionClick(true);
                  props.onAddManualTerm(props.suggestedManualTerm ?? '');
                }}
                className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#B45309]/60 bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E] transition-colors duration-200 ease-editorial hover:bg-[#FEF3C7]"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                Mask "{props.suggestedManualTerm}"
              </button>
            )}
            {props.manualTerms.map((term) => (
              <span
                key={term}
                className="inline-flex items-center gap-1 rounded-full border border-[#059669]/35 bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#065F46]"
              >
                <Tag className="h-2.5 w-2.5" aria-hidden="true" />
                <span>{term}</span>
                <button
                  type="button"
                  onClick={() => {
                    playRedactionClick(false);
                    props.onRemoveManualTerm(term);
                  }}
                  aria-label={`Remove manual term ${term}`}
                  className="rounded-full p-0.5 hover:bg-[#D1FAE5]"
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
                onClick={() => {
                  playRedactionClick(!entry.enabled);
                  props.onToggleToken(entry.token);
                }}
                title={entry.enabled ? `Click to unmask ${entry.token}` : `Click to mask ${entry.token}`}
                className={`redaction-bar inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                  entry.enabled
                    ? 'border-[#18181B] bg-[#18181B] text-[#FAF8F5] hover:bg-[#27272A]'
                    : 'border-[#D4CFC4] bg-[#F7F5F0] text-[#5A5F6D] line-through hover:text-[#14161B]'
                }`}
              >
                <span>{entry.token}</span>
                <span className="text-[10px] opacity-80">×{entry.occurrences}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Payload Inspector Body */}
      <div className="mt-3.5 flex-1 overflow-y-auto rounded-xl border border-[#DDD7CB] bg-[#FAFAF7] p-4">
        {props.session.rawText.trim().length === 0 ? (
          <div className="flex h-48 items-center justify-center text-center text-xs text-[#5A5F6D]">
            Masked preview appears here automatically.
          </div>
        ) : viewMode === 'diff' ? (
          <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-[#14161B]">
            {props.session.sanitizedSegments.map((seg, idx) =>
              seg.kind === 'redacted' ? (
                renderTactileRedactionBar(seg.token, seg.category, `${seg.token ?? 'tok'}-${idx}`)
              ) : (
                <span key={`plain-${idx}`}>{seg.text}</span>
              ),
            )}
          </pre>
        ) : viewMode === 'split' ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#FECDD3] bg-[#FFF5F5] p-3">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.08em] text-[#9F1239]">
                Local Raw (Stays in Browser)
              </p>
              <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-[#14161B]">
                {props.session.rawSegments.map((seg, idx) =>
                  seg.kind === 'redacted' ? (
                    <mark
                      key={`raw-${seg.token ?? 'tok'}-${idx}`}
                      className="mx-0.5 rounded border border-[#FDA4AF] bg-[#FFE4E6] px-1 py-0.5 font-semibold text-[#9F1239]"
                    >
                      {seg.text}
                    </mark>
                  ) : (
                    <span key={`raw-p-${idx}`}>{seg.text}</span>
                  ),
                )}
              </pre>
            </div>
            <div className="rounded-xl border border-[#A7F3D0] bg-[#FFFFFF] p-3">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.08em] text-[#065F46]">
                Sanitized Outbound (0 B Raw PII)
              </p>
              <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-[#14161B]">
                {props.session.sanitizedSegments.map((seg, idx) =>
                  seg.kind === 'redacted' ? (
                    renderTactileRedactionBar(
                      seg.token,
                      seg.category,
                      `san-${seg.token ?? 'tok'}-${idx}`,
                    )
                  ) : (
                    <span key={`san-p-${idx}`}>{seg.text}</span>
                  ),
                )}
              </pre>
            </div>
          </div>
        ) : (
          <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-[#075985]">
            {JSON.stringify(props.session.sanitizedPayload, null, 2)}
          </pre>
        )}
      </div>

      {/* Animated Privacy Boundary Visual */}
      <div className="mt-3.5">
        <PrivacyBoundaryIndicator
          redactionCount={props.session.sanitizedPayload.redactionCount}
          rawPiiSentBytes={props.session.rawPiiSentBytes}
          imageBytesSentToCloud={0}
          isRunningLocalTriage={props.isRunningLocalTriage}
          isRunningCloudEscalation={props.isRunningCloudEscalation}
          isOnline={props.isOnline}
          compact
        />
      </div>

      {/* Explicit Human Consent Gate + Local Scan Option */}
      <div className="mt-3.5 space-y-2.5 border-t border-[#E8E4DB] pt-3.5">
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#065F46]">
          <span className="inline-flex items-center gap-1 font-medium">
            <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
            <span>
              {props.session.rawPiiSentBytes} B PII ·{' '}
              {props.session.sanitizedPayload.imageBytesIncluded} B image
            </span>
          </span>
          {!props.firebaseConfigured && (
            <span className="text-[#5A5F6D]">Cloud requires Spark .env</span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={props.isRunningLocalTriage}
            onClick={props.onRunLocalTriage}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#047857] px-4 text-xs font-semibold text-[#FFFFFF] shadow-sm transition-colors duration-200 ease-editorial hover:bg-[#065F46] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {props.isRunningLocalTriage ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Scanning Locally…</span>
              </>
            ) : (
              <>
                <Cpu className="h-4 w-4" aria-hidden="true" />
                <span>Run Local Redact &amp; Triage</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!canEscalate}
            onClick={props.onRunCloudEscalation}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#0369A1] px-4 text-xs font-semibold text-[#FFFFFF] shadow-sm transition-colors duration-200 ease-editorial hover:bg-[#075985] disabled:cursor-not-allowed disabled:bg-[#E5E0D6] disabled:text-[#5A5F6D]"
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
        </div>

        <p className="text-[10px] leading-snug text-[#5A5F6D]">
          <strong className="text-[#3F4450]">Gemini Unpaid Tier Notice:</strong> Free-tier cloud
          prompts (outside EEA/UK/CH) may be used by Google for product improvement. Only masked
          text above is sent.
        </p>
      </div>
    </section>
  );
}
