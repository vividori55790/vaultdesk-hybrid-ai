import { afterEach, describe, expect, it, vi } from 'vitest';
import { InferenceMode, InferenceSource, getGenerativeModel } from 'firebase/ai';
import { type FirebaseRuntime } from '../firebaseClient';
import {
  runCloudEscalation,
  runLocalTriage,
  suggestSemanticRedactionsOnDevice,
} from '../hybridRouter';
import { buildFirewallSession } from '../piiFirewall';
import { DEFAULT_REMOTE_CONFIG, NON_ADVICE_DISCLAIMER, type ValidatedImageArtifact } from '../schemas';

vi.mock('firebase/ai', async () => {
  const actual = await vi.importActual<typeof import('firebase/ai')>('firebase/ai');
  return {
    ...actual,
    getGenerativeModel: vi.fn(),
  };
});

function createMockRuntime(configured: boolean): FirebaseRuntime {
  return {
    configured,
    app: null,
    ai: configured ? ({} as FirebaseRuntime['ai']) : null,
    appCheck: null,
    remoteConfig: null,
    appCheckStatus: configured ? 'active_debug_dev' : 'not_configured',
    remoteConfigStatus: configured ? 'synced' : 'defaults',
    remoteValues: DEFAULT_REMOTE_CONFIG,
    statusMessage: configured ? 'Configured' : 'Unconfigured',
  };
}

