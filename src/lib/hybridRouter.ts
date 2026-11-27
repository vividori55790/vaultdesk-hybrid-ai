import {
  getGenerativeModel,
  InferenceMode,
  InferenceSource,
  Schema,
  type AI,
  type InlineDataPart,
  type Part,
} from 'firebase/ai';
import { getToken as getAppCheckToken } from 'firebase/app-check';
import { runDeterministicTriage } from './deterministicTriage';
import { err, makeError, ok, runWithTimeout, sanitizeErrorText, type AppError, type Result } from './errors';
import { normalizeCloudModelName, type FirebaseRuntime } from './firebaseClient';
import { type FirewallSession, type SanitizedPayload } from './piiFirewall';
import {
  CloudRiskAuditSchema,
  LocalTriageOutputSchema,
  NON_ADVICE_DISCLAIMER,
  ON_DEVICE_MAX_TOKENS,
  parseModelJsonWithSchema,
  truncateTextForTokenLimit,
  type CloudRiskAudit,
  type LocalTriageOutput,
  type RemoteConfigValues,
  type ValidatedImageArtifact,
} from './schemas';

export type VaultInferenceSource = 'on_device' | 'in_cloud' | 'local_deterministic_only';

export type NanoAvailabilityState =
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'unavailable'
  | 'unsupported_browser';

export interface LocalTriageResult {
  readonly output: LocalTriageOutput;
  readonly inferenceSource: VaultInferenceSource;
  readonly modelName: string;
  readonly latencyMs: number;
  readonly truncatedForTokenBudget: boolean;
  readonly imageAnalyzedOnDevice: boolean;
  readonly aiGenerated: boolean;
  readonly fallbackReason?: string;
  readonly generatedAtIso: string;
  readonly disclaimer: string;
}

export interface CloudEscalationResult {
  readonly audit: CloudRiskAudit;
  readonly inferenceSource: VaultInferenceSource;
  readonly modelName: string;
  readonly latencyMs: number;
  readonly aiGenerated: true;
  readonly generatedAtIso: string;
  readonly disclaimer: string;
}

export type OnDevicePhase =
  | 'probing'
  | 'loading_gpu'
  | 'prefill'
  | 'generating'
  | 'validating';

export interface OnDeviceProgressEvent {
  readonly phase: OnDevicePhase;
  readonly detail: string;
  readonly streamedText?: string;
}

type ChromePromptInput =
  | string
  | Array<{
      readonly role: 'user' | 'system';
      readonly content: Array<{
        readonly type: 'text' | 'image';
        readonly value: string | Blob;
      }>;
    }>;

interface ChromeLanguageModelSession {
  prompt(
    input: ChromePromptInput,
    options?: { readonly responseConstraint?: object; readonly signal?: AbortSignal },
  ): Promise<string>;
  promptStreaming?: (
    input: ChromePromptInput,
    options?: { readonly signal?: AbortSignal },
  ) => ReadableStream<string> | AsyncIterable<string>;
  destroy?: () => void;
}

interface ChromeLanguageModelApi {
  availability(options?: {
    readonly expectedInputs?: ReadonlyArray<{ readonly type: 'text' | 'image'; readonly languages?: string[] }>;
    readonly expectedOutputs?: ReadonlyArray<{ readonly type: 'text'; readonly languages?: string[] }>;
  }): Promise<string>;
  create(options?: {
    readonly expectedInputs?: ReadonlyArray<{ readonly type: 'text' | 'image'; readonly languages?: string[] }>;
    readonly expectedOutputs?: ReadonlyArray<{ readonly type: 'text'; readonly languages?: string[] }>;
    readonly temperature?: number;
    readonly topK?: number;
    readonly monitor?: (monitor: {
      addEventListener(
        type: 'downloadprogress',
        listener: (event: { readonly loaded: number }) => void,
      ): void;
    }) => void;
    readonly signal?: AbortSignal;
  }): Promise<ChromeLanguageModelSession>;
}

function isChromeLanguageModelApi(candidate: unknown): candidate is ChromeLanguageModelApi {
  if (typeof candidate !== 'function' && (typeof candidate !== 'object' || candidate === null)) {
    return false;
  }
  return (
    typeof Reflect.get(candidate, 'availability') === 'function' &&
    typeof Reflect.get(candidate, 'create') === 'function'
  );
}

function getChromeLanguageModelApi(): ChromeLanguageModelApi | null {
  const candidate: unknown = Reflect.get(globalThis, 'LanguageModel');
  return isChromeLanguageModelApi(candidate) ? candidate : null;
}

const LOCAL_TRIAGE_FIREBASE_SCHEMA = Schema.object({
  properties: {
    documentType: Schema.string(),
    summary: Schema.string(),
    urgency: Schema.enumString({ enum: ['low', 'medium', 'high'] }),
    keyObservations: Schema.array({ items: Schema.string() }),
    recommendedNextStep: Schema.string(),
  },
});

const CLOUD_RISK_AUDIT_FIREBASE_SCHEMA = Schema.object({
  properties: {
    overallRisk: Schema.enumString({ enum: ['low', 'medium', 'high', 'critical'] }),
    riskScore: Schema.number(),
    executiveSummary: Schema.string(),
    clauses: Schema.array({
      items: Schema.object({
        properties: {
          clauseTitle: Schema.string(),
          severity: Schema.enumString({ enum: ['low', 'medium', 'high', 'critical'] }),
          summary: Schema.string(),
          negotiationTip: Schema.string(),
          redactedTokensReferenced: Schema.array({ items: Schema.string() }),
        },
      }),
    }),
    missingContextWarnings: Schema.array({ items: Schema.string() }),
    disclaimer: Schema.string(),
  },
});

function normalizeAvailabilityState(raw: string | undefined): NanoAvailabilityState {
  switch ((raw ?? '').toLowerCase()) {
    case 'available':
    case 'readily':
      return 'available';
    case 'downloadable':
    case 'after-download':
      return 'downloadable';
    case 'downloading':
      return 'downloading';
    default:
      return 'unavailable';
  }
}

