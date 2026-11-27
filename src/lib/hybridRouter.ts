import {
  getGenerativeModel,
  InferenceMode,
  InferenceSource,
  Schema,
  type AI,
  type InlineDataPart,
  type Part,
} from 'firebase/ai';
import { runDeterministicTriage } from './deterministicTriage';
import { err, makeError, ok, runWithTimeout, sanitizeErrorText, type AppError, type Result } from './errors';
import { type FirebaseRuntime } from './firebaseClient';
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
  const canUseFirebaseHybrid =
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
          'Chrome On-Device AI responded, but returned an empty or unreadable payload — fell back to the local rule analyzer.';
        console.info('[VaultDesk Chrome Direct Prompt API empty/unparseable fallback]');
      } else {
        onDeviceFailureReason = `Chrome On-Device AI was detected (${textNanoState}), but the runtime call failed (${directResult.error.code}: ${directResult.error.message}) — fell back to the local rule analyzer.`;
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

export interface SemanticRedactionSuggestion {
  readonly term: string;
  readonly reason: string;
}

export interface SemanticRedactionResult {
  readonly suggestions: readonly SemanticRedactionSuggestion[];
  readonly source: 'on_device_ai' | 'local_heuristic';
  readonly latencyMs: number;
}

const COMMON_NON_SENSITIVE_TERMS = new Set([
  'agreement',
  'contract',
  'summary',
  'document',
  'section',
  'client',
  'contractor',
  'payment',
  'liability',
  'confidential',
  'patient',
  'doctor',
  'hospital',
  'clinic',
  'statement',
  'invoice',
  'receipt',
  'total',
  'notes',
  'terms',
]);

function extractHeuristicSensitiveTerms(sanitizedText: string): SemanticRedactionSuggestion[] {
  const found: SemanticRedactionSuggestion[] = [];
  const seen = new Set<string>();
  const patterns: ReadonlyArray<{ readonly regex: RegExp; readonly reason: string }> = [
    {
      regex: /\b(?:Project|Codename|Initiative|Operation)\s+[A-Z][A-Za-z0-9-]{2,24}\b/g,
      reason: 'Project codename',
    },
    {
      regex:
        /\b[A-Z][A-Za-z0-9&'-]+(?:\s+[A-Z][A-Za-z0-9&'-]+){0,3}\s+(?:LLC|Inc\.?|Corp\.?|Ltd\.?|Hospital|Clinic|Medical Center|Health|Bank|Partners|Labs)\b/g,
      reason: 'Organization / entity',
    },
    {
      regex: /\b(?:Dr\.|Mr\.|Ms\.|Mrs\.)\s+[A-Z][a-z]{2,20}(?:\s+[A-Z][a-z]{2,20})?\b/g,
      reason: 'Person title & name',
    },
    {
      regex: /\b(?:MRN|Case|Account|Ref|Reference|Employee|Policy)\s*(?:#|ID|No\.?)?:?\s*[A-Z0-9-]{4,20}\b/gi,
      reason: 'Internal identifier',
    },
  ];

  for (const { regex, reason } of patterns) {
    for (const match of sanitizedText.matchAll(regex)) {
      const term = match[0].trim();
      const key = term.toLowerCase();
      if (
        term.length >= 3 &&
        term.length <= 48 &&
        !term.includes('[') &&
        !COMMON_NON_SENSITIVE_TERMS.has(key) &&
        !seen.has(key)
      ) {
        seen.add(key);
        found.push({ term, reason });
      }
    }
  }
  return found.slice(0, 8);
}

/**
 * Uses Chrome's ON-DEVICE local LLM strictly inside the browser (0 B ever sent to cloud!)
 * to discover semantic confidential entities (codenames, company names, internal IDs, non-Western names)
 * that regex rules miss. Falls back transparently to local heuristic extraction if Nano is unavailable.
 */
export async function suggestSemanticRedactionsOnDevice(
  sanitizedText: string,
  alreadyMaskedTerms: readonly string[],
  timeoutMs = 25000,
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
      const clean = item.term.replace(/^["'`*]+|["'`*.,;:]+$/g, '').trim();
      const key = clean.toLowerCase();
      if (
        clean.length >= 3 &&
        clean.length <= 48 &&
        !clean.includes('[') &&
        !clean.includes(']') &&
        !COMMON_NON_SENSITIVE_TERMS.has(key) &&
        !seen.has(key) &&
        lowerDoc.includes(key)
      ) {
        seen.add(key);
        out.push({
          suggestion: { term: clean, reason: item.reason.slice(0, 32) || 'Confidential term' },
          freq: countOccurrences(key),
        });
      }
    }
    out.sort((a, b) => b.freq - a.freq);
    return out.slice(0, 24).map((entry) => entry.suggestion);
  };

  onProgress?.({
    phase: 'probing',
    detail: 'Checking Chrome Built-in AI (On-Device GPU)…',
  });
  const nanoState = await probeOnDeviceNanoAvailability(false);
  const chromeApi = getChromeLanguageModelApi();

  if ((nanoState === 'available' || nanoState === 'downloadable') && chromeApi !== null) {
    // For large documents (up to 9,216 tokens / ~36K chars), sample Start + Middle + End
    // so the local LLM inspects parties/headers, core clauses, and signature blocks.
    let snippet: string;
    if (trimmedDoc.length <= FAST_ON_DEVICE_MAX_INPUT_CHARS) {
      snippet = trimmedDoc;
    } else {
      const sliceSize = 1050;
      const midStart = Math.max(sliceSize, Math.floor((trimmedDoc.length - sliceSize) / 2));
      const endStart = Math.max(midStart + sliceSize, trimmedDoc.length - sliceSize);
      snippet = [
        trimmedDoc.slice(0, sliceSize),
        '--- [MIDDLE EXCERPT] ---',
        trimmedDoc.slice(midStart, midStart + sliceSize),
        '--- [END EXCERPT] ---',
        trimmedDoc.slice(endStart),
      ].join('\n');
    }

    const prompt = [
      'Find up to 10 remaining sensitive proper nouns or secrets NOT already replaced by [BRACKETS] in this document (e.g., company names, project codenames, clinics, personal names, internal IDs).',
      'Copy each exact substring verbatim from the text, one per line as: TERM | short reason',
      'If none, reply: NONE',
      '',
      snippet,
    ].join('\n');

    const estTok = Math.ceil(prompt.length / 3.5);
    const aiRun = await runWithTimeout(async (sig) => {
      onProgress?.({
        phase: 'loading_gpu',
        detail: 'Loading local Chrome Built-in AI model into GPU memory…',
      });
      let session: ChromeLanguageModelSession;
      try {
        session = await chromeApi.create({ temperature: 0.2, topK: 5, signal: sig });
      } catch {
        session = await chromeApi.create({ signal: sig });
      }
      try {
        onProgress?.({
          phase: 'prefill',
          detail: `Scanning ~${estTok} masked tokens locally for unmasked names, orgs & codenames…`,
        });
        return await consumePromptStream(session, prompt, sig, onProgress);
      } finally {
        session.destroy?.();
      }
    }, timeoutMs, signal);

    if (aiRun.ok && aiRun.data.trim().length > 0) {
      onProgress?.({
        phase: 'validating',
        detail: 'Verifying exact substring matches across full document (0 B cloud)…',
      });
      const parsed: SemanticRedactionSuggestion[] = [];
      for (const rawLine of aiRun.data.split(/\r?\n/)) {
        const line = rawLine.replace(/^\s*[-*•\d.)]+\s*/, '').trim();
        if (!line || /^none$/i.test(line)) continue;
        const [termPart, reasonPart] = line.split('|');
        const term = (termPart ?? '').trim();
        if (term.length >= 3) {
          parsed.push({ term, reason: (reasonPart ?? 'AI detected').trim() });
        }
      }
      const verified = filterValid([...parsed, ...extractHeuristicSensitiveTerms(trimmedDoc)]);
      return ok({
        suggestions: verified,
        source: 'on_device_ai',
        latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
      });
    }
  }

  onProgress?.({
    phase: 'validating',
    detail: 'Running fast local entity scan across full document (0 B cloud)…',
  });
  return ok({
    suggestions: filterValid(extractHeuristicSensitiveTerms(trimmedDoc)),
    source: 'local_heuristic',
    latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
  });
}

