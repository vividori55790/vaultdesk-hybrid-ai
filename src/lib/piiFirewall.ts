/**
 * Local Deterministic Privacy Firewall & Manual Redaction Engine.
 * Runs 100% locally in-memory. Produces a compile-time branded `SanitizedPayload`
 * so raw document text can never be passed directly to cloud escalation APIs.
 */

export type PiiCategory =
  | 'EMAIL'
  | 'PHONE'
  | 'SSN'
  | 'KR_RRN'
  | 'CARD'
  | 'IBAN'
  | 'PERSON'
  | 'ORG'
  | 'PROJECT'
  | 'ADDRESS'
  | 'ID'
  | 'CUSTOM';

export interface ManualRedactionRule {
  readonly term: string;
  readonly category?: PiiCategory;
}

export interface RedactionEntry {
  readonly token: string;
  readonly category: PiiCategory;
  readonly originalValue: string;
  readonly source: 'auto' | 'manual';
  readonly enabled: boolean;
  readonly occurrences: number;
}

declare const SanitizedPayloadBrand: unique symbol;

export interface SanitizedPayload {
  readonly [SanitizedPayloadBrand]: true;
  readonly sanitizedText: string;
  readonly redactionCount: number;
  readonly activeTokenCount: number;
  readonly categories: Readonly<Record<PiiCategory, number>>;
  readonly imageBytesIncluded: 0;
  readonly createdAtIso: string;
}

export interface DiffSegment {
  readonly text: string;
  readonly kind: 'plain' | 'redacted';
  readonly token?: string;
  readonly category?: PiiCategory;
}

export interface RehydratedSegment {
  readonly text: string;
  readonly kind: 'plain' | 'restored';
  readonly token?: string;
  readonly category?: PiiCategory;
}

export interface FirewallSession {
  readonly rawText: string;
  readonly entries: readonly RedactionEntry[];
  readonly sanitizedPayload: SanitizedPayload;
  readonly rawSegments: readonly DiffSegment[];
  readonly sanitizedSegments: readonly DiffSegment[];
  readonly leakedActiveCount: number;
  readonly rawPiiSentBytes: number;
}

interface RawMatch {
  readonly start: number;
  readonly end: number;
  readonly value: string;
  readonly category: PiiCategory;
  readonly source: 'auto' | 'manual';
  readonly priority: number;
}