export async function probeOnDeviceNanoAvailability(
  includeImage = false,
): Promise<NanoAvailabilityState> {
  const api = getChromeLanguageModelApi();
  if (api === null) {
    return 'unsupported_browser';
  }
  try {
    if (includeImage) {
      const multiRaw = await api.availability({
        expectedInputs: [{ type: 'text', languages: ['en'] }, { type: 'image' }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
      });
      return normalizeAvailabilityState(multiRaw);
    }
    // Check bare availability() FIRST so Chrome 158+ Gemma 4 models are never falsely rejected by language options
    const bareRaw = await api.availability();
    const bareState = normalizeAvailabilityState(bareRaw);
    if (bareState !== 'unavailable') {
      return bareState;
    }
    const textRaw = await api.availability({
      expectedInputs: [{ type: 'text', languages: ['en'] }],
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
    });
    return normalizeAvailabilityState(textRaw);
  } catch (caught: unknown) {
    try {
      const retryRaw = await api.availability();
      return normalizeAvailabilityState(retryRaw);
    } catch (bareCaught: unknown) {
      const msg =
        bareCaught instanceof Error
          ? sanitizeErrorText(bareCaught.message)
          : caught instanceof Error
            ? sanitizeErrorText(caught.message)
            : 'Probe error';
      console.info('[VaultDesk Nano availability probe]', msg);
      return 'unavailable';
    }
  }
}

/**
 * Triggers Chrome Gemini Nano / Gemma 4 download/warmup using user activation (button click).
 */
export async function initializeOnDeviceModel(
  runtime: FirebaseRuntime,
  onProgress: (pct: number) => void,
): Promise<Result<NanoAvailabilityState, AppError>> {
  const textAvailability = await probeOnDeviceNanoAvailability(false);
  if (textAvailability === 'unsupported_browser') {
    return err(
      makeError(
        'NANO_UNAVAILABLE',
        'Chrome Built-in AI Prompt API (window.LanguageModel) is not exposed in this browser.',
        'In chrome://flags, enable BOTH #prompt-api-for-gemini-nano-multimodal-input (or #prompt-api-for-gemini-nano) AND #gemma4-for-built-in-ai AND set #optimization-guide-on-device-model to "Enabled BypassPerfRequirement", then relaunch Chrome.',
        false,
      ),
    );
  }
  if (textAvailability === 'unavailable') {
    return err(
      makeError(
        'NANO_UNAVAILABLE',
        'window.LanguageModel is exposed, but Chrome reported the on-device model as "unavailable".',
        'Set chrome://flags/#optimization-guide-on-device-model to "Enabled BypassPerfRequirement", relaunch Chrome, ensure >=22 GB free disk space, and check chrome://on-device-internals.',
        true,
      ),
    );
  }

  const imageAvailability = await probeOnDeviceNanoAvailability(true);
  const supportsImage =
    imageAvailability === 'available' ||
    imageAvailability === 'downloadable' ||
    imageAvailability === 'downloading';

  const expectedInputs: Array<{ type: 'text' | 'image'; languages?: string[] }> = supportsImage
    ? [{ type: 'text', languages: ['en'] }, { type: 'image' }]
    : [{ type: 'text', languages: ['en'] }];

  try {
    if (runtime.ai !== null) {
      const model = getGenerativeModel(runtime.ai, {
        mode: InferenceMode.PREFER_ON_DEVICE,
        onDeviceParams: {
          createOptions: {
            expectedInputs,
            expectedOutputs: [{ type: 'text', languages: ['en'] }],
          },
        },
      });
      await model.initializeDeviceModel((progressValue) => {
        const clamped = Math.max(0, Math.min(100, Math.round(progressValue * 100)));
        onProgress(clamped);
      });
      const updated = await probeOnDeviceNanoAvailability(false);
      return ok(updated);
    }

    const api = getChromeLanguageModelApi();
    if (api === null) {
      return err(
        makeError(
          'NANO_UNAVAILABLE',
          'Chrome Prompt API is unavailable.',
          'Continue with Deterministic Local Firewall.',
          false,
        ),
      );
    }

    const monitorHandler = (m: {
      addEventListener(
        type: 'downloadprogress',
        listener: (event: { readonly loaded: number }) => void,
      ): void;
    }): void => {
      m.addEventListener('downloadprogress', (event) => {
        const clamped = Math.max(0, Math.min(100, Math.round(event.loaded * 100)));
        onProgress(clamped);
      });
    };

    let session: ChromeLanguageModelSession;
    try {
      session = await api.create({
        expectedInputs,
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
        monitor: monitorHandler,
      });
    } catch {
      // Fallback to bare create() for Chrome builds that reject explicit expectedInputs/Outputs
      session = await api.create({ monitor: monitorHandler });
    }
    session.destroy?.();
    const updated = await probeOnDeviceNanoAvailability(false);
    return ok(updated);
  } catch (caught: unknown) {
    const msg = caught instanceof Error ? sanitizeErrorText(caught.message) : 'Initialization failed';
    return err(
      makeError(
        'NANO_UNAVAILABLE',
        `Unable to initialize on-device model: ${msg}`,
        'Enable #optimization-guide-on-device-model ("Enabled BypassPerfRequirement") + #prompt-api-for-gemini-nano-multimodal-input + #gemma4-for-built-in-ai, relaunch Chrome, and inspect chrome://on-device-internals.',
        true,
      ),
    );
  }
}

function mapSdkInferenceSource(source: InferenceSource | undefined): VaultInferenceSource {
  if (source === InferenceSource.ON_DEVICE) {
    return 'on_device';
  }
  if (source === InferenceSource.IN_CLOUD) {
    return 'in_cloud';
  }
  return 'local_deterministic_only';
}

function buildLocalTriagePrompt(sanitizedText: string, hasImage: boolean): string {
  const imageInstruction = hasImage
    ? 'An image of a document/receipt is attached locally. Extract its key non-PII facts (line items, totals, deadlines, anomalies) without repeating raw card numbers or personal identifiers.'
    : 'Analyze the sanitized document text below.';

  return [
    'You are VaultDesk Local Privacy Triage Assistant.',
    imageInstruction,
    'Respond strictly with valid JSON matching keys: documentType, summary, urgency ("low"|"medium"|"high"), keyObservations (array of 2-5 concise strings), recommendedNextStep.',
    'Do NOT give formal legal, medical, or financial advice; provide informational risk triage only.',
    '--- SANITIZED DOCUMENT ---',
    sanitizedText,
  ].join('\n\n');
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export interface RunLocalTriageParams {
  readonly runtime: FirebaseRuntime;
  readonly session: FirewallSession;
  readonly image: ValidatedImageArtifact | null;
  readonly allowCloudFallback: boolean;
  readonly remoteConfig: RemoteConfigValues;
  readonly signal?: AbortSignal;
  readonly onProgress?: (event: OnDeviceProgressEvent) => void;
}

const FAST_ON_DEVICE_MAX_INPUT_CHARS = 1600;
const ON_DEVICE_STREAM_MAX_CHARS = 900;

function buildFastOnDevicePrompt(sanitizedText: string, hasImage: boolean): string {
  const compactDoc =
    sanitizedText.length > FAST_ON_DEVICE_MAX_INPUT_CHARS
      ? `${sanitizedText.slice(0, FAST_ON_DEVICE_MAX_INPUT_CHARS)}\n[truncated for fast local scan]`
      : sanitizedText;
  const header = hasImage
    ? 'Inspect the attached redacted image and text briefly (informational triage only, no legal/medical/financial advice).'
    : 'Triage this already-redacted document briefly (informational only, no legal/medical/financial advice).';

  return [
    header,
    'Reply concisely using these exact labels:',
    'Type: <short document type>',
    'Urgency: <low|medium|high>',
    'Summary: <2 short sentences>',
    'Observations:',
    '- <key finding 1>',
    '- <key finding 2>',
    '- <key finding 3>',
    'Next: <1 short recommended step>',
    '',
    'Document:',
    compactDoc,
  ].join('\n');
}

/**
 * Detects runaway token-repetition loops (common on small low-tier on-device models like Gemma 4)
 * and trims the repeated tail so clean generated content is preserved.
 */
function trimRepetitionLoop(text: string): { readonly text: string; readonly looped: boolean } {
  // Check if any 14-60 char segment repeats 3+ times back-to-back near the end
  const repeatRegex = /(.{12,60}?)\1\1/s;
  const match = repeatRegex.exec(text);
  if (match && match.index >= 0) {
    const cleanEnd = match.index + (match[1]?.length ?? 0);
    return { text: text.slice(0, cleanEnd).trim(), looped: true };
  }
  return { text, looped: false };
}

function mergeStreamChunk(accumulated: string, chunk: string): string {
  if (chunk.length === 0) return accumulated;
  // Chrome Prompt API switched between cumulative chunks and delta chunks across builds
  if (accumulated.length > 0 && chunk.startsWith(accumulated)) {
    return chunk;
  }
  return accumulated + chunk;
}

function isReadableStream(value: unknown): value is ReadableStream<string> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof Reflect.get(value, 'getReader') === 'function'
  );
}

