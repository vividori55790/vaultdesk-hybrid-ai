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
  | 'SECRET'
  | 'PERSON'
  | 'ORG'
  | 'PROJECT'
  | 'ADDRESS'
  | 'ID'
  | 'GENERALIZED'
  | 'CUSTOM';

export interface ManualRedactionRule {
  readonly term: string;
  readonly category?: PiiCategory;
}

export interface FirewallOptions {
  /**
   * Anti-Fingerprinting / De-Specificity Shield:
   * Generalizes uniquely identifying action verbs (e.g. wired -> [TRANSFER_N]),
   * exact calendar dates (2026-03-14 -> [Q1_2026_N]), and exact monetary figures
   * ($47,382.50 -> [~50K_N]) while preserving analytical risk meaning and full
   * local browser rehydration.
   */
  readonly deSpecificityShield?: boolean;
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
  readonly tokenPrefix?: string;
}

const VERB_GENERALIZATION_RULES: ReadonlyArray<{
  readonly regex: RegExp;
  readonly prefix: string;
}> = [
  { regex: /\b(?:wired|remitted|disbursed)\b/gi, prefix: 'TRANSFER' },
  { regex: /\b(?:terminated|fired|laid\s+off|dismissed)\b/gi, prefix: 'END_ROLE' },
  { regex: /\b(?:diagnosed\s+with|treated\s+for)\b/gi, prefix: 'CLINICAL_EVAL' },
  { regex: /\b(?:prescribed|administered)\b/gi, prefix: 'TREATMENT_ACTION' },
  { regex: /\b(?:sued|litigated|subpoenaed)\b/gi, prefix: 'LEGAL_ACTION' },
  { regex: /\b(?:acquired|merged\s+with|spun\s+off)\b/gi, prefix: 'TRANSACTION' },
  { regex: /(?:권고사직|해고했다|해고됨)/g, prefix: 'END_ROLE' },
  { regex: /(?:진단받음|진단받았다|처방함|처방받음)/g, prefix: 'CLINICAL_EVAL' },
  { regex: /(?:송금했다|이체했다|송금|이체)/g, prefix: 'TRANSFER' },
  { regex: /(?:고소했다|소송을\s*제기)/g, prefix: 'LEGAL_ACTION' },
];

function bucketCurrencyPrefix(rawAmount: string): string {
  const numeric = Number(rawAmount.replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(numeric) || numeric <= 0) return 'AMOUNT';
  if (numeric < 1000) return 'AMOUNT_UNDER_1K';
  if (numeric < 10000) return `AMOUNT_~${Math.max(1, Math.round(numeric / 1000))}K`;
  if (numeric < 100000) return `AMOUNT_~${Math.round(numeric / 10000) * 10}K`;
  if (numeric < 1000000) return `AMOUNT_~${Math.round(numeric / 100000) * 100}K`;
  return `AMOUNT_~${Math.max(1, Math.round(numeric / 1000000))}M`;
}

function quarterPrefixFromIsoDate(iso: string): string {
  const m = /(\d{4})[-/](\d{1,2})/.exec(iso);
  if (!m) return 'DATE_WINDOW';
  const year = m[1] ?? 'YYYY';
  const month = Number(m[2] ?? '1');
  const q = Math.min(4, Math.max(1, Math.ceil(month / 3)));
  return `DATE_Q${q}_${year}`;
}

