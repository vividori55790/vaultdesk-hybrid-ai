import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Cloud,
  Code2,
  Columns2,
  Cpu,
  Eye,
  Filter,
  Highlighter,
  Loader2,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
  XCircle,
} from 'lucide-react';
import {
  type OnDeviceProgressEvent,
  type SemanticRedactionSuggestion,
} from '../lib/hybridRouter';
import {
  type DiffSegment,
  type FirewallSession,
  type ManualRedactionRule,
  type PiiCategory,
} from '../lib/piiFirewall';
import { playRedactionClick } from '../lib/studioSound';
import { PrivacyBoundaryIndicator } from './PrivacyBoundaryIndicator';

interface SegmentLine {
  readonly lineNumber: number;
  readonly segments: readonly DiffSegment[];
  readonly hasRedaction: boolean;
  readonly plainText: string;
}

function splitSegmentsIntoLines(segments: readonly DiffSegment[]): SegmentLine[] {
  const lines: Array<{ segments: DiffSegment[]; hasRedaction: boolean; plainText: string }> = [
    { segments: [], hasRedaction: false, plainText: '' },
  ];

  for (const seg of segments) {
    const parts = seg.text.split('\n');
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i] ?? '';
      if (i > 0) {
        lines.push({ segments: [], hasRedaction: false, plainText: '' });
      }
      const current = lines[lines.length - 1];
      if (current && part.length > 0) {
        current.segments.push({ ...seg, text: part });
        current.plainText += part;
        if (seg.kind === 'redacted') {
          current.hasRedaction = true;
        }
      }
    }
  }

  return lines.map((line, index) => ({
    lineNumber: index + 1,
    segments: line.segments,
    hasRedaction: line.hasRedaction,
    plainText: line.plainText,
  }));
}

function countPhraseOccurrences(haystack: string, needle: string): number {
  const clean = needle.trim().toLowerCase();
  if (clean.length < 2) return 0;
  const lower = haystack.toLowerCase();
  let count = 0;
  let pos = 0;
  while (pos < lower.length) {
    const idx = lower.indexOf(clean, pos);
    if (idx === -1) break;
    count += 1;
    pos = idx + clean.length;
  }
  return count;
}

