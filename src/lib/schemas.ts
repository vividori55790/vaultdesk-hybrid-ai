import { z } from 'zod';
import { err, makeError, ok, type AppError, type Result } from './errors';

export const ON_DEVICE_MAX_TOKENS = 9216;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB
export const MAX_TEXT_BYTES = 200 * 1024; // 200 KB UTF-8

export const NON_ADVICE_DISCLAIMER =
  'Informational risk triage only — NOT legal, medical, or financial advice. Always consult a qualified professional.';

export const HONEST_BOUNDARY_NOTICE =
  'Best-effort local deterministic PII redaction + mandatory human Payload Inspector gate before optional cloud escalation. Automated patterns may miss uncommon formats—review and manually redact before escalating.';

export const ALLOWED_IMAGE_MIME_TYPES = ['image/png', 'image/jpeg'] as const;
export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const FirebaseConfigSchema = z.object({
  apiKey: z.string().min(10),
  authDomain: z.string().min(4),
  projectId: z.string().min(2),
  storageBucket: z.string().optional(),
  messagingSenderId: z.string().optional(),
  appId: z.string().min(5),
});
export type ValidatedFirebaseConfig = z.infer<typeof FirebaseConfigSchema>;

export const AppCheckEnvSchema = z.object({
  provider: z.enum(['recaptcha-v3', 'recaptcha-enterprise', 'debug']).default('debug'),
  recaptchaSiteKey: z.string().optional(),
  debugToken: z.string().optional(),
});
export type ValidatedAppCheckEnv = z.infer<typeof AppCheckEnvSchema>;

export const RemoteConfigValuesSchema = z.object({
  cloudModel: z.string().min(3).default('gemini-3.5-flash-lite'),
  onDeviceTokenLimit: z.number().int().min(512).max(ON_DEVICE_MAX_TOKENS).default(ON_DEVICE_MAX_TOKENS),
  onDeviceTimeoutMs: z.number().int().min(3000).max(300000).default(180000),
  cloudTimeoutMs: z.number().int().min(3000).max(180000).default(120000),
  enableCloudFallbackOnTriage: z.boolean().default(false),
});
export type RemoteConfigValues = z.infer<typeof RemoteConfigValuesSchema>;

export const DEFAULT_REMOTE_CONFIG: RemoteConfigValues = {
  cloudModel: 'gemini-3.5-flash-lite',
  onDeviceTokenLimit: ON_DEVICE_MAX_TOKENS,
  onDeviceTimeoutMs: 180000,
  cloudTimeoutMs: 120000,
  enableCloudFallbackOnTriage: false,
};

export const UrgencyLevelSchema = z.enum(['low', 'medium', 'high']);
export type UrgencyLevel = z.infer<typeof UrgencyLevelSchema>;

export const LocalTriageOutputSchema = z.object({
  documentType: z.string().min(1).max(80),
  summary: z.string().min(1).max(1500),
  urgency: UrgencyLevelSchema,
  keyObservations: z.array(z.string().min(1).max(300)).min(1).max(6),
  recommendedNextStep: z.string().min(1).max(400),
});
export type LocalTriageOutput = z.infer<typeof LocalTriageOutputSchema>;

export const RiskSeveritySchema = z.enum(['low', 'medium', 'high', 'critical']);
export type RiskSeverity = z.infer<typeof RiskSeveritySchema>;

export const CloudRiskClauseSchema = z.object({
  clauseTitle: z.string().min(1).max(120),
  severity: RiskSeveritySchema,
  summary: z.string().min(1).max(600),
  negotiationTip: z.string().min(1).max(500),
  redactedTokensReferenced: z.array(z.string().max(40)).max(12),
});
export type CloudRiskClause = z.infer<typeof CloudRiskClauseSchema>;

export const CloudRiskAuditSchema = z.object({
  overallRisk: RiskSeveritySchema,
  riskScore: z.number().min(0).max(100),
  executiveSummary: z.string().min(1).max(1500),
  clauses: z.array(CloudRiskClauseSchema).min(1).max(10),
  missingContextWarnings: z.array(z.string().max(300)).max(5),
  disclaimer: z.string().min(1).max(400),
});
export type CloudRiskAudit = z.infer<typeof CloudRiskAuditSchema>;

export interface ImageValidationInput {
  readonly name: string;
  readonly type: string;
  readonly size: number;
  readonly bytes: Uint8Array;
}

export interface ValidatedImageArtifact {
  readonly name: string;
  readonly mimeType: AllowedImageMimeType;
  readonly sizeBytes: number;
  readonly base64Data: string;
}

/**
 * Checks raw file magic bytes for PNG (89 50 4E 47 0D 0A 1A 0A) or JPEG (FF D8 FF).
 */