function collectDeSpecificityCandidates(text: string): RawMatch[] {
  const results: RawMatch[] = [];

  // 1. Specific identifying action verbs -> neutral semantic equivalents
  for (const rule of VERB_GENERALIZATION_RULES) {
    const cloned = new RegExp(rule.regex.source, rule.regex.flags);
    let m: RegExpExecArray | null = cloned.exec(text);
    while (m !== null) {
      results.push({
        start: m.index,
        end: m.index + m[0].length,
        value: m[0],
        category: 'GENERALIZED',
        source: 'auto',
        priority: 55,
        tokenPrefix: rule.prefix,
      });
      if (m[0].length === 0) cloned.lastIndex += 1;
      m = cloned.exec(text);
    }
  }

  // 2. Exact ISO / slashed calendar dates -> Quarter + Year window
  const dateRegex = /\b20\d{2}[-/](?:0?[1-9]|1[0-2])[-/](?:0?[1-9]|[12]\d|3[01])\b/g;
  let dm: RegExpExecArray | null = dateRegex.exec(text);
  while (dm !== null) {
    results.push({
      start: dm.index,
      end: dm.index + dm[0].length,
      value: dm[0],
      category: 'GENERALIZED',
      source: 'auto',
      priority: 58,
      tokenPrefix: quarterPrefixFromIsoDate(dm[0]),
    });
    dm = dateRegex.exec(text);
  }

  // 3. Exact monetary figures ($47,382.50 / USD 12,450) -> order-of-magnitude bucket
  const moneyRegex = /(?:\$|USD\s*)\d{1,3}(?:,\d{3})+(?:\.\d{2})?|\$\d{3,}(?:\.\d{2})?/g;
  let mm: RegExpExecArray | null = moneyRegex.exec(text);
  while (mm !== null) {
    results.push({
      start: mm.index,
      end: mm.index + mm[0].length,
      value: mm[0],
      category: 'GENERALIZED',
      source: 'auto',
      priority: 56,
      tokenPrefix: bucketCurrencyPrefix(mm[0]),
    });
    mm = moneyRegex.exec(text);
  }

  return results;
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
  options?: FirewallOptions,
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

  // 1b. High-Risk Technical Secrets & Credentials (Higher priority than EMAIL so DB URIs are never half-masked!)
  candidates.push(
    ...collectRegexMatches(
      text,
      /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|mssql):\/\/[^\s"'<>]+/gi,
      'SECRET',
      96,
      'auto',
    ),
  );
  candidates.push(
    ...collectRegexMatches(
      text,
      /\b(?:AKIA|ASIA|AIDA|AROA)[0-9A-Z]{16}\b/g,
      'SECRET',
      96,
      'auto',
    ),
  );
  candidates.push(
    ...collectRegexMatches(
      text,
      /(?:Temporary\s+SSO\s+Password|Password|Passcode|Secret\s+Access\s+Key|Secret\s+Key|API\s+Key|Access\s+Token|Private\s+Key|CVV|CVC)[^\S\r\n]*[:=][^\S\r\n]*(\S{3,96})/gi,
      'SECRET',
      95,
      'auto',
      1,
    ),
  );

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

  // 4b. Government IDs, Tax IDs, SWIFT/BIC, Static IPv4 & Date of Birth
  candidates.push(
    ...collectRegexMatches(
      text,
      /(?:Passport(?:\s+Number|\s+No\.?)?|Driver[’']?s\s+License(?:\s+No\.?)?|Tax\s+Identification\s+Number(?:\s*\(TIN\))?|TIN|EIN|SWIFT(?:\s*\/\s*BIC)?(?:\s+Code)?)[^\S\r\n]*[:#][^\S\r\n]*((?=[A-Z0-9-]*\d)[A-Z0-9-]{6,24})/gi,
      'ID',
      85,
      'auto',
      1,
    ),
  );
  candidates.push(
    ...collectRegexMatches(
      text,
      /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g,
      'ID',
      85,
      'auto',
    ),
  );
  candidates.push(
    ...collectRegexMatches(
      text,
      /(?:Date\s+of\s+Birth|DOB|생년월일)[^\S\r\n]*[:：][^\S\r\n]*([A-Za-z]+\s+\d{1,2},?\s+\d{4}|\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})/gi,
      'ID',
      83,
      'auto',
      1,
    ),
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

  // 6. IBAN & Formatted Account / Routing Numbers (MUST contain a digit after explicit separator so words like "Number" never match!)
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
      /(?:Account[ \t]*(?:#|No\.?|Number)?|Acct[ \t]*(?:#|No\.?)?|Routing[ \t]*(?:#|No\.?|Number)?(?:\s*\([A-Z]{2,5}\))?|계좌번호)[^\S\r\n]*[:#][^\S\r\n]*((?=[A-Z0-9-]*\d)[A-Z0-9-]{6,24})/gi,
      'IBAN',
      80,
      'auto',
      1,
    ),
  );

  // 7. International / US / Korean Phone Numbers (Higher priority than generic dashed-account numbers!)
  candidates.push(
    ...collectRegexMatches(
      text,
      /(?:\+\d{1,3}[ \t.-]?)?(?:\(\d{2,4}\)|\b01[016789]|\b\d{3})[ \t.-]\d{3,4}[ \t.-]\d{4}\b/g,
      'PHONE',
      78,
      'auto',
    ),
  );
  candidates.push(
    ...collectRegexMatches(
      text,
      /\+\d{1,3}[ \t.-]\d{1,4}[ \t.-]\d{3,4}[ \t.-]\d{3,4}\b/g,
      'PHONE',
      78,
      'auto',
    ),
  );

  // Generic 3-segment bank account numbers (lower priority than PHONE so "+1 415-555-0192" stays PHONE)
  candidates.push(
    ...collectRegexMatches(
      text,
      /\b\d{3,4}-\d{2,6}-\d{4,6}\b/g,
      'IBAN',
      72,
      'auto',
    ),
  );

  // 8. Contextual Person Names (English & Korean labels + honorifics; never cross line breaks)
  candidates.push(
    ...collectRegexMatches(
      text,
      /(?:Client|Contractor|Vendor|Patient|Employee|Cardholder|Account Holder|Prepared for|Signed by|Authorized Signatory|Signatory|Primary Care Physician|Emergency Contact|Full Legal Name|Contact|Name)[^\S\r\n]*:[^\S\r\n]*([A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+){1,2})/g,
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

  if (options?.deSpecificityShield) {
    candidates.push(...collectDeSpecificityCandidates(text));
  }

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
    SECRET: 0,
    PERSON: 0,
    ORG: 0,
    PROJECT: 0,
    ADDRESS: 0,
    ID: 0,
    GENERALIZED: 0,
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
  // Strip our own redaction tokens (e.g. [ID_1], [CARD_1]) before scanning so short custom terms
  // like "ID" or "CA" never falsely match letters inside the redaction tokens themselves!
  const textWithoutTokens = sanitizedText.replace(/\[[A-Z0-9_~]+_\d+\]/g, '');

  for (const entry of entries) {
    if (!entry.enabled) {
      continue;
    }
    if (entry.originalValue.length > 0 && textWithoutTokens.includes(entry.originalValue)) {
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
  options?: FirewallOptions,
): FirewallSession {
  const candidates = detectAllCandidates(rawText, manualTerms, options);
  const matches = selectNonOverlappingMatches(candidates);

  const prefixCounters = new Map<string, number>();
  const valueToEntryKey = new Map<string, { token: string; category: PiiCategory; source: 'auto' | 'manual'; occurrences: number }>();

  const matchTokens: Array<{
    readonly match: RawMatch;
    readonly token: string;
    readonly enabled: boolean;
  }> = [];

  for (const m of matches) {
    const prefix = m.tokenPrefix ?? m.category;
    const dedupKey = `${m.category}::${prefix}::${m.value}`;
    const existing = valueToEntryKey.get(dedupKey);
    if (existing) {
      existing.occurrences += 1;
      matchTokens.push({
        match: m,
        token: existing.token,
        enabled: !disabledTokens.has(existing.token),
      });
    } else {
      const seq = (prefixCounters.get(prefix) ?? 0) + 1;
      prefixCounters.set(prefix, seq);
      const token = `[${prefix}_${seq}]`;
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
    const firstSep = dedupKey.indexOf('::');
    const secondSep = firstSep >= 0 ? dedupKey.indexOf('::', firstSep + 2) : -1;
    const originalValue = secondSep >= 0 ? dedupKey.slice(secondSep + 2) : dedupKey;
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

  const tokenRegex = /\[[A-Z0-9_~]+_\d+\]/g;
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