function snapSelectionToWordBoundaries(selection: Selection): string {
  if (selection.rangeCount === 0) {
    return selection.toString().replace(/\s+/g, ' ').trim();
  }
  const range = selection.getRangeAt(0);
  const startNode = range.startContainer;
  const endNode = range.endContainer;
  const isWordChar = (ch: string | undefined): boolean =>
    ch !== undefined && /[\p{L}\p{N}_.-]/u.test(ch);

  if (
    startNode.nodeType === Node.TEXT_NODE &&
    endNode.nodeType === Node.TEXT_NODE &&
    startNode === endNode &&
    typeof startNode.textContent === 'string'
  ) {
    const content = startNode.textContent;
    let start = range.startOffset;
    let end = range.endOffset;
    while (start > 0 && isWordChar(content[start - 1])) {
      start -= 1;
    }
    while (end < content.length && isWordChar(content[end])) {
      end += 1;
    }
    return content.slice(start, end).replace(/^[.,;:!?"'()]+|[.,;:!?"'()]+$/g, '').trim();
  }

  return selection
    .toString()
    .replace(/\s+/g, ' ')
    .replace(/^[.,;:!?"'()]+|[.,;:!?"'()]+$/g, '')
    .trim();
}

function inferCategoryFromReason(reason: string): PiiCategory {
  const lower = reason.toLowerCase();
  if (/org|company|corp|vendor|clinic|hospital|agency|firm/.test(lower)) return 'ORG';
  if (/project|codename|initiative|product/.test(lower)) return 'PROJECT';
  if (/person|name|client|patient|doctor|contact|employee/.test(lower)) return 'PERSON';
  if (/addr|street|city|location/.test(lower)) return 'ADDRESS';
  if (/id|account|reference|invoice|policy|case/.test(lower)) return 'ID';
  return 'CUSTOM';
}

export interface FirewallPaneProps {
  readonly session: FirewallSession;
  readonly manualRules: readonly ManualRedactionRule[];
  readonly suggestedManualTerm: string | null;
  readonly aiMaskSuggestions: readonly SemanticRedactionSuggestion[];
  readonly aiMaskSource: 'on_device_ai' | 'local_heuristic' | null;
  readonly aiMaskNotice?: string | null;
  readonly isSuggestingMasks: boolean;
  readonly maskPhase?: OnDeviceProgressEvent['phase'] | null;
  readonly maskPhaseDetail?: string;
  readonly maskStreamText?: string;
  readonly maskElapsedSeconds?: number;
  readonly onSuggestAiMasks: () => void;
  readonly onCancelSuggestMasks?: () => void;
  readonly onDismissAiSuggestion?: (term: string) => void;
  readonly onAddManualTerm: (term: string, category?: PiiCategory) => void;
  readonly onRemoveManualTerm: (term: string) => void;
  readonly onToggleToken: (token: string) => void;
  readonly isOnline: boolean;
  readonly firebaseConfigured: boolean;
  readonly isRunningLocalTriage: boolean;
  readonly isRunningCloudEscalation: boolean;
  readonly onRunLocalTriage: () => void;
  readonly onRunCloudEscalation: () => void;
  readonly onBackToDocument?: () => void;
  readonly deSpecificityShield: boolean;
  readonly onToggleDeSpecificityShield: (enabled: boolean) => void;
}

export function FirewallPane(props: FirewallPaneProps): React.JSX.Element {
  const [viewMode, setViewMode] = useState<'diff' | 'split' | 'json'>('diff');
  const [maskedOnlyLines, setMaskedOnlyLines] = useState(false);
  const [tapWordPickMode, setTapWordPickMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllTokens, setShowAllTokens] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const [stagedTerms, setStagedTerms] = useState<string[]>([]);
  const [hasHumanReviewed, setHasHumanReviewed] = useState(false);
  const [wordBrush, setWordBrush] = useState<{
    readonly segKey: string;
    readonly anchorIdx: number;
    readonly focusIdx: number;
    readonly parts: readonly string[];
  } | null>(null);
  const inspectorRef = useRef<HTMLDivElement | null>(null);

  const sanitizedLines = useMemo(
    () => splitSegmentsIntoLines(props.session.sanitizedSegments),
    [props.session.sanitizedSegments],
  );
  const rawLines = useMemo(
    () => splitSegmentsIntoLines(props.session.rawSegments),
    [props.session.rawSegments],
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const maskedLineCount = useMemo(
    () => sanitizedLines.filter((l) => l.hasRedaction).length,
    [sanitizedLines],
  );

  const filteredSanitizedLines = useMemo(
    () =>
      sanitizedLines.filter((line) => {
        if (maskedOnlyLines && !line.hasRedaction) return false;
        if (normalizedSearch.length > 0 && !line.plainText.toLowerCase().includes(normalizedSearch)) {
          return false;
        }
        return true;
      }),
    [sanitizedLines, maskedOnlyLines, normalizedSearch],
  );

  const filteredRawLines = useMemo(
    () =>
      rawLines.filter((line, idx) => {
        const pairedSanitized = sanitizedLines[idx];
        const hasMask = line.hasRedaction || (pairedSanitized?.hasRedaction ?? false);
        if (maskedOnlyLines && !hasMask) return false;
        if (
          normalizedSearch.length > 0 &&
          !line.plainText.toLowerCase().includes(normalizedSearch) &&
          !(pairedSanitized?.plainText.toLowerCase().includes(normalizedSearch) ?? false)
        ) {
          return false;
        }
        return true;
      }),
    [rawLines, sanitizedLines, maskedOnlyLines, normalizedSearch],
  );

  const activeCategorySummary = useMemo(
    () =>
      (Object.entries(props.session.sanitizedPayload.categories) as Array<[PiiCategory, number]>)
        .filter(([, count]) => count > 0),
    [props.session.sanitizedPayload.categories],
  );

  const visibleEntries = showAllTokens
    ? props.session.entries
    : props.session.entries.slice(0, 18);
  const hiddenEntryCount = Math.max(0, props.session.entries.length - visibleEntries.length);

  const stagePhraseForBatch = (phrase: string): void => {
    const clean = phrase.replace(/^[.,;:!?"'()]+|[.,;:!?"'()]+$/g, '').trim();
    if (
      clean.length < 2 ||
      clean.length > 100 ||
      /^\[[A-Z0-9_~-]+\]$/.test(clean) ||
      clean === 'Unmask'
    ) {
      return;
    }
    const lower = clean.toLowerCase();
    const alreadyActive = props.manualRules.some((r) => r.term.toLowerCase() === lower);
    if (alreadyActive) return;
    playRedactionClick(true);
    setStagedTerms((prev) =>
      prev.some((existing) => existing.toLowerCase() === lower) ? prev : [...prev, clean],
    );
  };

  const handleAddSubmit = (event: FormEvent): void => {
    event.preventDefault();
    const trimmed = customInput.trim();
    if (trimmed.length >= 2) {
      playRedactionClick(true);
      props.onAddManualTerm(trimmed, 'CUSTOM');
      setCustomInput('');
    }
  };

  const handleInspectSelection = (): void => {
    if (viewMode === 'json' || typeof window === 'undefined') {
      return;
    }
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      return;
    }
    const container = inspectorRef.current;
    if (
      container !== null &&
      sel.anchorNode !== null &&
      sel.focusNode !== null &&
      (!container.contains(sel.anchorNode) || !container.contains(sel.focusNode))
    ) {
      return;
    }
    const snapped = snapSelectionToWordBoundaries(sel);
    if (snapped.length >= 2) {
      stagePhraseForBatch(snapped);
      sel.removeAllRanges();
    }
  };

  useEffect(() => {
    if (wordBrush === null) return;
    const commitBrush = (): void => {
      const start = Math.min(wordBrush.anchorIdx, wordBrush.focusIdx);
      const end = Math.max(wordBrush.anchorIdx, wordBrush.focusIdx);
      const combined = wordBrush.parts
        .slice(start, end + 1)
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
      setWordBrush(null);
      if (combined.length >= 2) {
        stagePhraseForBatch(combined);
      }
    };
    window.addEventListener('pointerup', commitBrush);
    window.addEventListener('pointercancel', commitBrush);
    return () => {
      window.removeEventListener('pointerup', commitBrush);
      window.removeEventListener('pointercancel', commitBrush);
    };
  }, [wordBrush]);

  const handleApplyStagedBatch = (): void => {
    if (stagedTerms.length === 0) return;
    playRedactionClick(true);
    for (const term of stagedTerms) {
      props.onAddManualTerm(term, 'CUSTOM');
    }
    setStagedTerms([]);
  };

  const renderPlainSegment = (text: string, keyPrefix: string): React.JSX.Element => {
    // Compute exact character ranges covered by BOTH user-staged terms (amber) AND AI-suggested terms (blue)
    interface HighlightRange {
      readonly start: number;
      readonly end: number;
      readonly term: string;
      readonly origin: 'user' | 'ai';
    }

    const candidates: Array<{ readonly term: string; readonly origin: 'user' | 'ai' }> = [
      ...stagedTerms.map((term) => ({ term, origin: 'user' as const })),
      ...props.aiMaskSuggestions.map((s) => ({ term: s.term, origin: 'ai' as const })),
    ];

    const highlightRanges: HighlightRange[] = [];
    if (candidates.length > 0 && text.length > 0) {
      const sorted = [...candidates].sort((a, b) => b.term.length - a.term.length);
      const escapedPattern = sorted
        .map((c) => c.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('|');
      const re = new RegExp(escapedPattern, 'gi');
      let m: RegExpExecArray | null = re.exec(text);
      while (m !== null) {
        if (m[0].length > 0) {
          const matchedLower = m[0].toLowerCase();
          const owner = sorted.find((c) => c.term.toLowerCase() === matchedLower);
          highlightRanges.push({
            start: m.index,
            end: m.index + m[0].length,
            term: owner?.term ?? m[0],
            origin: owner?.origin ?? 'user',
          });
        } else {
          re.lastIndex += 1;
        }
        m = re.exec(text);
      }
    }

    const handleDeselectHighlight = (range: HighlightRange): void => {
      playRedactionClick(false);
      if (range.origin === 'ai') {
        props.onDismissAiSuggestion?.(range.term);
      } else {
        setStagedTerms((prev) =>
          prev.filter((t) => t.toLowerCase() !== range.term.toLowerCase()),
        );
      }
    };

    if (!tapWordPickMode) {
      if (highlightRanges.length === 0) {
        return <span key={keyPrefix}>{text}</span>;
      }
      const nodes: React.JSX.Element[] = [];
      let cursor = 0;
      for (let rIdx = 0; rIdx < highlightRanges.length; rIdx += 1) {
        const range = highlightRanges[rIdx]!;
        if (range.start < cursor) continue;
        if (range.start > cursor) {
          nodes.push(<span key={`${keyPrefix}-p-${rIdx}`}>{text.slice(cursor, range.start)}</span>);
        }
        const isAi = range.origin === 'ai';
        nodes.push(
          <mark
            key={`${keyPrefix}-hl-${rIdx}`}
            onClick={() => handleDeselectHighlight(range)}
            title={
              isAi
                ? `AI-suggested mask — click to deselect "${range.term}"`
                : `Staged for [CUSTOM] batch — click to deselect "${range.term}"`
            }
            className={`cursor-pointer rounded border-b-2 px-0.5 font-semibold transition-colors ${
              isAi
                ? 'border-[#0284C7] bg-[#E0F2FE] text-[#075985] hover:bg-[#BAE6FD]'
                : 'border-[#D97706] bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]'
            }`}
          >
            {text.slice(range.start, range.end)}
          </mark>,
        );
        cursor = range.end;
      }
      if (cursor < text.length) {
        nodes.push(<span key={`${keyPrefix}-tail`}>{text.slice(cursor)}</span>);
      }
      return <span key={keyPrefix}>{nodes}</span>;
    }

    // Tap-Word Pick ON: preserve seamless word-brush sweeping AND show amber (user) + blue (AI) ribbons
    const parts = text.split(/(\s+)/);
    const activeBrush = wordBrush !== null && wordBrush.segKey === keyPrefix ? wordBrush : null;
    const brushStart = activeBrush ? Math.min(activeBrush.anchorIdx, activeBrush.focusIdx) : -1;
    const brushEnd = activeBrush ? Math.max(activeBrush.anchorIdx, activeBrush.focusIdx) : -1;

    let charOffset = 0;
    return (
      <span key={keyPrefix} className="select-none">
        {parts.map((part, i) => {
          const partStart = charOffset;
          const partEnd = charOffset + part.length;
          charOffset = partEnd;

          const isWhitespace = /^\s+$/.test(part);
          const isBrushed = activeBrush !== null && i >= brushStart && i <= brushEnd;
          const matchedRange = highlightRanges.find(
            (r) => r.start < partEnd && r.end > partStart,
          );
          const isAiHighlight = matchedRange?.origin === 'ai';
          const isUserHighlight = matchedRange?.origin === 'user';

          if (isWhitespace) {
            return (
              <span
                key={`${keyPrefix}-w-${i}`}
                className={
                  isBrushed
                    ? 'bg-[#FDE68A]'
                    : isAiHighlight
                      ? 'border-b-2 border-[#0284C7]/75 bg-[#E0F2FE]'
                      : isUserHighlight
                        ? 'border-b-2 border-[#D97706]/70 bg-[#FEF3C7]'
                        : undefined
                }
              >
                {part}
              </span>
            );
          }

          const clean = part.replace(/^[.,;:!?"'()]+|[.,;:!?"'()]+$/g, '').trim();
          if (clean.length < 1) {
            return <span key={`${keyPrefix}-w-${i}`}>{part}</span>;
          }

          return (
            <span
              key={`${keyPrefix}-w-${i}`}
              role="button"
              tabIndex={0}
              title={
                matchedRange
                  ? matchedRange.origin === 'ai'
                    ? `AI-suggested mask — click to deselect "${matchedRange.term}"`
                    : `Staged for [CUSTOM] — click to deselect "${matchedRange.term}"`
                  : undefined
              }
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                if (matchedRange) {
                  handleDeselectHighlight(matchedRange);
                  return;
                }
                setWordBrush({
                  segKey: keyPrefix,
                  anchorIdx: i,
                  focusIdx: i,
                  parts,
                });
              }}
              onPointerEnter={() => {
                if (activeBrush !== null) {
                  setWordBrush((prev) =>
                    prev !== null && prev.segKey === keyPrefix ? { ...prev, focusIdx: i } : prev,
                  );
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (matchedRange) {
                    handleDeselectHighlight(matchedRange);
                  } else {
                    stagePhraseForBatch(clean);
                  }
                }
              }}
              className={`inline cursor-pointer rounded-xs px-0.5 text-left transition-colors ${
                isBrushed
                  ? 'bg-[#FDE68A] font-semibold text-[#78350F] ring-1 ring-[#D97706]/60'
                  : isAiHighlight
                    ? 'border-b-2 border-[#0284C7]/75 bg-[#E0F2FE] font-semibold text-[#075985] hover:bg-[#BAE6FD]'
                    : isUserHighlight
                      ? 'border-b-2 border-[#D97706]/70 bg-[#FEF3C7] font-semibold text-[#92400E] hover:bg-[#FDE68A]'
                      : 'hover:bg-[#D1FAE5] hover:text-[#065F46]'
              }`}
            >
              {part}
            </span>
          );
        })}
      </span>
    );
  };

  useEffect(() => {
    setHasHumanReviewed(false);
  }, [props.session.sanitizedPayload.sanitizedText]);

  const canEscalate =
    hasHumanReviewed &&
    props.isOnline &&
    props.session.sanitizedPayload.sanitizedText.trim().length > 0 &&
    props.session.leakedActiveCount === 0 &&
    !props.isRunningCloudEscalation;

  const showSuggestedChip =
    props.suggestedManualTerm !== null &&
    !props.manualRules.some(
      (r) => r.term.toLowerCase() === props.suggestedManualTerm?.toLowerCase(),
    );

  const renderTactileRedactionBar = (
    token: string | undefined,
    category: string | undefined,
    keyId: string,
  ): React.JSX.Element => {
    const label = token ?? '[REDACTED]';
    const cat = category ?? 'PII';
    const isGeneralized = cat === 'GENERALIZED';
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
        title={
          isGeneralized
            ? `De-Specificity Shield (${label}) — generalizes identifying verbs/dates/amounts; click to toggle`
            : `Tactile redaction (${cat}) — click to toggle ${label}`
        }
        aria-label={`Toggle redaction for ${label} (${cat})`}
        className={`redaction-bar group relative mx-0.5 inline-flex items-center gap-1 rounded-[4px] border px-1.5 py-0.5 font-mono text-[11px] font-semibold leading-none ${
          isGeneralized
            ? 'border-[#6366F1]/50 bg-[#EEF2FF] text-[#3730A3] hover:border-[#4F46E5] hover:bg-[#E0E7FF]'
            : 'border-[#18181B] bg-[#18181B] text-[#FAF8F5] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:border-[#047857] hover:bg-[#27272A]'
        }`}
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
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E4DB] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {props.onBackToDocument && (
            <button
              type="button"
              onClick={props.onBackToDocument}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#D4CFC4] bg-[#F7F5F0] px-2 text-[11px] font-semibold text-[#3F4450] transition-colors hover:bg-[#ECE8DF] hover:text-[#14161B]"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              <span>1. Document</span>
            </button>
          )}
          <span className="flex h-6 w-6 items-center justify-center rounded-md border border-[#0369A1]/30 bg-[#E0F2FE] text-xs font-bold text-[#075985]">
            2
          </span>
          <h2
            id="pane-firewall-heading"
            className="font-editorial text-base font-semibold tracking-tight text-[#14161B]"
          >
            Firewall &amp; X-Ray
          </h2>
          <span className="rounded-full border border-[#059669]/30 bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#065F46]">
            {props.session.sanitizedPayload.redactionCount} redaction(s) active
          </span>
          {activeCategorySummary.length > 0 && (
            <span className="hidden font-mono text-[10px] text-[#5A5F6D] md:inline">
              {activeCategorySummary.map(([cat, count]) => `${cat}:${count}`).join(' · ')}
            </span>
          )}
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
        <form onSubmit={handleAddSubmit} className="flex flex-wrap gap-2 sm:flex-nowrap">
          <label htmlFor="manual-redact-input" className="sr-only">
            Add custom sensitive term to mask
          </label>
          <input
            id="manual-redact-input"
            type="text"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            placeholder="Type word or highlight/tap words below to batch-mask as [CUSTOM]…"
            className="h-9 min-w-0 flex-1 rounded-lg border border-[#D4CFC4] bg-[#FAFAF7] px-3 text-xs text-[#14161B] placeholder:text-[#6B707D] transition-colors duration-200 ease-editorial focus:border-[#059669] focus:bg-[#FFFFFF]"
          />
          <button
            type="submit"
            disabled={customInput.trim().length < 2}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#059669]/40 bg-[#ECFDF5] px-3 text-xs font-semibold text-[#065F46] transition-colors duration-200 ease-editorial hover:bg-[#D1FAE5] disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Mask [CUSTOM]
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

        {/* Animated Live On-Device AI Mask Scanner Progress (Never leaves user guessing!) */}
        {props.isSuggestingMasks && (
          <div
            role="status"
            aria-live="polite"
            className="dossier-enter mt-2.5 space-y-2.5 rounded-xl border border-[#0284C7]/50 bg-[#F8FCFF] p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="led-beacon h-2 w-2 rounded-full bg-[#0284C7]" />
                <span className="text-xs font-bold text-[#0C4A6E]">
                  On-Device AI Scanning for Hidden Entities (0 B Cloud)
                </span>
                <span className="rounded-full border border-[#BAE6FD] bg-[#FFFFFF] px-2 py-0.5 font-mono text-[10px] font-bold text-[#0369A1]">
                  {(props.maskElapsedSeconds ?? 0).toFixed(1)}s
                </span>
              </div>
              {props.onCancelSuggestMasks && (
                <button
                  type="button"
                  onClick={props.onCancelSuggestMasks}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-2.5 text-[10px] font-semibold text-[#9F1239] hover:bg-[#FFE4E6]"
                >
                  <XCircle className="h-3 w-3" aria-hidden="true" />
                  Cancel
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'load', label: '1. Load Local GPU', idx: 0 },
                  { id: 'scan', label: '2. Scan Masked Doc', idx: 1 },
                  { id: 'verify', label: '3. Verify Exact Matches', idx: 2 },
                ] as const
              ).map((st) => {
                const activeIdx =
                  props.maskPhase === 'validating'
                    ? 2
                    : props.maskPhase === 'prefill' || props.maskPhase === 'generating'
                      ? 1
                      : 0;
                const done = st.idx < activeIdx;
                const active = st.idx === activeIdx;
                return (
                  <div
                    key={st.id}
                    className={`relative overflow-hidden rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-all ${
                      active
                        ? 'border-[#0284C7] bg-[#FFFFFF] text-[#0C4A6E] shadow-2xs ring-1 ring-[#0284C7]/20'
                        : done
                          ? 'border-[#059669]/40 bg-[#ECFDF5] text-[#065F46]'
                          : 'border-[#E2DDD3] bg-[#F7F5F0]/70 text-[#6B707D]'
                    }`}
                  >
                    {active && <div className="hero-scan-beam" aria-hidden="true" />}
                    <span className="inline-flex items-center gap-1.5">
                      {done ? (
                        <Check className="h-3 w-3 text-[#059669]" aria-hidden="true" />
                      ) : active ? (
                        <Loader2 className="h-3 w-3 animate-spin text-[#0284C7]" aria-hidden="true" />
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-[#CFC9BC]" />
                      )}
                      <span>{st.label}</span>
                    </span>
                  </div>
                );
              })}
            </div>

            <p className="text-[11px] text-[#075985]">
              {props.maskPhaseDetail || 'Scanning document strictly inside your browser GPU…'}
            </p>

            {props.maskStreamText && props.maskStreamText.trim().length > 0 && (
              <pre className="max-h-24 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-[#BAE6FD] bg-[#FFFFFF] p-2 font-mono text-[10px] text-[#14161B]">
                {props.maskStreamText}
              </pre>
            )}
          </div>
        )}

        {/* Explicit Notice if On-Device Local LLM rejected input/language */}
        {!props.isSuggestingMasks && props.aiMaskNotice && (
          <div
            role="status"
            className="dossier-enter mt-2.5 flex items-start gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[11px] text-[#92400E]"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B45309]" aria-hidden="true" />
            <span>{props.aiMaskNotice}</span>
          </div>
        )}

        {/* Local AI Semantic Mask Suggestions (or clean 0-found completion badge) */}
        {!props.isSuggestingMasks && props.aiMaskSource !== null && props.aiMaskSuggestions.length === 0 && (
          <p className="dossier-enter mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-medium text-[#065F46]">
            <Check className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
            <span>
              {props.aiMaskSource === 'on_device_ai'
                ? 'On-Device AI scan complete — no additional unmasked entities found.'
                : 'Local entity scan complete — no additional unmasked entities found.'}
            </span>
          </p>
        )}

        {!props.isSuggestingMasks && props.aiMaskSuggestions.length > 0 && (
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
                    props.onAddManualTerm(s.term, inferCategoryFromReason(s.reason));
                  }
                }}
                className="text-[11px] font-semibold text-[#075985] underline-offset-2 hover:underline"
              >
                Mask All ({props.aiMaskSuggestions.length})
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {props.aiMaskSuggestions.map((item) => {
                const inferred = inferCategoryFromReason(item.reason);
                return (
                  <button
                    key={`ai-sug-${item.term}`}
                    type="button"
                    onClick={() => {
                      playRedactionClick(false);
                      props.onDismissAiSuggestion?.(item.term);
                    }}
                    title={`Click capsule to deselect "${item.term}" from AI batch`}
                    className="group inline-flex items-center gap-1.5 rounded-full border border-[#0284C7]/50 bg-[#E0F2FE]/85 px-2.5 py-0.5 text-[11px] font-medium text-[#0C4A6E] transition-all hover:border-[#0284C7] hover:bg-[#BAE6FD] hover:line-through"
                  >
                    <span>{item.term}</span>
                    <span className="font-mono text-[10px] text-[#0369A1]">[{inferred}]</span>
                    {item.occurrences !== undefined && item.occurrences > 1 && (
                      <span className="text-[10px] text-[#5A5F6D]">×{item.occurrences}</span>
                    )}
                    <X
                      className="h-2.5 w-2.5 text-[#0369A1] opacity-70 transition-opacity group-hover:opacity-100"
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {(showSuggestedChip || props.manualRules.length > 0 || props.session.entries.length > 0) && (
          <div className="mt-2.5 flex max-h-24 flex-wrap items-center gap-1.5 overflow-y-auto">
            {showSuggestedChip && props.suggestedManualTerm !== null && (
              <button
                type="button"
                onClick={() => {
                  playRedactionClick(true);
                  props.onAddManualTerm(props.suggestedManualTerm ?? '', 'CUSTOM');
                }}
                className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#B45309]/60 bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E] transition-colors duration-200 ease-editorial hover:bg-[#FEF3C7]"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                Mask "{props.suggestedManualTerm}"
              </button>
            )}
            {props.manualRules.map((rule) => (
              <span
                key={rule.term}
                className="inline-flex items-center gap-1 rounded-full border border-[#059669]/35 bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#065F46]"
              >
                <Tag className="h-2.5 w-2.5" aria-hidden="true" />
                <span>{rule.term}</span>
                {rule.category && rule.category !== 'CUSTOM' && (
                  <span className="font-mono text-[9px] font-bold text-[#047857]">
                    {rule.category}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    playRedactionClick(false);
                    props.onRemoveManualTerm(rule.term);
                  }}
                  aria-label={`Remove manual term ${rule.term}`}
                  className="rounded-full p-0.5 hover:bg-[#D1FAE5]"
                >
                  <X className="h-2.5 w-2.5" aria-hidden="true" />
                </button>
              </span>
            ))}
            {visibleEntries.map((entry) => (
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
            {hiddenEntryCount > 0 && (
              <button
                type="button"
                onClick={() => setShowAllTokens(true)}
                className="rounded-md border border-[#D4CFC4] bg-[#F7F5F0] px-2 py-0.5 text-[10px] font-semibold text-[#3F4450] hover:bg-[#ECE8DF]"
              >
                +{hiddenEntryCount} more
              </button>
            )}
          </div>
        )}
      </div>

      {/* Long-Document Audit Toolbar (Supports up to 9,216 tokens cleanly!) */}
      {props.session.rawText.trim().length > 0 && viewMode !== 'json' && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8E4DB] bg-[#F7F5F0]/80 px-3 py-1.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-pressed={!maskedOnlyLines}
              onClick={() => setMaskedOnlyLines(false)}
              className={`rounded-md px-2 py-0.5 font-semibold transition-colors ${
                !maskedOnlyLines
                  ? 'bg-[#FFFFFF] text-[#14161B] shadow-2xs'
                  : 'text-[#5A5F6D] hover:text-[#14161B]'
              }`}
            >
              All Lines ({sanitizedLines.length})
            </button>
            <button
              type="button"
              aria-pressed={maskedOnlyLines}
              onClick={() => setMaskedOnlyLines(true)}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold transition-colors ${
                maskedOnlyLines
                  ? 'bg-[#ECFDF5] text-[#065F46] shadow-2xs'
                  : 'text-[#5A5F6D] hover:text-[#14161B]'
              }`}
            >
              <Filter className="h-3 w-3" aria-hidden="true" />
              Masked Only ({maskedLineCount})
            </button>

            <button
              type="button"
              aria-pressed={tapWordPickMode}
              onClick={() => {
                playRedactionClick(!tapWordPickMode);
                setTapWordPickMode((prev) => !prev);
              }}
              title="When ON, click any individual word in the document to collect it into your batch queue without dragging"
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold transition-colors ${
                tapWordPickMode
                  ? 'border-[#D97706] bg-[#FFFBEB] text-[#92400E] shadow-2xs'
                  : 'border-[#D4CFC4] bg-[#FFFFFF] text-[#4B505C] hover:border-[#D97706]/60 hover:text-[#92400E]'
              }`}
            >
              <Highlighter className="h-3 w-3" aria-hidden="true" />
              <span>Tap-Word Pick: {tapWordPickMode ? 'ON' : 'OFF'}</span>
            </button>

            <button
              type="button"
              aria-pressed={props.deSpecificityShield}
              onClick={() => {
                playRedactionClick(!props.deSpecificityShield);
                props.onToggleDeSpecificityShield(!props.deSpecificityShield);
              }}
              title="Beyond simple [LABEL] masking: generalizes identifying action verbs, exact dates & exact amounts to reduce re-identification specificity while keeping AI risk analysis accurate"
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold transition-colors ${
                props.deSpecificityShield
                  ? 'border-[#6366F1] bg-[#EEF2FF] text-[#3730A3] shadow-2xs'
                  : 'border-[#D4CFC4] bg-[#FFFFFF] text-[#4B505C] hover:border-[#6366F1]/50 hover:text-[#3730A3]'
              }`}
            >
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              <span>
                De-Specificity Shield (Verbs·Dates·Amounts):{' '}
                {props.deSpecificityShield ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>

          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-2 h-3 w-3 text-[#6B707D]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter text or [TOKEN]…"
              aria-label="Filter document lines by word or token"
              className="h-7 w-44 rounded-lg border border-[#D4CFC4] bg-[#FFFFFF] pl-7 pr-2 text-[11px] text-[#14161B] placeholder:text-[#6B707D] focus:border-[#059669] sm:w-56"
            />
          </div>
        </div>
      )}

      {/* Staged Manual Batch Queue (Collect multiple words by drag-snap or tap, then apply ALL as [CUSTOM] at once!) */}
      {stagedTerms.length > 0 ? (
        <div
          role="region"
          aria-label="Staged custom redaction batch"
          className="dossier-enter mt-2.5 rounded-xl border border-[#F59E0B]/60 bg-[#FFFBEB] p-2.5 shadow-xs"
        >
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#92400E]">
              <Highlighter className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
              <span>
                Collected {stagedTerms.length} term(s) — apply all at once as{' '}
                <code className="rounded bg-[#FFFFFF] px-1 font-mono text-[10px]">[CUSTOM]</code>
              </span>
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleApplyStagedBatch}
                className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#18181B] px-3 text-[11px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#047857]"
              >
                <Check className="h-3 w-3" aria-hidden="true" />
                <span>Mask All ({stagedTerms.length}) as [CUSTOM]</span>
              </button>
              <button
                type="button"
                onClick={() => setStagedTerms([])}
                className="inline-flex h-7 items-center rounded-lg border border-[#FDE68A] bg-[#FFFFFF] px-2 text-[11px] font-semibold text-[#92400E] hover:bg-[#FEF3C7]"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {stagedTerms.map((term) => {
              const count = countPhraseOccurrences(props.session.rawText, term);
              return (
                <button
                  key={`staged-${term}`}
                  type="button"
                  onClick={() => {
                    playRedactionClick(false);
                    setStagedTerms((prev) => prev.filter((existing) => existing !== term));
                  }}
                  title={`Click capsule to deselect "${term}" from staged batch`}
                  className="group inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/55 bg-[#FFFFFF] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E] transition-all hover:border-[#D97706] hover:bg-[#FEF3C7] hover:line-through"
                >
                  <span>{term}</span>
                  {count > 1 && <span className="font-mono text-[10px] text-[#B45309]">×{count}</span>}
                  <X
                    className="h-2.5 w-2.5 text-[#B45309] opacity-70 transition-opacity group-hover:opacity-100"
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        props.session.rawText.trim().length > 0 &&
        viewMode !== 'json' && (
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[#5A5F6D]">
            <Highlighter className="h-3 w-3 text-[#059669]" aria-hidden="true" />
            <span>
              {tapWordPickMode ? (
                <>
                  <strong>Tap a word or press &amp; sweep left/right</strong> across adjacent words
                  — release to stage the whole phrase into <code>[CUSTOM]</code> batch.
                </>
              ) : (
                <>
                  <strong>Drag-select</strong> (auto word-snaps) or turn on{' '}
                  <strong>Tap-Word Pick</strong> (tap or press-sweep across words) to batch-mask as{' '}
                  <code>[CUSTOM]</code> · Click any black bar to unmask.
                </>
              )}
            </span>
          </p>
        )
      )}

      {/* Adaptive Viewport-Scaling Payload Inspector Body (Scales cleanly up to 9,216 tokens) */}
      <div
        ref={inspectorRef}
        onMouseUp={handleInspectSelection}
        onKeyUp={handleInspectSelection}
        className="mt-2 max-h-[64vh] min-h-[280px] flex-1 overflow-y-auto rounded-xl border border-[#DDD7CB] bg-[#FAFAF7] p-5"
      >
        {props.session.rawText.trim().length === 0 ? (
          <div className="flex h-48 items-center justify-center text-center text-xs text-[#5A5F6D]">
            Masked preview appears here automatically.
          </div>
        ) : viewMode === 'diff' ? (
          filteredSanitizedLines.length === 0 ? (
            <div className="flex h-32 items-center justify-center text-xs text-[#5A5F6D]">
              No matching lines found for current filter.
            </div>
          ) : (
            <div className="space-y-0.5 font-mono text-xs leading-relaxed text-[#14161B]">
              {filteredSanitizedLines.map((line) => (
                <div key={`sline-${line.lineNumber}`} className="flex items-start gap-3">
                  {(maskedOnlyLines || sanitizedLines.length > 25) && (
                    <span className="w-8 shrink-0 select-none text-right text-[10px] text-[#8A8478]">
                      {line.lineNumber}
                    </span>
                  )}
                  <div className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                    {line.segments.length === 0
                      ? '\u00A0'
                      : line.segments.map((seg, idx) =>
                          seg.kind === 'redacted' ? (
                            renderTactileRedactionBar(
                              seg.token,
                              seg.category,
                              `${seg.token ?? 'tok'}-${line.lineNumber}-${idx}`,
                            )
                          ) : (
                            renderPlainSegment(seg.text, `plain-${line.lineNumber}-${idx}`)
                          ),
                        )}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : viewMode === 'split' ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#FECDD3] bg-[#FFF5F5] p-3">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.08em] text-[#9F1239]">
                Local Raw (Stays in Browser)
              </p>
              <div className="space-y-0.5 font-mono text-[11px] leading-relaxed text-[#14161B]">
                {filteredRawLines.map((line) => (
                  <div
                    key={`rline-${line.lineNumber}`}
                    className="whitespace-pre-wrap break-words"
                  >
                    {line.segments.length === 0
                      ? '\u00A0'
                      : line.segments.map((seg, idx) =>
                          seg.kind === 'redacted' ? (
                            <mark
                              key={`raw-${seg.token ?? 'tok'}-${line.lineNumber}-${idx}`}
                              className="mx-0.5 rounded border border-[#FDA4AF] bg-[#FFE4E6] px-1 py-0.5 font-semibold text-[#9F1239]"
                            >
                              {seg.text}
                            </mark>
                          ) : (
                            <span key={`raw-p-${line.lineNumber}-${idx}`}>{seg.text}</span>
                          ),
                        )}
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-xl border border-[#A7F3D0] bg-[#FFFFFF] p-3">
              <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.08em] text-[#065F46]">
                Sanitized Outbound (0 B Raw PII)
              </p>
              <div className="space-y-0.5 font-mono text-[11px] leading-relaxed text-[#14161B]">
                {filteredSanitizedLines.map((line) => (
                  <div
                    key={`ssline-${line.lineNumber}`}
                    className="whitespace-pre-wrap break-words"
                  >
                    {line.segments.length === 0
                      ? '\u00A0'
                      : line.segments.map((seg, idx) =>
                          seg.kind === 'redacted' ? (
                            renderTactileRedactionBar(
                              seg.token,
                              seg.category,
                              `san-${seg.token ?? 'tok'}-${line.lineNumber}-${idx}`,
                            )
                          ) : (
                            renderPlainSegment(seg.text, `san-p-${line.lineNumber}-${idx}`)
                          ),
                        )}
                  </div>
                ))}
              </div>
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
          humanVerified={hasHumanReviewed}
          compact
        />
      </div>

      {/* Explicit Human Consent Gate + Local Scan Option */}
      <div className="mt-3.5 space-y-2.5 border-t border-[#E8E4DB] pt-3.5">
        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#F59E0B]/45 bg-[#FFFBEB] px-3 py-2.5 text-xs text-[#92400E] transition-colors hover:bg-[#FEF3C7]/70">
          <input
            type="checkbox"
            checked={hasHumanReviewed}
            onChange={(e) => {
              playRedactionClick(e.target.checked);
              setHasHumanReviewed(e.target.checked);
            }}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#D97706] bg-[#FFFFFF] text-[#047857]"
          />
          <span>
            <strong className="text-[#78350F]">Required Human Check (Cloud Gate):</strong> Automated
            patterns cannot guarantee 100% detection. I have inspected the masked text above and
            confirmed no unmasked private details remain before sending to Cloud.
          </span>
        </label>

        <div className="flex items-center justify-between gap-2 text-[11px] text-[#065F46]">
          <span className="inline-flex items-center gap-1 font-medium">
            <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
            <span>
              {props.session.rawPiiSentBytes} B known PII ·{' '}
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
                <span>Approve Masked Text &amp; Run Cloud Deep Audit</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={props.isRunningLocalTriage}
            onClick={props.onRunLocalTriage}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#047857]/40 bg-[#ECFDF5] px-4 text-xs font-semibold text-[#065F46] transition-colors duration-200 ease-editorial hover:bg-[#D1FAE5] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {props.isRunningLocalTriage ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Scanning Locally…</span>
              </>
            ) : (
              <>
                <Cpu className="h-4 w-4" aria-hidden="true" />
                <span>Run Local Redact &amp; Triage (Masked)</span>
              </>
            )}
          </button>
        </div>

        <p className="text-[11px] leading-snug text-[#5A5F6D]">
          <strong className="text-[#065F46]">Why mask?</strong> Pure{' '}
          <strong>On-Device AI</strong> stays 100% on your PC (masking is optional for local-only
          use, helpful for bias-free review &amp; safe exports). For{' '}
          <strong className="text-[#075985]">Cloud Deep Audit</strong>, masking is{' '}
          <strong>mandatory</strong> because only the masked text above leaves your browser (free
          Gemini tier outside EEA/UK/CH may be used for product improvement).
        </p>
      </div>
    </section>
  );
}