export function detectImageMagicMime(bytes: Uint8Array): AllowedImageMimeType | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  return null;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function validateImageArtifact(
  input: ImageValidationInput,
): Result<ValidatedImageArtifact, AppError> {
  if (input.size <= 0 || input.bytes.length === 0) {
    return err(
      makeError(
        'INVALID_INPUT',
        'Uploaded image file is empty (0 bytes).',
        'Select a valid PNG or JPEG image file.',
        false,
      ),
    );
  }
  if (input.size > MAX_IMAGE_BYTES || input.bytes.length > MAX_IMAGE_BYTES) {
    return err(
      makeError(
        'FILE_TOO_LARGE',
        `Image "${input.name}" exceeds the 4 MB limit (${(input.size / (1024 * 1024)).toFixed(2)} MB).`,
        'Compress or resize the image under 4 MB before loading.',
        false,
      ),
    );
  }
  if (input.type !== 'image/png' && input.type !== 'image/jpeg') {
    return err(
      makeError(
        'UNSUPPORTED_MIME',
        `Unsupported image type "${input.type || 'unknown'}". Only PNG and JPEG are supported by on-device Gemini Nano.`,
        'Convert the document image to PNG or JPEG and try again.',
        false,
      ),
    );
  }
  const magicMime = detectImageMagicMime(input.bytes);
  if (magicMime === null || magicMime !== input.type) {
    return err(
      makeError(
        'MAGIC_BYTES_MISMATCH',
        `File signature for "${input.name}" does not match declared MIME type (${input.type}).`,
        'Ensure the file is a genuine, uncorrupted PNG or JPEG image.',
        false,
      ),
    );
  }

  return ok({
    name: input.name,
    mimeType: magicMime,
    sizeBytes: input.bytes.length,
    base64Data: uint8ArrayToBase64(input.bytes),
  });
}

export function validateTextDocument(rawText: string): Result<string, AppError> {
  const trimmed = rawText.trim();
  if (trimmed.length === 0) {
    return err(
      makeError(
        'INVALID_INPUT',
        'Document text is empty.',
        'Paste a document or load one of the synthetic sample documents.',
        false,
      ),
    );
  }
  const utf8Bytes = new TextEncoder().encode(rawText).length;
  if (utf8Bytes > MAX_TEXT_BYTES) {
    return err(
      makeError(
        'FILE_TOO_LARGE',
        `Document text exceeds the 200 KB limit (${Math.ceil(utf8Bytes / 1024)} KB).`,
        'Trim the document to the specific clauses you want to triage.',
        false,
      ),
    );
  }
  return ok(rawText);
}

export interface TokenBudgetEstimate {
  readonly estimatedTokens: number;
  readonly limitTokens: number;
  readonly utilizationPct: number;
  readonly exceedsOnDeviceLimit: boolean;
}

export function estimateOnDeviceTokens(
  text: string,
  hasImage: boolean,
  limitTokens: number = ON_DEVICE_MAX_TOKENS,
): TokenBudgetEstimate {
  const safeLimit = Number.isFinite(limitTokens) && limitTokens > 0 ? limitTokens : ON_DEVICE_MAX_TOKENS;
  const textTokens = Math.ceil(text.length / 3.5);
  const imageTokens = hasImage ? 1200 : 0;
  const estimatedTokens = textTokens + imageTokens;
  const rawPct = (estimatedTokens / safeLimit) * 100;
  const utilizationPct = Number.isFinite(rawPct) ? Math.min(100, Math.round(rawPct)) : 100;
  return {
    estimatedTokens,
    limitTokens: safeLimit,
    utilizationPct,
    exceedsOnDeviceLimit: estimatedTokens > safeLimit,
  };
}

export function truncateTextForTokenLimit(
  text: string,
  hasImage: boolean,
  limitTokens: number = ON_DEVICE_MAX_TOKENS,
): { readonly text: string; readonly truncated: boolean } {
  const reserveTokens = (hasImage ? 1200 : 0) + 512; // image + prompt overhead
  const availableTextTokens = Math.max(256, limitTokens - reserveTokens);
  const maxChars = Math.floor(availableTextTokens * 3.5);
  if (text.length <= maxChars) {
    return { text, truncated: false };
  }
  return {
    text: `${text.slice(0, maxChars)}\n\n[TRUNCATED_FOR_ON_DEVICE_TOKEN_LIMIT]`,
    truncated: true,
  };
}

/**
 * Extracts and validates JSON from a model response using a Zod schema.
 */
export function parseModelJsonWithSchema<T>(
  rawText: string,
  schema: z.ZodType<T>,
): Result<T, AppError> {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (cleaned.length === 0) {
    return err(
      makeError(
        'AI_SCHEMA_INVALID',
        'Model returned an empty response instead of structured JSON.',
        'Retry the inference or switch to deterministic local triage.',
        true,
      ),
    );
  }

  let parsedUnknown: unknown;
  try {
    parsedUnknown = JSON.parse(cleaned);
  } catch (parseErr: unknown) {
    const detail = parseErr instanceof Error ? parseErr.message : 'Invalid JSON syntax';
    return err(
      makeError(
        'AI_SCHEMA_INVALID',
        `AI output was not valid JSON (${detail}).`,
        'Retry the request; the response failed strict Zod schema validation.',
        true,
      ),
    );
  }

  const zodResult = schema.safeParse(parsedUnknown);
  if (!zodResult.success) {
    const firstIssue = zodResult.error.issues[0];
    const issuePath = firstIssue ? firstIssue.path.join('.') || 'root' : 'root';
    const issueMsg = firstIssue ? firstIssue.message : 'Schema mismatch';
    return err(
      makeError(
        'AI_SCHEMA_INVALID',
        `AI JSON failed schema validation at "${issuePath}": ${issueMsg}`,
        'Retry the escalation request or inspect local deterministic findings.',
        true,
      ),
    );
  }

  return ok(zodResult.data);
}