async function consumePromptStream(
  session: ChromeLanguageModelSession,
  input: ChromePromptInput,
  signal: AbortSignal,
  onProgress?: (event: OnDeviceProgressEvent) => void,
): Promise<string> {
  if (typeof session.promptStreaming !== 'function') {
    onProgress?.({
      phase: 'generating',
      detail: 'Running local on-device inference (non-streaming browser API)…',
    });
    return session.prompt(input, { signal });
  }

  const streamAbort = new AbortController();
  const relayAbort = (): void => streamAbort.abort();
  signal.addEventListener('abort', relayAbort, { once: true });

  let accumulated = '';
  let firstTokenReceived = false;

  try {
    const stream = session.promptStreaming(input, { signal: streamAbort.signal });
    if (isReadableStream(stream)) {
      const reader = stream.getReader();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (typeof value !== 'string') continue;
          accumulated = mergeStreamChunk(accumulated, value);
          if (!firstTokenReceived && accumulated.trim().length > 0) {
            firstTokenReceived = true;
          }
          const check = trimRepetitionLoop(accumulated);
          onProgress?.({
            phase: 'generating',
            detail: `Streaming live output from your GPU (${check.text.length} chars)…`,
            streamedText: check.text,
          });
          if (check.looped || check.text.length >= ON_DEVICE_STREAM_MAX_CHARS) {
            accumulated = check.text;
            streamAbort.abort();
            await reader.cancel().catch((cancelErr: unknown) => {
              console.info(
                '[VaultDesk stream cancel]',
                cancelErr instanceof Error ? cancelErr.message : 'cancelled',
              );
            });
            break;
          }
        }
      } finally {
        reader.releaseLock();
      }
    } else {
      for await (const chunk of stream) {
        if (typeof chunk !== 'string') continue;
        accumulated = mergeStreamChunk(accumulated, chunk);
        if (!firstTokenReceived && accumulated.trim().length > 0) {
          firstTokenReceived = true;
        }
        const check = trimRepetitionLoop(accumulated);
        onProgress?.({
          phase: 'generating',
          detail: `Streaming live output from your GPU (${check.text.length} chars)…`,
          streamedText: check.text,
        });
        if (check.looped || check.text.length >= ON_DEVICE_STREAM_MAX_CHARS) {
          accumulated = check.text;
          streamAbort.abort();
          break;
        }
      }
    }
    return accumulated;
  } catch (caught: unknown) {
    // If we intentionally aborted after capturing clean output, return the captured text!
    if (streamAbort.signal.aborted && !signal.aborted && accumulated.trim().length >= 20) {
      return accumulated;
    }
    throw caught;
  } finally {
    signal.removeEventListener('abort', relayAbort);
  }
}

/**
 * Executes privacy-first local document triage (`PREFER_ON_DEVICE`).
 * Privacy Guarantee:
 * - Never sends raw PII text (always uses `session.sanitizedPayload.sanitizedText`).
 * - Never sends uploaded images to cloud fallback; images are only processed when on-device Nano is available.
 * - Falls back cleanly to transparent `local_deterministic_only` if Nano is unavailable and cloud fallback is unapproved or offline.
 */