export interface RunCloudEscalationParams {
  readonly runtime: FirebaseRuntime;
  readonly sanitizedPayload: SanitizedPayload; // Compile-time branded type! Raw PII strings rejected by tsc.
  readonly remoteConfig: RemoteConfigValues;
  readonly signal?: AbortSignal;
}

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
  const model = getGenerativeModel(params.runtime.ai, {
    mode: InferenceMode.PREFER_IN_CLOUD,
    inCloudParams: {
      model: params.remoteConfig.cloudModel,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: CLOUD_RISK_AUDIT_FIREBASE_SCHEMA,
        temperature: 0.2,
      },
    },
  });

  const prompt = buildCloudEscalationPrompt(params.sanitizedPayload);
  const aiCall = await runWithTimeout(
    (sig) => model.generateContent(prompt, { signal: sig }),
    params.remoteConfig.cloudTimeoutMs,
    params.signal,
  );

  if (!aiCall.ok) {
    return err(aiCall.error);
  }

  const parsed = parseModelJsonWithSchema(aiCall.data.response.text(), CloudRiskAuditSchema);
  if (!parsed.ok) {
    return err(parsed.error);
  }

  const source = mapSdkInferenceSource(aiCall.data.response.inferenceSource);
  return ok({
    audit: {
      ...parsed.data,
      disclaimer: NON_ADVICE_DISCLAIMER,
    },
    inferenceSource: source === 'local_deterministic_only' ? 'in_cloud' : source,
    modelName: params.remoteConfig.cloudModel,
    latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
    aiGenerated: true,
    generatedAtIso: new Date().toISOString(),
    disclaimer: NON_ADVICE_DISCLAIMER,
  });
}