describe('hybridRouter', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(globalThis, 'LanguageModel');
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  });

  it('uses PREFER_ON_DEVICE and reports official ON_DEVICE inferenceSource when Nano is available', async () => {
    Reflect.set(globalThis, 'LanguageModel', {
      availability: vi.fn().mockResolvedValue('available'),
      create: vi.fn(),
    });

    const mockGenerateContent = vi.fn().mockResolvedValue({
      response: {
        inferenceSource: InferenceSource.ON_DEVICE,
        text: () =>
          JSON.stringify({
            documentType: 'Contract',
            summary: 'Local Nano summary for [PERSON_1]',
            urgency: 'high',
            keyObservations: ['Indemnity clause flagged locally'],
            recommendedNextStep: 'Inspect sanitized payload before cloud escalation.',
          }),
      },
    });

    vi.mocked(getGenerativeModel).mockReturnValue({
      generateContent: mockGenerateContent,
    } as unknown as ReturnType<typeof getGenerativeModel>);

    const session = buildFirewallSession('Client: Alex Taylor\nEmail: alex.taylor@example.com');
    const result = await runLocalTriage({
      runtime: createMockRuntime(true),
      session,
      image: null,
      allowCloudFallback: false,
      remoteConfig: DEFAULT_REMOTE_CONFIG,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.inferenceSource).toBe('on_device');
      expect(result.data.aiGenerated).toBe(true);
      expect(result.data.output.summary).not.toContain('Alex Taylor');
    }
    expect(getGenerativeModel).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ mode: InferenceMode.PREFER_ON_DEVICE }),
    );
  });

  it('falls back honestly to local_deterministic_only when offline and Nano is unavailable', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    const session = buildFirewallSession('Client: Alex Taylor\nUnlimited indemnity applies.');

    const result = await runLocalTriage({
      runtime: createMockRuntime(false),
      session,
      image: null,
      allowCloudFallback: false,
      remoteConfig: DEFAULT_REMOTE_CONFIG,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.inferenceSource).toBe('local_deterministic_only');
      expect(result.data.aiGenerated).toBe(false);
    }
  });

  it('blocks cloud escalation when browser is offline with OFFLINE_CLOUD_BLOCKED', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    const session = buildFirewallSession('Client: Alex Taylor\nUnlimited indemnity applies.');

    const result = await runCloudEscalation({
      runtime: createMockRuntime(true),
      sanitizedPayload: session.sanitizedPayload,
      remoteConfig: DEFAULT_REMOTE_CONFIG,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('OFFLINE_CLOUD_BLOCKED');
    }
  });

  it('escalates sanitized payload via PREFER_IN_CLOUD and validates CloudRiskAudit with Zod', async () => {
    const mockGenerateContent = vi.fn().mockResolvedValue({
      response: {
        inferenceSource: InferenceSource.IN_CLOUD,
        text: () =>
          JSON.stringify({
            overallRisk: 'high',
            riskScore: 78,
            executiveSummary: 'High liability exposure for [PERSON_1].',
            clauses: [
              {
                clauseTitle: 'Unlimited Indemnity',
                severity: 'high',
                summary: 'Unbounded indemnity burden on [PERSON_1].',
                negotiationTip: 'Cap liability at fees paid.',
                redactedTokensReferenced: ['[PERSON_1]'],
              },
            ],
            missingContextWarnings: [],
            disclaimer: NON_ADVICE_DISCLAIMER,
          }),
      },
    });

    vi.mocked(getGenerativeModel).mockReturnValue({
      generateContent: mockGenerateContent,
    } as unknown as ReturnType<typeof getGenerativeModel>);

    const session = buildFirewallSession('Client: Alex Taylor\nEmail: alex.taylor@example.com');
    const result = await runCloudEscalation({
      runtime: createMockRuntime(true),
      sanitizedPayload: session.sanitizedPayload,
      remoteConfig: DEFAULT_REMOTE_CONFIG,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.inferenceSource).toBe('in_cloud');
      expect(result.data.audit.overallRisk).toBe('high');
      expect(result.data.audit.riskScore).toBe(78);
    }
    expect(getGenerativeModel).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ mode: InferenceMode.PREFER_IN_CLOUD }),
    );
  });

  it('uses ONLY_ON_DEVICE when an image artifact is attached so images never fall back to cloud', async () => {
    Reflect.set(globalThis, 'LanguageModel', {
      availability: vi.fn().mockResolvedValue('available'),
      create: vi.fn(),
    });

    const mockGenerateContent = vi.fn().mockResolvedValue({
      response: {
        inferenceSource: InferenceSource.ON_DEVICE,
        text: () =>
          JSON.stringify({
            documentType: 'Receipt Image',
            summary: 'Local image scan for [PERSON_1]',
            urgency: 'medium',
            keyObservations: ['Total $142.00 extracted locally'],
            recommendedNextStep: 'Verify receipt locally.',
          }),
      },
    });

    vi.mocked(getGenerativeModel).mockReturnValue({
      generateContent: mockGenerateContent,
    } as unknown as ReturnType<typeof getGenerativeModel>);

    const session = buildFirewallSession('Cardholder: Casey Rivera');
    const image: ValidatedImageArtifact = {
      name: 'receipt.png',
      mimeType: 'image/png',
      sizeBytes: 68,
      base64Data: 'iVBORw0KGgo=',
    };

    const result = await runLocalTriage({
      runtime: createMockRuntime(true),
      session,
      image,
      allowCloudFallback: true,
      remoteConfig: DEFAULT_REMOTE_CONFIG,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.inferenceSource).toBe('on_device');
      expect(result.data.imageAnalyzedOnDevice).toBe(true);
    }
    expect(getGenerativeModel).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ mode: InferenceMode.ONLY_ON_DEVICE }),
    );
  });

  it('streams on-device LanguageModel output, breaks runaway repetition loops, and returns AI-Generated ON_DEVICE', async () => {
    const mockDestroy = vi.fn();
    Reflect.set(globalThis, 'LanguageModel', {
      availability: vi.fn().mockResolvedValue('available'),
      create: vi.fn().mockResolvedValue({
        prompt: vi.fn(),
        promptStreaming: vi.fn().mockImplementation(() => {
          async function* fakeStream(): AsyncGenerator<string> {
            yield 'Type: Consulting Agreement\nUrgency: high\n';
            yield 'Summary: Redacted contract for [PERSON_1] contains unlimited liability.\n';
            yield 'Observations:\n- Unlimited indemnity flagged\n- Net-90 payment terms\n';
            yield 'Next: Negotiate liability cap.\n';
            // Simulate Gemma 4 low-tier runaway repetition loop
            yield 'I greetings! I greetings! I greetings! I greetings!';
          }
          return fakeStream();
        }),
        destroy: mockDestroy,
      }),
    });

    const phases: string[] = [];
    const session = buildFirewallSession('Client: Maya Lin\nEmail: maya@acme.com');
    const result = await runLocalTriage({
      runtime: createMockRuntime(false),
      session,
      image: null,
      allowCloudFallback: false,
      remoteConfig: DEFAULT_REMOTE_CONFIG,
      onProgress: (ev) => phases.push(ev.phase),
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.inferenceSource).toBe('on_device');
      expect(result.data.aiGenerated).toBe(true);
      expect(result.data.output.documentType).toBe('Consulting Agreement');
      expect(result.data.output.urgency).toBe('high');
      expect(result.data.output.summary).not.toContain('I greetings! I greetings!');
    }
    expect(phases).toContain('loading_gpu');
    expect(phases).toContain('prefill');
    expect(phases).toContain('generating');
    expect(mockDestroy).toHaveBeenCalled();
  });

  it('suggests verbatim concrete VALUES via on-device LLM while filtering out field labels, data types & hallucinations', async () => {
    Reflect.set(globalThis, 'LanguageModel', {
      availability: vi.fn().mockResolvedValue('available'),
      create: vi.fn().mockResolvedValue({
        prompt: vi.fn().mockResolvedValue(
          [
            'Client | Field label should be rejected',
            'Organization | Data type should be rejected',
            'Reference | Key before colon should be rejected',
            'Vendor: Apex Meridian LLC | ORG',
            'Project Borealis | PROJECT',
            'Hallucinated Fake Corp | Not in doc',
          ].join('\n'),
        ),
        destroy: vi.fn(),
      }),
    });

    const res = await suggestSemanticRedactionsOnDevice(
      'Client: Apex Meridian LLC\nReference: Summit-2026-Q4\nWork on Project Borealis for Apex Meridian LLC under [PERSON_1].',
      [],
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.source).toBe('on_device_ai');
      const terms = res.data.suggestions.map((s) => s.term);
      expect(terms).toContain('Project Borealis');
      expect(terms).toContain('Apex Meridian LLC');
      expect(terms).toContain('Summit-2026-Q4');
      expect(terms).not.toContain('Client');
      expect(terms).not.toContain('Organization');
      expect(terms).not.toContain('Reference');
      expect(terms).not.toContain('Hallucinated Fake Corp');
    }
  });

  it('reports an explicit user-facing notice when the on-device local LLM rejects an unsupported language', async () => {
    Reflect.set(globalThis, 'LanguageModel', {
      availability: vi.fn().mockResolvedValue('available'),
      create: vi.fn().mockResolvedValue({
        prompt: vi
          .fn()
          .mockRejectedValue(
            new Error('NotSupportedError: The model attempted to output text in an untested language.'),
          ),
        destroy: vi.fn(),
      }),
    });

    const res = await suggestSemanticRedactionsOnDevice(
      '계약 당사자: 삼성메디컬병원 및 프로젝트 보레알리스 관련 기밀 문서입니다.',
      [],
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.source).toBe('local_heuristic');
      expect(res.data.notice).toMatch(/rejected this document's language/i);
    }
  });

  it('rejects empty sanitized payload before invoking Cloud Escalation', async () => {
    const emptySession = buildFirewallSession('   ');
    const result = await runCloudEscalation({
      runtime: createMockRuntime(true),
      sanitizedPayload: emptySession.sanitizedPayload,
      remoteConfig: DEFAULT_REMOTE_CONFIG,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('INVALID_INPUT');
    }
  });
});