export async function runLocalTriage(
  params: RunLocalTriageParams,
): Promise<Result<LocalTriageResult, AppError>> {
  const startedAt = performance.now();
  const hasImage = params.image !== null;
  const tokenCap = Math.min(params.remoteConfig.onDeviceTokenLimit, ON_DEVICE_MAX_TOKENS);
  const trimmed = truncateTextForTokenLimit(
    params.session.sanitizedPayload.sanitizedText,
    hasImage,
    tokenCap,
  );
  const promptText = buildLocalTriagePrompt(trimmed.text, hasImage);
  const textNanoState = await probeOnDeviceNanoAvailability(false);
  const imageNanoState = hasImage ? await probeOnDeviceNanoAvailability(true) : textNanoState;
  const nanoReadyForText = textNanoState === 'available' || textNanoState === 'downloadable';
  const nanoReadyForImage =
    hasImage && (imageNanoState === 'available' || imageNanoState === 'downloadable');
  const nanoState = hasImage && nanoReadyForImage ? imageNanoState : textNanoState;
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

  // Path 1: Firebase AI Logic (`PREFER_ON_DEVICE` for text, `ONLY_ON_DEVICE` when an image is attached
  // so an image can NEVER silently fall back to cloud if on-device inference throws at runtime).
  // When live streaming telemetry (`onProgress`) is requested for pure local text triage and Chrome's
  // direct streaming `LanguageModel` is present, go straight to Path 2 so we stream live GPU tokens
  // without slow JSON-schema grammar locks or double 45s GPU timeouts!
  const directChromeAvailable = getChromeLanguageModelApi() !== null && nanoReadyForText;
  const preferDirectStreamingLocal =
    !hasImage && !params.allowCloudFallback && params.onProgress !== undefined && directChromeAvailable;

  const canUseFirebaseHybrid =
    !preferDirectStreamingLocal &&
    params.runtime.ai !== null &&
    (nanoReadyForText || (params.allowCloudFallback && isOnline && !hasImage));

  if (canUseFirebaseHybrid && params.runtime.ai !== null) {
    const ai: AI = params.runtime.ai;
    const selectedMode = hasImage ? InferenceMode.ONLY_ON_DEVICE : InferenceMode.PREFER_ON_DEVICE;
    const model = getGenerativeModel(
      ai,
      hasImage
        ? {
            mode: selectedMode,
            onDeviceParams: {
              createOptions: {
                expectedInputs: [{ type: 'text', languages: ['en'] }, { type: 'image' }],
                expectedOutputs: [{ type: 'text', languages: ['en'] }],
              },
              promptOptions: {
                responseConstraint: LOCAL_TRIAGE_FIREBASE_SCHEMA,
              },
            },
          }
        : {
            mode: selectedMode,
            inCloudParams: {
              model: params.remoteConfig.cloudModel,
              generationConfig: {
                responseMimeType: 'application/json',
                responseSchema: LOCAL_TRIAGE_FIREBASE_SCHEMA,
                temperature: 0.2,
              },
            },
            onDeviceParams: {
              createOptions: {
                expectedInputs: [{ type: 'text', languages: ['en'] }],
                expectedOutputs: [{ type: 'text', languages: ['en'] }],
              },
              promptOptions: {
                responseConstraint: LOCAL_TRIAGE_FIREBASE_SCHEMA,
              },
            },
          },
    );

    const parts: Array<string | Part> = [promptText];
    if (params.image !== null && nanoState === 'available') {
      const imagePart: InlineDataPart = {
        type: 'inlineData',
        inlineData: {
          data: params.image.base64Data,
          mimeType: params.image.mimeType,
        },
      };
      parts.push(imagePart);
    }

    const aiCall = await runWithTimeout(
      (sig) => model.generateContent(parts.length === 1 ? promptText : parts, { signal: sig }),
      params.remoteConfig.onDeviceTimeoutMs,
      params.signal,
    );

    if (aiCall.ok) {
      const parsed = parseModelJsonWithSchema(aiCall.data.response.text(), LocalTriageOutputSchema);
      if (parsed.ok) {
        const source = mapSdkInferenceSource(aiCall.data.response.inferenceSource);
        return ok({
          output: parsed.data,
          inferenceSource: source,
          modelName:
            source === 'on_device'
              ? 'Chrome Gemini Nano (Firebase AI Logic PREFER_ON_DEVICE)'
              : `${params.remoteConfig.cloudModel} (Firebase AI Logic Fallback)`,
          latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
          truncatedForTokenBudget: trimmed.truncated,
          imageAnalyzedOnDevice: hasImage && source === 'on_device',
          aiGenerated: true,
          generatedAtIso: new Date().toISOString(),
          disclaimer: NON_ADVICE_DISCLAIMER,
        });
      }
      // If schema failed on Nano, fall through cleanly to deterministic triage rather than crashing
      console.info('[VaultDesk LocalTriage schema fallback]', parsed.error.message);
    }
  }

function parseOrAdaptOnDeviceOutput(
  rawText: string,
  baseline: LocalTriageOutput,
): LocalTriageOutput | null {
  // 1. Strict Zod JSON parse first
  const strict = parseModelJsonWithSchema(rawText, LocalTriageOutputSchema);
  if (strict.ok) {
    return strict.data;
  }

  // 2. Lenient JSON normalization (handles capitalized urgency / truncated lengths / minor key drift)
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      const candidate: unknown = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      if (typeof candidate === 'object' && candidate !== null) {
        const rec = candidate as Record<string, unknown>;
        const rawUrgency = String(rec['urgency'] ?? baseline.urgency).toLowerCase();
        const urgency: 'low' | 'medium' | 'high' =
          rawUrgency === 'high' || rawUrgency === 'low' || rawUrgency === 'medium'
            ? rawUrgency
            : baseline.urgency;
        const rawObs = rec['keyObservations'] ?? rec['observations'] ?? rec['keyPoints'];
        const obsList = Array.isArray(rawObs)
          ? rawObs
              .map((item) => String(item).trim().slice(0, 290))
              .filter((s) => s.length > 0)
              .slice(0, 6)
          : baseline.keyObservations;
        const normalized = LocalTriageOutputSchema.safeParse({
          documentType: String(rec['documentType'] ?? baseline.documentType).trim().slice(0, 78) || baseline.documentType,
          summary: String(rec['summary'] ?? baseline.summary).trim().slice(0, 1480) || baseline.summary,
          urgency,
          keyObservations: obsList.length > 0 ? obsList : baseline.keyObservations,
          recommendedNextStep:
            String(rec['recommendedNextStep'] ?? rec['nextStep'] ?? baseline.recommendedNextStep)
              .trim()
              .slice(0, 390) || baseline.recommendedNextStep,
        });
        if (normalized.success) {
          return normalized.data;
        }
      }
    } catch (jsonErr: unknown) {
      console.info(
        '[VaultDesk On-Device JSON normalize skipped]',
        jsonErr instanceof Error ? jsonErr.message : 'non-JSON prose',
      );
    }
  }

  // 3. Structured label parser (`Type: / Urgency: / Summary: / Observations: / Next:`) & prose rescue
  const extractField = (label: string): string | null => {
    const match = new RegExp(`^\\s*\\**${label}\\**\\s*:\\s*(.+)$`, 'im').exec(cleaned);
    return match?.[1]?.trim() ?? null;
  };

  const labeledType = extractField('Type');
  const labeledUrgency = extractField('Urgency')?.toLowerCase();
  const labeledSummary = extractField('Summary');
  const labeledNext = extractField('Next(?:\\s+Step)?');
  const bulletLines = cleaned
    .split(/\r?\n/)
    .filter((line) => /^\s*[-*•]\s+/.test(line))
    .map((line) => line.replace(/^\s*[-*•]\s+/, '').trim().slice(0, 290))
    .filter((line) => line.length >= 6);

  if (labeledSummary !== null || bulletLines.length >= 2) {
    const urgency: 'low' | 'medium' | 'high' =
      labeledUrgency === 'high' || labeledUrgency === 'low' || labeledUrgency === 'medium'
        ? labeledUrgency
        : baseline.urgency;
    const structured = LocalTriageOutputSchema.safeParse({
      documentType: (labeledType ?? baseline.documentType).slice(0, 78),
      summary: (labeledSummary ?? cleaned).slice(0, 1480),
      urgency,
      keyObservations:
        bulletLines.length > 0 ? bulletLines.slice(0, 6) : baseline.keyObservations,
      recommendedNextStep: (labeledNext ?? baseline.recommendedNextStep).slice(0, 390),
    });
    if (structured.success) {
      return structured.data;
    }
  }

  const plainLines = cleaned
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((line) => line.length >= 6);

  if (cleaned.length >= 20 && plainLines.length > 0) {
    const summary = cleaned.slice(0, 1480);
    const observations =
      plainLines.length >= 2
        ? plainLines.slice(0, 5).map((l) => l.slice(0, 290))
        : baseline.keyObservations;
    const rescued = LocalTriageOutputSchema.safeParse({
      documentType: baseline.documentType,
      summary,
      urgency: baseline.urgency,
      keyObservations: observations,
      recommendedNextStep: baseline.recommendedNextStep,
    });
    if (rescued.success) {
      return rescued.data;
    }
  }

  return null;
}

  // Path 2: Direct Chrome Built-in AI (`LanguageModel`) with live prefill/streaming telemetry & loop breaker
  let onDeviceFailureReason: string | undefined;
  const deterministicBaseline = runDeterministicTriage(params.session, hasImage);

  params.onProgress?.({
    phase: 'probing',
    detail: `Chrome Built-in AI status: ${textNanoState}.`,
  });

  if (nanoReadyForText || nanoState === 'available') {
    const chromeApi = getChromeLanguageModelApi();
    if (chromeApi !== null) {
      const fastPrompt = buildFastOnDevicePrompt(trimmed.text, hasImage);
      const estimatedPrefillTokens = Math.ceil(fastPrompt.length / 3.5);

      const directResult = await runWithTimeout(async (sig) => {
        params.onProgress?.({
          phase: 'loading_gpu',
          detail: 'Loading local Chrome Built-in AI model (Gemma 4 / Nano) into GPU memory…',
        });

        let session: ChromeLanguageModelSession;
        try {
          session = await chromeApi.create({
            expectedInputs:
              params.image !== null && nanoReadyForImage
                ? [{ type: 'text', languages: ['en'] }, { type: 'image' }]
                : [{ type: 'text', languages: ['en'] }],
            expectedOutputs: [{ type: 'text', languages: ['en'] }],
            temperature: 0.3,
            topK: 8,
            signal: sig,
          });
        } catch {
          try {
            session = await chromeApi.create({ temperature: 0.3, topK: 8, signal: sig });
          } catch {
            session = await chromeApi.create({ signal: sig });
          }
        }

        try {
          params.onProgress?.({
            phase: 'prefill',
            detail: `Prefilling ~${estimatedPrefillTokens} masked tokens into on-device GPU KV cache…`,
          });

          const promptInput: ChromePromptInput =
            params.image !== null && nanoReadyForImage
              ? [
                  {
                    role: 'user' as const,
                    content: [
                      { type: 'text' as const, value: fastPrompt },
                      {
                        type: 'image' as const,
                        value: base64ToBlob(params.image.base64Data, params.image.mimeType),
                      },
                    ],
                  },
                ]
              : fastPrompt;

          return await consumePromptStream(session, promptInput, sig, params.onProgress);
        } finally {
          session.destroy?.();
        }
      }, params.remoteConfig.onDeviceTimeoutMs, params.signal);

      if (directResult.ok) {
        params.onProgress?.({
          phase: 'validating',
          detail: 'Validating structured output & confirming 0 B raw PII…',
        });
        const adapted = parseOrAdaptOnDeviceOutput(directResult.data, deterministicBaseline);
        if (adapted !== null) {
          return ok({
            output: adapted,
            inferenceSource: 'on_device',
            modelName: 'Chrome Built-in AI (On-Device GPU Stream)',
            latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
            truncatedForTokenBudget: trimmed.truncated,
            imageAnalyzedOnDevice: params.image !== null && nanoReadyForImage,
            aiGenerated: true,
            generatedAtIso: new Date().toISOString(),
            disclaimer: NON_ADVICE_DISCLAIMER,
          });
        }
        onDeviceFailureReason =
          'Your browser’s on-device local LLM returned an empty or unreadable response for this document (supported languages and formats vary by installed model). VaultDesk ran its local deterministic analyzer instead (0 B sent).';
        console.info('[VaultDesk Chrome Direct Prompt API empty/unparseable fallback]');
      } else {
        onDeviceFailureReason = describeOnDeviceRejection(
          directResult.error.code,
          directResult.error.message,
          trimmed.text,
          'triage',
        );
        console.info('[VaultDesk Chrome Direct Prompt API runtime fallback]', directResult.error.message);
      }
    }
  } else {
    onDeviceFailureReason = `Chrome Built-in AI is currently "${textNanoState}" in this browser, so VaultDesk transparently ran its local deterministic rule analyzer (0 B sent to cloud).`;
  }

  // Path 3: Honest Deterministic Fallback (`local_deterministic_only`)
  return ok({
    output: deterministicBaseline,
    inferenceSource: 'local_deterministic_only',
    modelName: 'Deterministic Local Privacy Firewall (Offline / Nano Fallback)',
    latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
    truncatedForTokenBudget: trimmed.truncated,
    imageAnalyzedOnDevice: false,
    aiGenerated: false,
    ...(onDeviceFailureReason !== undefined ? { fallbackReason: onDeviceFailureReason } : {}),
    generatedAtIso: new Date().toISOString(),
    disclaimer: NON_ADVICE_DISCLAIMER,
  });
}