export function isValidLuhn(digitsOnly: string): boolean {
  if (!/^\d{13,19}$/.test(digitsOnly)) {
    return false;
  }
  let sum = 0;
  let shouldDouble = false;
  for (let i = digitsOnly.length - 1; i >= 0; i -= 1) {
    const ch = digitsOnly.charCodeAt(i);
    if (ch < 48 || ch > 57) {
      return false;
    }
    let digit = ch - 48;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function collectRegexMatches(
  text: string,
  regex: RegExp,
  category: PiiCategory,
  priority: number,
  source: 'auto' | 'manual',
  groupIndex = 0,
  predicate?: (value: string) => boolean,
): RawMatch[] {
  const flags = regex.flags.includes('g') ? regex.flags : `${regex.flags}g`;
  const cloned = new RegExp(regex.source, flags);
  const results: RawMatch[] = [];

  let match: RegExpExecArray | null = cloned.exec(text);
  while (match !== null) {
    const captured = match[groupIndex];
    if (captured !== undefined && captured.trim().length > 0) {
      const full = match[0];
      const offsetInFull = groupIndex === 0 ? 0 : full.indexOf(captured);
      if (offsetInFull >= 0) {
        const start = match.index + offsetInFull;
        const end = start + captured.length;
        if (!predicate || predicate(captured)) {
          results.push({
            start,
            end,
            value: captured,
            category,
            source,
            priority,
          });
        }
      }
    }
    if (match[0].length === 0) {
      cloned.lastIndex += 1;
    }
    match = cloned.exec(text);
  }
  return results;
}

function detectAllCandidates(
  text: string,
  manualTerms: readonly (string | ManualRedactionRule)[],
): RawMatch[] {
  const candidates: RawMatch[] = [];

  // 1. Custom manual terms (highest priority so user overrides always win)
  for (const rawEntry of manualTerms) {
    const term = (typeof rawEntry === 'string' ? rawEntry : rawEntry.term).trim();
    const category: PiiCategory =
      typeof rawEntry === 'string' ? 'CUSTOM' : (rawEntry.category ?? 'CUSTOM');
    if (term.length < 2) {
      continue;
    }
    const escaped = escapeRegExp(term);
    candidates.push(
      ...collectRegexMatches(text, new RegExp(escaped, 'gi'), category, 100, 'manual'),
    );
  }

  // 2. Emails
  candidates.push(
    ...collectRegexMatches(
      text,
      /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      'EMAIL',
      90,
      'auto',
    ),
  );

  // 3. Korean Resident Registration Number (e.g. 990101-1234567)
  candidates.push(
    ...collectRegexMatches(text, /\b\d{6}-[1-4]\d{6}\b/g, 'KR_RRN', 88, 'auto'),
  );

  // 4. US SSN (including synthetic 000-00-0000 / 900-xx-xxxx patterns)
  candidates.push(
    ...collectRegexMatches(text, /\b\d{3}-\d{2}-\d{4}\b/g, 'SSN', 86, 'auto'),
  );

  // 5. Payment Card Numbers (13-19 digits, Luhn validated)
  candidates.push(
    ...collectRegexMatches(
      text,
      /\b(?:\d[ -]*?){13,19}\b/g,
      'CARD',
      84,
      'auto',
      0,
      (val) => {
        const digits = val.replace(/\D/g, '');
        return isValidLuhn(digits);
      },
    ),
  );

  // 6. IBAN & Formatted Account Numbers
  candidates.push(
    ...collectRegexMatches(
      text,
      /\b[A-Z]{2}\d{2}[A-Z0-9]{10,28}\b/g,
      'IBAN',
      82,
      'auto',
    ),
  );
  candidates.push(
    ...collectRegexMatches(
      text,
      /(?:Account[ \t]*(?:#|No\.?|Number)?|Acct[ \t]*(?:#|No\.?)?|Routing[ \t]*(?:#|No\.?)?|계좌번호)[^\S\r\n]*[:#-]?[^\S\r\n]*([A-Z0-9-]{6,24})/gi,
      'IBAN',
      80,
      'auto',
      1,
    ),
  );
  candidates.push(
    ...collectRegexMatches(
      text,
      /\b\d{3,4}-\d{2,6}-\d{4,6}\b/g,
      'IBAN',
      76,
      'auto',
    ),
  );

  // 7. International / US / Korean Phone Numbers
  candidates.push(
    ...collectRegexMatches(
      text,
      /(?:\+\d{1,3}[ \t.-]?)?(?:\(\d{2,4}\)|\b01[016789]|\b\d{3})[ \t.-]\d{3,4}[ \t.-]\d{4}\b/g,
      'PHONE',
      74,
      'auto',
    ),
  );
  candidates.push(
    ...collectRegexMatches(
      text,
      /\+\d{1,3}[ \t.-]\d{1,4}[ \t.-]\d{3,4}[ \t.-]\d{3,4}\b/g,
      'PHONE',
      74,
      'auto',
    ),
  );

  // 8. Contextual Person Names (English & Korean labels + honorifics; never cross line breaks)
  candidates.push(
    ...collectRegexMatches(
      text,
      /(?:Client|Contractor|Vendor|Patient|Employee|Cardholder|Account Holder|Prepared for|Signed by|Contact|Name)[^\S\r\n]*:[^\S\r\n]*([A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+){1,2})/g,
      'PERSON',
      70,
      'auto',
      1,
    ),
  );
  candidates.push(
    ...collectRegexMatches(
      text,
      /\b(?:Dr\.|Mr\.|Ms\.|Mrs\.)[ \t]+([A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+){0,2})/g,
      'PERSON',
      68,
      'auto',
      0,
    ),
  );
  candidates.push(
    ...collectRegexMatches(
      text,
      /(?:성명|고객명|계약자|환자명)[^\S\r\n]*[:：][^\S\r\n]*([가-힣]{2,5})/g,
      'PERSON',
      70,
      'auto',
      1,
    ),
  );

  return candidates;
}

function selectNonOverlappingMatches(candidates: readonly RawMatch[]): RawMatch[] {
  // Priority DESC first so user manual rules (priority 100) ALWAYS win over overlapping auto matches,
  // regardless of which match begins earlier in the string.
  const sorted = [...candidates].sort((a, b) => {
    if (a.priority !== b.priority) return b.priority - a.priority;
    const lenDiff = b.end - b.start - (a.end - a.start);
    if (lenDiff !== 0) return lenDiff;
    return a.start - b.start;
  });

  const accepted: RawMatch[] = [];
  for (const candidate of sorted) {
    const overlaps = accepted.some(
      (existing) => !(candidate.end <= existing.start || candidate.start >= existing.end),
    );
    if (!overlaps) {
      accepted.push(candidate);
    }
  }
  accepted.sort((a, b) => a.start - b.start);
  return accepted;
}

function emptyCategoryCounts(): Record<PiiCategory, number> {
  return {
    EMAIL: 0,
    PHONE: 0,
    SSN: 0,
    KR_RRN: 0,
    CARD: 0,
    IBAN: 0,
    PERSON: 0,
    ORG: 0,
    PROJECT: 0,
    ADDRESS: 0,
    ID: 0,
    CUSTOM: 0,
  };
}

/**
 * Verifies that zero active (enabled) PII values remain inside the sanitized text.
 */
export function verifyZeroLeak(
  sanitizedText: string,
  entries: readonly RedactionEntry[],
): { readonly leakedCount: number; readonly rawPiiSentBytes: number } {
  let leakedCount = 0;
  let leakedBytes = 0;
  const encoder = new TextEncoder();

  for (const entry of entries) {
    if (!entry.enabled) {
      continue;
    }
    if (entry.originalValue.length > 0 && sanitizedText.includes(entry.originalValue)) {
      leakedCount += 1;
      leakedBytes += encoder.encode(entry.originalValue).length;
    }
  }
  return { leakedCount, rawPiiSentBytes: leakedBytes };
}

/**
 * Builds an immutable, auditable FirewallSession from raw text, manual redaction terms,
 * and an optional set of tokens disabled by the user.
 */
export function buildFirewallSession(
  rawText: string,
  manualTerms: readonly (string | ManualRedactionRule)[] = [],
  disabledTokens: ReadonlySet<string> = new Set<string>(),
): FirewallSession {
  const candidates = detectAllCandidates(rawText, manualTerms);
  const matches = selectNonOverlappingMatches(candidates);

  const categoryCounters = emptyCategoryCounts();
  const valueToEntryKey = new Map<string, { token: string; category: PiiCategory; source: 'auto' | 'manual'; occurrences: number }>();

  const matchTokens: Array<{
    readonly match: RawMatch;
    readonly token: string;
    readonly enabled: boolean;
  }> = [];

  for (const m of matches) {
    const dedupKey = `${m.category}::${m.value}`;
    const existing = valueToEntryKey.get(dedupKey);
    if (existing) {
      existing.occurrences += 1;
      matchTokens.push({
        match: m,
        token: existing.token,
        enabled: !disabledTokens.has(existing.token),
      });
    } else {
      categoryCounters[m.category] += 1;
      const seq = categoryCounters[m.category];
      const token = `[${m.category}_${seq}]`;
      valueToEntryKey.set(dedupKey, {
        token,
        category: m.category,
        source: m.source,
        occurrences: 1,
      });
      matchTokens.push({
        match: m,
        token,
        enabled: !disabledTokens.has(token),
      });
    }
  }

  const entries: RedactionEntry[] = [];
  for (const [dedupKey, info] of valueToEntryKey.entries()) {
    const separatorIdx = dedupKey.indexOf('::');
    const originalValue = separatorIdx >= 0 ? dedupKey.slice(separatorIdx + 2) : dedupKey;
    entries.push({
      token: info.token,
      category: info.category,
      originalValue,
      source: info.source,
      enabled: !disabledTokens.has(info.token),
      occurrences: info.occurrences,
    });
  }

  const rawSegments: DiffSegment[] = [];
  const sanitizedSegments: DiffSegment[] = [];
  let sanitizedBuilder = '';
  let cursor = 0;

  for (const item of matchTokens) {
    if (item.match.start > cursor) {
      const plainChunk = rawText.slice(cursor, item.match.start);
      rawSegments.push({ text: plainChunk, kind: 'plain' });
      sanitizedSegments.push({ text: plainChunk, kind: 'plain' });
      sanitizedBuilder += plainChunk;
    }
    if (item.enabled) {
      rawSegments.push({
        text: item.match.value,
        kind: 'redacted',
        token: item.token,
        category: item.match.category,
      });
      sanitizedSegments.push({
        text: item.token,
        kind: 'redacted',
        token: item.token,
        category: item.match.category,
      });
      sanitizedBuilder += item.token;
    } else {
      rawSegments.push({ text: item.match.value, kind: 'plain' });
      sanitizedSegments.push({ text: item.match.value, kind: 'plain' });
      sanitizedBuilder += item.match.value;
    }
    cursor = item.match.end;
  }

  if (cursor < rawText.length) {
    const tail = rawText.slice(cursor);
    rawSegments.push({ text: tail, kind: 'plain' });
    sanitizedSegments.push({ text: tail, kind: 'plain' });
    sanitizedBuilder += tail;
  }

  const activeCategoryCounts = emptyCategoryCounts();
  let activeTokenCount = 0;
  let redactionCount = 0;
  for (const entry of entries) {
    if (entry.enabled) {
      activeTokenCount += 1;
      redactionCount += entry.occurrences;
      activeCategoryCounts[entry.category] += entry.occurrences;
    }
  }

  const leakCheck = verifyZeroLeak(sanitizedBuilder, entries);

  const sanitizedPayload = {
    sanitizedText: sanitizedBuilder,
    redactionCount,
    activeTokenCount,
    categories: activeCategoryCounts,
    imageBytesIncluded: 0 as const,
    createdAtIso: new Date().toISOString(),
  } as SanitizedPayload;

  return {
    rawText,
    entries,
    sanitizedPayload,
    rawSegments,
    sanitizedSegments,
    leakedActiveCount: leakCheck.leakedCount,
    rawPiiSentBytes: leakCheck.rawPiiSentBytes,
  };
}

/**
 * Re-hydrates `[CATEGORY_N]` placeholders back into original values strictly inside the browser.
 */
export function rehydrateText(
  sanitizedOutput: string,
  entries: readonly RedactionEntry[],
): { readonly fullText: string; readonly segments: readonly RehydratedSegment[] } {
  const tokenMap = new Map<string, RedactionEntry>();
  for (const entry of entries) {
    if (entry.enabled) {
      tokenMap.set(entry.token, entry);
    }
  }

  if (tokenMap.size === 0 || sanitizedOutput.length === 0) {
    return {
      fullText: sanitizedOutput,
      segments: sanitizedOutput.length > 0 ? [{ text: sanitizedOutput, kind: 'plain' }] : [],
    };
  }

  const tokenRegex =
    /\[(?:EMAIL|PHONE|SSN|KR_RRN|CARD|IBAN|PERSON|ORG|PROJECT|ADDRESS|ID|CUSTOM)_\d+\]/g;
  const segments: RehydratedSegment[] = [];
  let fullText = '';
  let cursor = 0;

  let match: RegExpExecArray | null = tokenRegex.exec(sanitizedOutput);
  while (match !== null) {
    const matchedToken = match[0];
    if (match.index > cursor) {
      const plain = sanitizedOutput.slice(cursor, match.index);
      segments.push({ text: plain, kind: 'plain' });
      fullText += plain;
    }
    const entry = tokenMap.get(matchedToken);
    if (entry) {
      segments.push({
        text: entry.originalValue,
        kind: 'restored',
        token: entry.token,
        category: entry.category,
      });
      fullText += entry.originalValue;
    } else {
      segments.push({ text: matchedToken, kind: 'plain' });
      fullText += matchedToken;
    }
    cursor = match.index + matchedToken.length;
    match = tokenRegex.exec(sanitizedOutput);
  }

  if (cursor < sanitizedOutput.length) {
    const tail = sanitizedOutput.slice(cursor);
    segments.push({ text: tail, kind: 'plain' });
    fullText += tail;
  }

  return { fullText, segments };
}