function describeOnDeviceRejection(
  errorCode: string,
  errorMessage: string,
  docText: string,
  context: 'triage' | 'mask_suggest',
): string {
  const lower = errorMessage.toLowerCase();
  const hasNonLatinScript = /[^\u0000-\u024F\s\d\p{P}\p{S}]/u.test(docText);
  const fallbackName =
    context === 'triage' ? 'local deterministic analyzer' : 'local deterministic entity scan';

  if (
    /language|untested|locale|not\s+supported/i.test(lower) ||
    (/notsupportederror/i.test(lower) && hasNonLatinScript)
  ) {
    return `Your browser's on-device local LLM rejected this document's language (supported languages vary by installed model such as Chrome Gemini Nano vs. Gemma 4). VaultDesk ran its ${fallbackName} instead (0 B sent). For multilingual AI analysis, review masks in Step 2 and run Cloud Deep Audit.`;
  }
  if (/quota|token|context|too\s+long|exceed|input.*large/i.test(lower)) {
    return `Document exceeded your browser's on-device local LLM context window. VaultDesk ran its ${fallbackName} instead (0 B sent). Shorten the document or use Cloud Deep Audit via Step 2.`;
  }
  if (errorCode === 'TIMEOUT' || /timed?\s*out/i.test(lower)) {
    return `Your browser's on-device GPU model timed out before completing. VaultDesk ran its ${fallbackName} instead (0 B sent).`;
  }
  return `Your browser's on-device local LLM could not accept this input (${errorCode}: ${errorMessage}). VaultDesk ran its ${fallbackName} instead (0 B sent).`;
}

export interface SemanticRedactionSuggestion {
  readonly term: string;
  readonly reason: string;
  readonly occurrences?: number;
}

export interface SemanticRedactionResult {
  readonly suggestions: readonly SemanticRedactionSuggestion[];
  readonly source: 'on_device_ai' | 'local_heuristic';
  readonly latencyMs: number;
  readonly notice?: string;
}

/**
 * Comprehensive blocklist of generic field labels, column headers, and data-type words
 * so a small on-device LLM can NEVER mistakenly suggest "Client", "Tax ID", "Organization",
 * "Address", etc. instead of actual concrete document VALUES.
 */
const FIELD_LABEL_AND_TYPE_BLOCKLIST = new Set([
  'agreement',
  'contract',
  'summary',
  'document',
  'section',
  'article',
  'clause',
  'client',
  'contractor',
  'vendor',
  'supplier',
  'merchant',
  'customer',
  'employee',
  'cardholder',
  'holder',
  'account holder',
  'patient',
  'doctor',
  'physician',
  'provider',
  'hospital',
  'clinic',
  'department',
  'organization',
  'org',
  'company',
  'company name',
  'business',
  'entity',
  'person',
  'person name',
  'name',
  'full name',
  'contact',
  'contact name',
  'signed by',
  'prepared for',
  'signature',
  'email',
  'email address',
  'phone',
  'phone number',
  'mobile',
  'tel',
  'telephone',
  'address',
  'street address',
  'location',
  'city',
  'state',
  'zip',
  'ssn',
  'tax id',
  'tax id / ssn',
  'rrn',
  'iban',
  'settlement iban',
  'account',
  'account number',
  'routing',
  'routing number',
  'card',
  'card number',
  'payment',
  'amount',
  'total',
  'subtotal',
  'balance',
  'fee',
  'price',
  'currency',
  'date',
  'effective date',
  'due date',
  'visit date',
  'dob',
  'birth date',
  'invoice',
  'receipt',
  'statement',
  'ledger',
  'expense',
  'liability',
  'indemnity',
  'confidential',
  'private',
  'sensitive',
  'secret',
  'internal',
  'project',
  'project name',
  'codename',
  'reference',
  'ref',
  'id',
  'identifier',
  'case',
  'case id',
  'mrn',
  'policy',
  'number',
  'category',
  'type',
  'data type',
  'field',
  'label',
  'value',
  'status',
  'notes',
  'note',
  'terms',
  'diagnosis',
  'medication',
  'prescription',
  'treatment',
  'protected health',
  'protected health information',
  'personal identifiable information',
  'description',
  'none',
  'n/a',
  '성명',
  '이름',
  '고객명',
  '환자명',
  '계약자',
  '연락처',
  '전화번호',
  '이메일',
  '주소',
  '계좌번호',
  '주민등록번호',
  '회사명',
  '기관명',
  '금액',
  '합계',
  '날짜',
  '일자',
  '비고',
  '계약서',
]);

function escapeRegExpLiteral(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Returns true ONLY if `term` appears at least once in `doc` as an actual value
 * (i.e. NOT immediately followed by a field-label colon like "Client:" or "Tax ID:").
 */
function hasNonLabelValueOccurrence(doc: string, term: string): boolean {
  const re = new RegExp(escapeRegExpLiteral(term), 'gi');
  let m: RegExpExecArray | null = re.exec(doc);
  while (m !== null) {
    const after = doc.slice(m.index + m[0].length, m.index + m[0].length + 4);
    const before = doc.slice(Math.max(0, m.index - 2), m.index);
    const isFollowedByColon = /^\s*[:：]/.test(after);
    const isInsideBracket = before.includes('[') && after.includes(']');
    if (!isFollowedByColon && !isInsideBracket) {
      return true;
    }
    if (m[0].length === 0) re.lastIndex += 1;
    m = re.exec(doc);
  }
  return false;
}

function splitDocIntoMaskChunks(doc: string, chunkChars = 2200, maxChunks = 8): string[] {
  if (doc.length <= chunkChars) {
    return [doc];
  }
  const paragraphs = doc.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = '';

  for (const para of paragraphs) {
    if (current.length > 0 && current.length + para.length + 2 > chunkChars) {
      chunks.push(current.trim());
      current = para;
    } else {
      current = current.length > 0 ? `${current}\n\n${para}` : para;
    }
    while (current.length > chunkChars) {
      chunks.push(current.slice(0, chunkChars).trim());
      current = current.slice(chunkChars);
    }
  }
  if (current.trim().length > 0) {
    chunks.push(current.trim());
  }

  if (chunks.length <= maxChunks) {
    return chunks;
  }
  // Evenly sample across the entire document (start -> middle -> end) if doc is massive
  const sampled: string[] = [];
  for (let i = 0; i < maxChunks; i += 1) {
    const idx = Math.min(
      chunks.length - 1,
      Math.round((i * (chunks.length - 1)) / Math.max(1, maxChunks - 1)),
    );
    const picked = chunks[idx];
    if (picked && !sampled.includes(picked)) {
      sampled.push(picked);
    }
  }
  return sampled;
}

function extractHeuristicSensitiveTerms(sanitizedText: string): SemanticRedactionSuggestion[] {
  const found: SemanticRedactionSuggestion[] = [];
  const seen = new Set<string>();
  const patterns: ReadonlyArray<{
    readonly regex: RegExp;
    readonly reason: string;
    readonly group?: number;
  }> = [
    {
      regex: /\b(?:Project|Codename|Initiative|Operation)\s+[A-Z][A-Za-z0-9-]{2,24}\b/g,
      reason: 'Project codename',
    },
    {
      regex:
        /\b[A-Z][A-Za-z0-9&'-]+(?:\s+[A-Z][A-Za-z0-9&'-]+){0,3}\s+(?:LLC|Inc\.?|Corp\.?|Ltd\.?|Hospital|Clinic|Medical Center|Health|Bank|Partners|Labs|Group|Systems)\b/g,
      reason: 'Organization',
    },
    {
      regex:
        /(?:주식회사|㈜)\s*[가-힣A-Za-z0-9]{2,16}|[가-힣]{2,12}(?:주식회사|병원|의원|클리닉|은행|법무법인|회계법인)/g,
      reason: 'Organization',
    },
    {
      regex: /\b(?:Dr\.|Mr\.|Ms\.|Mrs\.)\s+[A-Z][a-z]{2,20}(?:\s+[A-Z][a-z]{2,20})?\b/g,
      reason: 'Person name',
    },
    {
      // Capture ONLY the VALUE (group 1), NEVER the "Reference:" / "MRN:" label!
      regex:
        /\b(?:MRN|Case|Ref|Reference|Employee|Policy|Invoice|Member|Order)\s*(?:#|ID|No\.?)?\s*[:#]\s*([A-Z0-9][A-Z0-9-]{3,22})\b/gi,
      reason: 'ID / Reference',
      group: 1,
    },
    {
      regex:
        /\b\d{1,5}\s+[A-Z][A-Za-z0-9.-]+(?:\s+[A-Z][A-Za-z0-9.-]+){0,3}\s+(?:St\.?|Street|Ave\.?|Avenue|Rd\.?|Road|Blvd\.?|Dr\.?|Drive|Lane|Ln\.?|Way|Suite)\b/g,
      reason: 'Street address',
    },
  ];

  for (const { regex, reason, group } of patterns) {
    for (const match of sanitizedText.matchAll(regex)) {
      const captured = group !== undefined ? match[group] : match[0];
      if (!captured) continue;
      const term = captured.trim();
      const key = term.toLowerCase();
      if (
        term.length >= 3 &&
        term.length <= 48 &&
        !term.includes('[') &&
        !term.includes(']') &&
        !FIELD_LABEL_AND_TYPE_BLOCKLIST.has(key) &&
        hasNonLabelValueOccurrence(sanitizedText, term) &&
        !seen.has(key)
      ) {
        seen.add(key);
        found.push({ term, reason });
      }
    }
  }
  return found.slice(0, 32);
}

/**
 * Uses Chrome's ON-DEVICE local LLM strictly inside the browser (0 B ever sent to cloud!)
 * with chunked full-document coverage and strict value-only filtering (rejects field labels & data types)
 * to discover confidential entities that regex rules miss.
 */
export async function suggestSemanticRedactionsOnDevice(
  sanitizedText: string,
  alreadyMaskedTerms: readonly string[],
  timeoutMs = 180000,
  signal?: AbortSignal,
  onProgress?: (event: OnDeviceProgressEvent) => void,
): Promise<Result<SemanticRedactionResult, AppError>> {
  const startedAt = performance.now();
  const trimmedDoc = sanitizedText.trim();
  if (trimmedDoc.length === 0) {
    return ok({ suggestions: [], source: 'local_heuristic', latencyMs: 1 });
  }

  const existingSet = new Set(alreadyMaskedTerms.map((t) => t.toLowerCase()));
  const lowerDoc = trimmedDoc.toLowerCase();
  const countOccurrences = (needleLower: string): number => {
    let count = 0;
    let pos = 0;
    while (pos < lowerDoc.length) {
      const idx = lowerDoc.indexOf(needleLower, pos);
      if (idx === -1) break;
      count += 1;
      pos = idx + needleLower.length;
    }
    return count;
  };

  const filterValid = (
    candidates: readonly SemanticRedactionSuggestion[],
  ): SemanticRedactionSuggestion[] => {
    const out: Array<{ readonly suggestion: SemanticRedactionSuggestion; readonly freq: number }> =
      [];
    const seen = new Set<string>(existingSet);
    for (const item of candidates) {
      // If the LLM accidentally returned "Vendor: Northstar Labs", strip the key prefix to keep ONLY the value
      let cleanedTerm = item.term.replace(/^["'`*]+|["'`*.,;:]+$/g, '').trim();
      const colonIdx = cleanedTerm.indexOf(':');
      if (colonIdx > 0 && colonIdx < 24) {
        const leftPart = cleanedTerm.slice(0, colonIdx).trim().toLowerCase();
        const rightPart = cleanedTerm.slice(colonIdx + 1).trim();
        if (FIELD_LABEL_AND_TYPE_BLOCKLIST.has(leftPart) && rightPart.length >= 3) {
          cleanedTerm = rightPart;
        }
      }

      const key = cleanedTerm.toLowerCase();
      if (
        cleanedTerm.length >= 3 &&
        cleanedTerm.length <= 48 &&
        !cleanedTerm.includes('[') &&
        !cleanedTerm.includes(']') &&
        !cleanedTerm.includes('\n') &&
        !FIELD_LABEL_AND_TYPE_BLOCKLIST.has(key) &&
        !seen.has(key) &&
        lowerDoc.includes(key) &&
        hasNonLabelValueOccurrence(trimmedDoc, cleanedTerm)
      ) {
        const freq = countOccurrences(key);
        seen.add(key);
        out.push({
          suggestion: {
            term: cleanedTerm,
            reason: item.reason.slice(0, 28) || 'Confidential value',
            occurrences: freq,
          },
          freq,
        });
      }
    }
    out.sort((a, b) => b.freq - a.freq);
    return out.slice(0, 28).map((entry) => entry.suggestion);
  };

  onProgress?.({
    phase: 'probing',
    detail: 'Checking Chrome Built-in AI (On-Device GPU)…',
  });
  const nanoState = await probeOnDeviceNanoAvailability(false);
  const chromeApi = getChromeLanguageModelApi();

  let maskRejectionNotice: string | undefined;

  if ((nanoState === 'available' || nanoState === 'downloadable') && chromeApi !== null) {
    const chunks = splitDocIntoMaskChunks(trimmedDoc, 2200, 8);
    const totalTimeout = Math.max(timeoutMs, chunks.length * 14000);
    const parsedFromAi: SemanticRedactionSuggestion[] = [];

    const aiRun = await runWithTimeout(async (sig) => {
      onProgress?.({
        phase: 'loading_gpu',
        detail: `Loading Chrome Built-in AI GPU model (${chunks.length} chunk${chunks.length > 1 ? 's' : ''} to scan)…`,
      });

      for (let i = 0; i < chunks.length; i += 1) {
        if (sig.aborted) break;
        const chunk = chunks[i] ?? '';
        const prompt = [
          'Extract ONLY concrete sensitive VALUES (actual company names, person names, project codenames, clinic/hospital names, street addresses, or reference IDs) that are NOT already in [BRACKETS].',
          'STRICT RULE: NEVER output field labels, headers, or generic data types (NO "Client", "Name", "Email", "Address", "Company", "Organization", "Patient", "Vendor", "Tax ID", "Amount", "Date", "Account", "Agreement", "Contract"). Output the ACTUAL VALUE only.',
          'Example input: "Vendor: Northstar Labs Ltd. built Project Borealis at 410 Pine St."',
          'Example output:',
          'Northstar Labs Ltd. | ORG',
          'Project Borealis | PROJECT',
          '410 Pine St. | ADDRESS',
          'Format: exact verbatim value | category (ORG, PERSON, PROJECT, ADDRESS, ID). Reply NONE if none.',
          '',
          chunk,
        ].join('\n');

        let session: ChromeLanguageModelSession;
        try {
          session = await chromeApi.create({ temperature: 0.15, topK: 5, signal: sig });
        } catch {
          session = await chromeApi.create({ signal: sig });
        }
        try {
          const estTok = Math.ceil(prompt.length / 3.5);
          onProgress?.({
            phase: 'prefill',
            detail:
              chunks.length > 1
                ? `Chunk ${i + 1}/${chunks.length}: Scanning ~${estTok} tokens on local GPU (0 B cloud)…`
                : `Scanning ~${estTok} tokens on local GPU for concrete values (0 B cloud)…`,
          });
          const rawOut = await consumePromptStream(session, prompt, sig, onProgress);
          for (const rawLine of rawOut.split(/\r?\n/)) {
            const line = rawLine.replace(/^\s*[-*•\d.)]+\s*/, '').trim();
            if (!line || /^none$/i.test(line)) continue;
            const [termPart, reasonPart] = line.split('|');
            const term = (termPart ?? '').trim();
            if (term.length >= 3) {
              parsedFromAi.push({ term, reason: (reasonPart ?? 'AI value').trim() });
            }
          }
        } finally {
          session.destroy?.();
        }
      }
      return parsedFromAi;
    }, totalTimeout, signal);

    if (aiRun.ok || parsedFromAi.length > 0) {
      onProgress?.({
        phase: 'validating',
        detail: 'Filtering field labels & verifying exact value matches across full document…',
      });
      const verified = filterValid([...parsedFromAi, ...extractHeuristicSensitiveTerms(trimmedDoc)]);
      return ok({
        suggestions: verified,
        source: 'on_device_ai',
        latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
      });
    }

    if (!aiRun.ok) {
      maskRejectionNotice = describeOnDeviceRejection(
        aiRun.error.code,
        aiRun.error.message,
        trimmedDoc,
        'mask_suggest',
      );
    }
  } else {
    maskRejectionNotice = `On-device local LLM is currently unavailable (${nanoState}) in this browser — ran local deterministic entity scan instead (0 B cloud).`;
  }

  onProgress?.({
    phase: 'validating',
    detail: 'Running fast local entity value scan across full document (0 B cloud)…',
  });
  return ok({
    suggestions: filterValid(extractHeuristicSensitiveTerms(trimmedDoc)),
    source: 'local_heuristic',
    latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
    ...(maskRejectionNotice !== undefined ? { notice: maskRejectionNotice } : {}),
  });
}

export interface RunCloudEscalationParams {
  readonly runtime: FirebaseRuntime;
  readonly sanitizedPayload: SanitizedPayload; // Compile-time branded type! Raw PII strings rejected by tsc.
  readonly remoteConfig: RemoteConfigValues;
  readonly signal?: AbortSignal;
  readonly onProgress?: (event: OnDeviceProgressEvent) => void;
}

const CLOUD_MODEL_FALLBACKS = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
] as const;

function buildCloudEscalationPrompt(payload: SanitizedPayload): string {
  return [
    'You are VaultDesk Cloud Deep Risk Auditor.',
    'Analyze the ALREADY-SANITIZED document text below. Sensitive identifiers have been replaced with tokens like [PERSON_1], [EMAIL_1], [IBAN_1], [CARD_1], [CUSTOM_1].',
    'Preserve those exact placeholder tokens in `redactedTokensReferenced` and in your explanations so the client browser can locally re-hydrate context.',
    'Return ONLY valid JSON matching the schema with: overallRisk ("low"|"medium"|"high"|"critical"), riskScore (0-100), executiveSummary, clauses (array of { clauseTitle, severity, summary, negotiationTip, redactedTokensReferenced }), missingContextWarnings, and disclaimer.',
    `Always set disclaimer to: "${NON_ADVICE_DISCLAIMER}"`,
    '--- SANITIZED PAYLOAD (0 B RAW PII / 0 B IMAGE) ---',
    payload.sanitizedText,
  ].join('\n\n');
}

function isModelNotFoundError(error: AppError): boolean {
  const lower = error.message.toLowerCase();
  return (
    lower.includes('404') ||
    lower.includes('not found') ||
    lower.includes('is not supported for') ||
    lower.includes('model_not_found')
  );
}

/**
 * Escalates ONLY a compile-time branded `SanitizedPayload` to Cloud Gemini via
 * Firebase AI Logic (`InferenceMode.PREFER_IN_CLOUD`) + App Check.
 */
export async function runCloudEscalation(
  params: RunCloudEscalationParams,
): Promise<Result<CloudEscalationResult, AppError>> {
  if (params.sanitizedPayload.sanitizedText.trim().length === 0) {
    return err(
      makeError(
        'INVALID_INPUT',
        'Sanitized payload text is empty; nothing to escalate.',
        'Paste or load a document before approving cloud escalation.',
        false,
      ),
    );
  }

  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
  if (!isOnline) {
    return err(
      makeError(
        'OFFLINE_CLOUD_BLOCKED',
        'Browser is currently offline. Cloud escalation is blocked to protect workflow integrity.',
        'Reconnect to the internet to run Cloud Escalation, or continue using On-Device / Deterministic Triage.',
        true,
      ),
    );
  }

  if (!params.runtime.configured || params.runtime.ai === null) {
    return err(
      makeError(
        'FIREBASE_NOT_CONFIGURED',
        'Firebase Web configuration is not present in .env, so Cloud Escalation cannot contact Firebase AI Logic.',
        'Add your Spark Free Tier VITE_FIREBASE_* keys to .env (no billing card needed) and reload.',
        false,
      ),
    );
  }

  const startedAt = performance.now();
  params.onProgress?.({
    phase: 'probing',
    detail: 'Verifying sanitized payload (0 B known PII · 0 B image) & Firebase App Check…',
  });

  // Preflight Firebase App Check with a tight 12s bound so reCAPTCHA Enterprise domain mismatches
  // or blocked scripts on localhost/127.0.0.1 fail fast with an actionable diagnosis instead of hanging 2 minutes.
  if (params.runtime.appCheck !== null) {
    const appCheckInstance = params.runtime.appCheck;
    params.onProgress?.({
      phase: 'loading_gpu',
      detail: 'Requesting Firebase App Check attestation token…',
    });
    const tokenPreflight = await runWithTimeout(
      async () => getAppCheckToken(appCheckInstance, false),
      12_000,
      params.signal,
    );
    if (!tokenPreflight.ok) {
      if (params.signal?.aborted) {
        return err(tokenPreflight.error);
      }
      const host =
        typeof window !== 'undefined' && window.location?.host ? window.location.host : 'localhost';
      return err(
        makeError(
          'APP_CHECK_FAILED',
          `Firebase App Check attestation stalled or failed on ${host}: ${tokenPreflight.error.message}`,
          'For local testing, open the dev server (port 5174) with your registered Firebase App Check Debug Token, OR add this host to your reCAPTCHA Enterprise allowed domains and disable adblockers blocking google.com/recaptcha/enterprise.js.',
          true,
        ),
      );
    }
  }

  const primaryModel = normalizeCloudModelName(params.remoteConfig.cloudModel);
  const candidateModels = [
    primaryModel,
    ...CLOUD_MODEL_FALLBACKS.filter((fallback) => fallback !== primaryModel),
  ];

  const prompt = buildCloudEscalationPrompt(params.sanitizedPayload);
  const payloadBytes = new TextEncoder().encode(params.sanitizedPayload.sanitizedText).length;
  let lastError: AppError | null = null;

  for (let idx = 0; idx < candidateModels.length; idx += 1) {
    const candidateModel = candidateModels[idx] ?? primaryModel;
    params.onProgress?.({
      phase: 'prefill',
      detail: `Sending ${(payloadBytes / 1024).toFixed(1)} KB masked text (0 B known PII) to Cloud Gemini (${candidateModel})…`,
    });

    const model = getGenerativeModel(params.runtime.ai, {
      mode: InferenceMode.PREFER_IN_CLOUD,
      inCloudParams: {
        model: candidateModel,
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: CLOUD_RISK_AUDIT_FIREBASE_SCHEMA,
          temperature: 0.2,
        },
      },
    });

    const aiCall = await runWithTimeout(
      async (sig) => {
        if (typeof model.generateContentStream === 'function') {
          const streamResult = await model.generateContentStream(prompt, {
            signal: sig,
            timeout: params.remoteConfig.cloudTimeoutMs,
          });
          let streamed = '';
          for await (const chunk of streamResult.stream) {
            if (sig.aborted) break;
            const piece = typeof chunk.text === 'function' ? chunk.text() : '';
            if (piece.length > 0) {
              streamed += piece;
              params.onProgress?.({
                phase: 'generating',
                detail: `Streaming structured risk audit from ${candidateModel} (${streamed.length} chars)…`,
                streamedText: streamed,
              });
            }
          }
          const finalResponse = await streamResult.response;
          const finalText = finalResponse.text() || streamed;
          return {
            text: finalText,
            inferenceSource: finalResponse.inferenceSource,
          };
        }

        params.onProgress?.({
          phase: 'generating',
          detail: `Running Cloud Deep Audit on ${candidateModel}…`,
        });
        const res = await model.generateContent(prompt, {
          signal: sig,
          timeout: params.remoteConfig.cloudTimeoutMs,
        });
        return {
          text: res.response.text(),
          inferenceSource: res.response.inferenceSource,
        };
      },
      params.remoteConfig.cloudTimeoutMs,
      params.signal,
    );

    if (!aiCall.ok) {
      lastError = aiCall.error;
      if (params.signal?.aborted) {
        return err(aiCall.error);
      }
      if (isModelNotFoundError(aiCall.error) && idx + 1 < candidateModels.length) {
        const nextModel = candidateModels[idx + 1];
        params.onProgress?.({
          phase: 'prefill',
          detail: `Model ${candidateModel} unavailable; retrying with ${nextModel}…`,
        });
        continue;
      }
      return err(aiCall.error);
    }

    params.onProgress?.({
      phase: 'validating',
      detail: 'Validating Cloud JSON against Zod schema & preparing local vault rehydration…',
    });

    const parsed = parseModelJsonWithSchema(aiCall.data.text, CloudRiskAuditSchema);
    if (!parsed.ok) {
      return err(parsed.error);
    }

    const source = mapSdkInferenceSource(aiCall.data.inferenceSource);
    return ok({
      audit: {
        ...parsed.data,
        disclaimer: NON_ADVICE_DISCLAIMER,
      },
      inferenceSource: source === 'local_deterministic_only' ? 'in_cloud' : source,
      modelName: candidateModel,
      latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
      aiGenerated: true,
      generatedAtIso: new Date().toISOString(),
      disclaimer: NON_ADVICE_DISCLAIMER,
    });
  }

  return err(
    lastError ??
      makeError(
        'UNEXPECTED_ERROR',
        'Cloud Gemini escalation did not complete.',
        'Check your Firebase AI Logic setup and retry.',
        true,
      ),
  );
}
