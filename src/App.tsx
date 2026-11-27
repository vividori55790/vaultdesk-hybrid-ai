import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileImage,
  FileLock2,
  FileText,
  Info,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AuditPane, type ExecutionTraceStep } from './components/AuditPane';
import { ComplianceModal } from './components/ComplianceModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FirewallPane } from './components/FirewallPane';
import { HeroPrivacyShowcase } from './components/HeroPrivacyShowcase';
import { InputPane } from './components/InputPane';
import { PrivacyBoundaryIndicator } from './components/PrivacyBoundaryIndicator';
import { TelemetryHud } from './components/TelemetryHud';
import { makeError, type AppError } from './lib/errors';
import { buildProvenanceReport, formatReportAsMarkdown } from './lib/exportReport';
import { initializeFirebaseRuntime, type FirebaseRuntime } from './lib/firebaseClient';
import {
  initializeOnDeviceModel,
  probeOnDeviceNanoAvailability,
  runCloudEscalation,
  runLocalTriage,
  suggestSemanticRedactionsOnDevice,
  type CloudEscalationResult,
  type LocalTriageResult,
  type NanoAvailabilityState,
  type SemanticRedactionSuggestion,
  type VaultInferenceSource,
} from './lib/hybridRouter';
import { buildFirewallSession } from './lib/piiFirewall';
import {
  SYNTHETIC_SAMPLES,
  createSyntheticReceiptPngFile,
  type SyntheticSampleDoc,
} from './lib/samples';
import {
  DEFAULT_REMOTE_CONFIG,
  HONEST_BOUNDARY_NOTICE,
  NON_ADVICE_DISCLAIMER,
  estimateOnDeviceTokens,
  validateImageArtifact,
  validateTextDocument,
  type ValidatedImageArtifact,
} from './lib/schemas';
import {
  isStudioSoundMuted,
  playBoundaryLock,
  playPaperSwipe,
  playRedactionClick,
  playVelvetChime,
  setStudioSoundMuted,
} from './lib/studioSound';

const INITIAL_RUNTIME: FirebaseRuntime = {
  configured: false,
  app: null,
  ai: null,
  appCheck: null,
  remoteConfig: null,
  appCheckStatus: 'not_configured',
  remoteConfigStatus: 'defaults',
  remoteValues: DEFAULT_REMOTE_CONFIG,
  statusMessage: 'Initializing Firebase AI Logic runtime...',
};

type FocusStep = 'document' | 'firewall' | 'audit';

function downloadTextBlob(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

async function readBlobAsBytes(file: Blob): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === 'function') {
    return new Uint8Array(await file.arrayBuffer());
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(new Uint8Array(reader.result));
      } else {
        reject(new Error('Failed to read file bytes as ArrayBuffer.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader error.'));
    reader.readAsArrayBuffer(file);
  });
}

async function readBlobAsText(file: Blob): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file as UTF-8 text.'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader error.'));
    reader.readAsText(file);
  });
}

function VaultDeskWorkbench(): React.JSX.Element {
  const [rawText, setRawText] = useState('');
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [activeSampleId, setActiveSampleId] = useState<SyntheticSampleDoc['id'] | null>(null);
  const [suggestedManualTerm, setSuggestedManualTerm] = useState<string | null>(null);
  const [manualTerms, setManualTerms] = useState<string[]>([]);
  const [aiMaskSuggestions, setAiMaskSuggestions] = useState<
    readonly SemanticRedactionSuggestion[]
  >([]);
  const [aiMaskSource, setAiMaskSource] = useState<'on_device_ai' | 'local_heuristic' | null>(null);
  const [isSuggestingMasks, setIsSuggestingMasks] = useState(false);
  const [disabledTokens, setDisabledTokens] = useState<Set<string>>(() => new Set());
  const [imageArtifact, setImageArtifact] = useState<ValidatedImageArtifact | null>(null);
  const [allowCloudFallback, setAllowCloudFallback] = useState(false);

  const [runtime, setRuntime] = useState<FirebaseRuntime>(INITIAL_RUNTIME);
  const [nanoState, setNanoState] = useState<NanoAvailabilityState>('unavailable');
  const [nanoDownloadPct, setNanoDownloadPct] = useState<number | null>(null);
  const [isInitializingNano, setIsInitializingNano] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  const [isRunningLocalTriage, setIsRunningLocalTriage] = useState(false);
  const [isRunningCloudEscalation, setIsRunningCloudEscalation] = useState(false);
  const [livePhaseDetail, setLivePhaseDetail] = useState('');
  const [liveStreamText, setLiveStreamText] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [localTriage, setLocalTriage] = useState<LocalTriageResult | null>(null);
  const [cloudAudit, setCloudAudit] = useState<CloudEscalationResult | null>(null);
  const [traceSteps, setTraceSteps] = useState<readonly ExecutionTraceStep[]>([]);
  const [activeError, setActiveError] = useState<AppError | null>(null);
  const [rehydrateEnabled, setRehydrateEnabled] = useState(true);
  const [isComplianceOpen, setIsComplianceOpen] = useState(false);
  const [activeStep, setActiveStep] = useState<FocusStep>('document');
  const [isMuted, setIsMuted] = useState<boolean>(() => isStudioSoundMuted());
  const [statusAnnouncement, setStatusAnnouncement] = useState('');
  const [sessionVersion, setSessionVersion] = useState(0);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isRunningLocalTriage && !isRunningCloudEscalation) {
      setElapsedSeconds(0);
      return;
    }
    const started = performance.now();
    const id = window.setInterval(() => {
      setElapsedSeconds((performance.now() - started) / 1000);
    }, 100);
    return () => window.clearInterval(id);
  }, [isRunningLocalTriage, isRunningCloudEscalation]);

  useEffect(() => {
    const handleOnline = (): void => setIsOnline(true);
    const handleOffline = (): void => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [fbResult, nano] = await Promise.all([
        initializeFirebaseRuntime(),
        probeOnDeviceNanoAvailability(false),
      ]);
      if (!active) return;
      if (fbResult.ok) {
        setRuntime(fbResult.data);
      } else {
        setActiveError(fbResult.error);
      }
      setNanoState(nano);
    })();
    return () => {
      active = false;
      abortRef.current?.abort();
    };
  }, []);

  const firewallSession = useMemo(
    () => buildFirewallSession(rawText, manualTerms, disabledTokens),
    [rawText, manualTerms, disabledTokens],
  );

  const tokenBudget = useMemo(
    () =>
      estimateOnDeviceTokens(
        firewallSession.sanitizedPayload.sanitizedText,
        imageArtifact !== null,
        runtime.remoteValues.onDeviceTokenLimit,
      ),
    [
      firewallSession.sanitizedPayload.sanitizedText,
      imageArtifact,
      runtime.remoteValues.onDeviceTokenLimit,
    ],
  );

  const latestSource: VaultInferenceSource | null =
    cloudAudit?.inferenceSource ?? localTriage?.inferenceSource ?? null;
  const latestLatency: number | null = cloudAudit?.latencyMs ?? localTriage?.latencyMs ?? null;

  const hasDocument = rawText.trim().length > 0 || imageArtifact !== null;
  const showQuickStart = !workspaceOpen && !hasDocument;
  const hasAuditOutput = localTriage !== null || cloudAudit !== null;

  const handleToggleMute = useCallback((): void => {
    const nextMuted = !isMuted;
    setStudioSoundMuted(nextMuted);
    setIsMuted(nextMuted);
    if (!nextMuted) {
      playRedactionClick(true);
    }
    setStatusAnnouncement(nextMuted ? 'Studio audio muted.' : 'Studio audio enabled.');
  }, [isMuted]);

  const handleSelectStep = useCallback((step: FocusStep): void => {
    setActiveStep((prev) => {
      if (prev !== step) {
        playPaperSwipe();
      }
      return step;
    });
  }, []);

  const handleWipeSession = useCallback((): void => {
    abortRef.current?.abort();
    abortRef.current = null;
    playBoundaryLock();
    setRawText('');
    setWorkspaceOpen(false);
    setActiveSampleId(null);
    setSuggestedManualTerm(null);
    setManualTerms([]);
    setAiMaskSuggestions([]);
    setAiMaskSource(null);
    setDisabledTokens(new Set());
    setImageArtifact(null);
    setLocalTriage(null);
    setCloudAudit(null);
    setTraceSteps([]);
    setActiveError(null);
    setIsRunningLocalTriage(false);
    setIsRunningCloudEscalation(false);
    setActiveStep('document');
    setSessionVersion((prev) => prev + 1);
    setStatusAnnouncement('Session memory wiped. Zero documents or identifiers remain in memory.');
  }, []);

  const handleLoadSample = useCallback((sample: SyntheticSampleDoc): void => {
    playPaperSwipe();
    setRawText(sample.content);
    setWorkspaceOpen(true);
    setActiveStep('document');
    setActiveSampleId(sample.id);
    setSuggestedManualTerm(sample.suggestedManualTerm);
    setManualTerms([]);
    setAiMaskSuggestions([]);
    setAiMaskSource(null);
    setDisabledTokens(new Set());
    setLocalTriage(null);
    setCloudAudit(null);
    setTraceSteps([
      {
        label: '1. Document Loaded Locally',
        detail: `Loaded synthetic "${sample.label}" strictly in browser memory.`,
        status: 'done',
      },
      {
        label: '2. Next Action',
        detail: 'Click "Run Local Redact & Triage" (Step 1) or review redacted tokens (Step 2).',
        status: 'active',
      },
    ]);
    setActiveError(null);
    setStatusAnnouncement(`Loaded synthetic sample: ${sample.label}.`);
  }, []);

  const processUploadedFile = useCallback(async (file: File): Promise<void> => {
    setActiveError(null);
    const lowerName = file.name.toLowerCase();
    if (
      file.type === 'image/png' ||
      file.type === 'image/jpeg' ||
      lowerName.endsWith('.png') ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg')
    ) {
      try {
        const bytes = await readBlobAsBytes(file);
        const validated = validateImageArtifact({
          name: file.name,
          type: file.type || (lowerName.endsWith('.png') ? 'image/png' : 'image/jpeg'),
          size: file.size,
          bytes,
        });
        if (!validated.ok) {
          setActiveError(validated.error);
          setWorkspaceOpen(true);
          return;
        }
        playPaperSwipe();
        setImageArtifact(validated.data);
        setWorkspaceOpen(true);
        setActiveStep('document');
        setStatusAnnouncement(`Validated image ${file.name} locally (0 B sent to cloud).`);
      } catch (readErr: unknown) {
        setActiveError(
          makeError(
            'INVALID_INPUT',
            readErr instanceof Error ? readErr.message : 'Unable to read uploaded image.',
            'Select a valid PNG or JPEG file under 4 MB.',
            false,
          ),
        );
        setWorkspaceOpen(true);
      }
      return;
    }

    if (
      file.type === 'text/plain' ||
      file.type === 'text/markdown' ||
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.md')
    ) {
      try {
        const text = await readBlobAsText(file);
        const checked = validateTextDocument(text);
        if (!checked.ok) {
          setActiveError(checked.error);
          setWorkspaceOpen(true);
          return;
        }
        playPaperSwipe();
        setRawText(checked.data);
        setWorkspaceOpen(true);
        setActiveStep('document');
        setActiveSampleId(null);
        setSuggestedManualTerm(null);
        setLocalTriage(null);
        setCloudAudit(null);
        setStatusAnnouncement(`Loaded text document ${file.name} locally.`);
      } catch (readErr: unknown) {
        setActiveError(
          makeError(
            'INVALID_INPUT',
            readErr instanceof Error ? readErr.message : 'Unable to read text file.',
            'Upload a UTF-8 .txt or .md file under 200 KB.',
            false,
          ),
        );
        setWorkspaceOpen(true);
      }
      return;
    }

    setActiveError(
      makeError(
        'UNSUPPORTED_MIME',
        `Unsupported file "${file.name}" (${file.type || 'unknown'}).`,
        'VaultDesk accepts .txt, .md, .png, and .jpeg files.',
        false,
      ),
    );
    setWorkspaceOpen(true);
  }, []);

  const handleLoadSampleReceiptPng = useCallback((): void => {
    void (async () => {
      const file = await createSyntheticReceiptPngFile();
      await processUploadedFile(file);
      if (rawText.trim().length === 0) {
        setRawText(
          'Attached synthetic receipt image for local multimodal triage.\nCardholder: Casey Rivera\nEmail: casey.rivera@example.net\nReference: Summit-2026-Q4',
        );
        setSuggestedManualTerm('Summit-2026-Q4');
      }
      setWorkspaceOpen(true);
      setActiveStep('document');
    })();
  }, [processUploadedFile, rawText]);

  const handleInitializeNano = useCallback((): void => {
    setIsInitializingNano(true);
    setNanoDownloadPct(0);
    setActiveError(null);
    void (async () => {
      const result = await initializeOnDeviceModel(runtime, (pct) => {
        setNanoState('downloading');
        setNanoDownloadPct(pct);
      });
      setIsInitializingNano(false);
      if (result.ok) {
        setNanoState(result.data);
        setNanoDownloadPct(null);
        playVelvetChime();
        setStatusAnnouncement(`On-device Gemini Nano status: ${result.data}.`);
      } else {
        setNanoDownloadPct(null);
        setActiveError(result.error);
      }
    })();
  }, [runtime]);

  const handleRunLocalTriage = useCallback((): void => {
    if (imageArtifact === null) {
      const textCheck = validateTextDocument(rawText);
      if (!textCheck.ok) {
        setActiveError(textCheck.error);
        setActiveStep('audit');
        return;
      }
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setActiveError(null);
    setLiveStreamText('');
    setLivePhaseDetail('Probing Chrome Built-in AI (Gemma 4 / Nano)…');
    setIsRunningLocalTriage(true);
    setActiveStep('audit');
    const maskedCount = firewallSession.sanitizedPayload.redactionCount;
    setTraceSteps([
      {
        label: '1. Local PII Firewall',
        detail: `Masked ${maskedCount} sensitive item(s) · 0 B raw PII / 0 B image sent.`,
        status: 'done',
      },
      {
        label: '2. On-Device GPU Model',
        detail: `Checking Chrome Built-in AI (${nanoState})…`,
        status: 'active',
      },
    ]);

    void (async () => {
      const result = await runLocalTriage({
        runtime,
        session: firewallSession,
        image: imageArtifact,
        allowCloudFallback,
        remoteConfig: runtime.remoteValues,
        signal: controller.signal,
        onProgress: (ev) => {
          if (controller.signal.aborted) return;
          setLivePhaseDetail(ev.detail);
          if (ev.streamedText !== undefined) {
            setLiveStreamText(ev.streamedText);
          }
          const stageLabel =
            ev.phase === 'loading_gpu'
              ? '2. Loading GPU Model'
              : ev.phase === 'prefill'
                ? '3. Prompt Prefill (KV Cache)'
                : ev.phase === 'generating'
                  ? '4. Live GPU Token Generation'
                  : ev.phase === 'validating'
                    ? '5. Validating Output & 0 B PII'
                    : '2. Probing Chrome Built-in AI';
          setTraceSteps([
            {
              label: '1. Local PII Firewall',
              detail: `Masked ${maskedCount} sensitive item(s) · 0 B raw PII / 0 B image sent.`,
              status: 'done',
            },
            {
              label: stageLabel,
              detail: ev.detail,
              status: 'active',
            },
          ]);
        },
      });

      if (controller.signal.aborted) {
        setIsRunningLocalTriage(false);
        return;
      }

      setIsRunningLocalTriage(false);
      if (result.ok) {
        playVelvetChime();
        setLocalTriage(result.data);
        setActiveStep('audit');
        const engineStep: ExecutionTraceStep =
          result.data.inferenceSource === 'on_device'
            ? {
                label: '2. Chrome Built-in AI (ON_DEVICE)',
                detail: `Executed locally via ${result.data.modelName} in ${result.data.latencyMs} ms.`,
                status: 'done',
              }
            : result.data.inferenceSource === 'in_cloud'
              ? {
                  label: '2. Cloud Fallback (IN_CLOUD)',
                  detail: `Sanitized text analyzed by ${result.data.modelName} in ${result.data.latencyMs} ms.`,
                  status: 'done',
                }
              : {
                  label: '2. Local Deterministic Fallback',
                  detail:
                    result.data.fallbackReason ??
                    `Chrome Gemini Nano unavailable (${nanoState}) → ran transparent local rule analyzer in ${result.data.latencyMs} ms (0 B sent to cloud).`,
                  status: 'fallback',
                };

        setTraceSteps([
          {
            label: '1. Local PII Firewall',
            detail: `Masked ${firewallSession.sanitizedPayload.redactionCount} sensitive item(s) · 0 B raw PII / 0 B image leaked.`,
            status: 'done',
          },
          engineStep,
          {
            label: '3. Zod Schema & Output Guard',
            detail: 'Verified structured triage output & attached AI provenance metadata.',
            status: 'done',
          },
        ]);
        setStatusAnnouncement(
          `Local triage completed via ${result.data.inferenceSource} in ${result.data.latencyMs} ms.`,
        );
      } else {
        setActiveError(result.error);
        setActiveStep('audit');
      }
    })();
  }, [allowCloudFallback, firewallSession, imageArtifact, nanoState, rawText, runtime]);

  const handleRunCloudEscalation = useCallback((): void => {
    const textCheck = validateTextDocument(firewallSession.sanitizedPayload.sanitizedText);
    if (!textCheck.ok) {
      setActiveError(textCheck.error);
      setActiveStep('audit');
      return;
    }
    if (firewallSession.leakedActiveCount > 0) {
      setActiveError(
        makeError(
          'INVALID_INPUT',
          'Active PII detected in sanitized payload; escalation blocked.',
          'Review the Payload Inspector and ensure all sensitive tokens are enabled.',
          false,
        ),
      );
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setActiveError(null);
    setIsRunningCloudEscalation(true);
    setTraceSteps([
      {
        label: '1. Human Gate & Branded SanitizedPayload',
        detail: `Verified 0 B raw PII / 0 B image before cloud call (${firewallSession.sanitizedPayload.redactionCount} masked).`,
        status: 'done',
      },
      {
        label: '2. Firebase AI Logic + App Check',
        detail: `Calling ${runtime.remoteValues.cloudModel} (PREFER_IN_CLOUD)…`,
        status: 'active',
      },
    ]);

    void (async () => {
      const result = await runCloudEscalation({
        runtime,
        sanitizedPayload: firewallSession.sanitizedPayload,
        remoteConfig: runtime.remoteValues,
        signal: controller.signal,
      });

      if (controller.signal.aborted) {
        setIsRunningCloudEscalation(false);
        return;
      }

      setIsRunningCloudEscalation(false);
      if (result.ok) {
        playVelvetChime();
        setCloudAudit(result.data);
        setActiveStep('audit');
        setTraceSteps([
          {
            label: '1. Human Gate & Branded SanitizedPayload',
            detail: '0 B raw PII / 0 B image verified prior to transmission.',
            status: 'done',
          },
          {
            label: `2. Cloud Gemini (${result.data.inferenceSource.toUpperCase()})`,
            detail: `${result.data.modelName} returned structured risk audit in ${result.data.latencyMs} ms.`,
            status: 'done',
          },
          {
            label: '3. Local Browser Rehydration Ready',
            detail: 'Zod validated JSON response; original identifiers restored locally only.',
            status: 'done',
          },
        ]);
        setStatusAnnouncement(
          `Cloud escalation completed via ${result.data.inferenceSource} in ${result.data.latencyMs} ms.`,
        );
      } else {
        setTraceSteps([
          {
            label: '1. Human Gate & Branded SanitizedPayload',
            detail: '0 B raw PII / 0 B image verified prior to transmission.',
            status: 'done',
          },
          {
            label: '2. Cloud Escalation Blocked',
            detail: `[${result.error.code}] ${result.error.message}`,
            status: 'fallback',
          },
        ]);
        setActiveError(result.error);
        setActiveStep('audit');
      }
    })();
  }, [firewallSession, runtime]);

  const handleAddManualTerm = useCallback((term: string): void => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setManualTerms((prev) =>
      prev.some((existing) => existing.toLowerCase() === clean.toLowerCase())
        ? prev
        : [...prev, clean],
    );
    setAiMaskSuggestions((prev) =>
      prev.filter((item) => item.term.toLowerCase() !== clean.toLowerCase()),
    );
  }, []);

  const handleSuggestAiMasks = useCallback((): void => {
    if (isSuggestingMasks || firewallSession.sanitizedPayload.sanitizedText.trim().length === 0) {
      return;
    }
    setIsSuggestingMasks(true);
    setActiveError(null);
    void (async () => {
      const res = await suggestSemanticRedactionsOnDevice(
        firewallSession.sanitizedPayload.sanitizedText,
        manualTerms,
      );
      setIsSuggestingMasks(false);
      if (res.ok) {
        setAiMaskSuggestions(res.data.suggestions);
        setAiMaskSource(res.data.source);
        setStatusAnnouncement(
          res.data.suggestions.length > 0
            ? `Found ${res.data.suggestions.length} additional confidential term suggestion(s) locally.`
            : 'No additional unmasked confidential terms detected.',
        );
      } else {
        setActiveError(res.error);
      }
    })();
  }, [firewallSession.sanitizedPayload.sanitizedText, isSuggestingMasks, manualTerms]);

  const handleRemoveManualTerm = useCallback((term: string): void => {
    setManualTerms((prev) => prev.filter((item) => item !== term));
  }, []);

  const handleToggleToken = useCallback((token: string): void => {
    setDisabledTokens((prev) => {
      const next = new Set(prev);
      if (next.has(token)) {
        next.delete(token);
      } else {
        next.add(token);
      }
      return next;
    });
  }, []);

  const handleExportJson = useCallback((): void => {
    const report = buildProvenanceReport(firewallSession, localTriage, cloudAudit);
    downloadTextBlob(
      `vaultdesk-audit-${Date.now()}.json`,
      JSON.stringify(report, null, 2),
      'application/json',
    );
  }, [cloudAudit, firewallSession, localTriage]);

  const handleExportMarkdown = useCallback((): void => {
    const report = buildProvenanceReport(firewallSession, localTriage, cloudAudit);
    downloadTextBlob(
      `vaultdesk-audit-${Date.now()}.md`,
      formatReportAsMarkdown(report),
      'text/markdown',
    );
  }, [cloudAudit, firewallSession, localTriage]);

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#14161B]">
      <div className="sr-only" aria-live="polite">
        {statusAnnouncement}
      </div>

      <div className="mx-auto flex max-w-[1360px] flex-col gap-3 px-4 py-3.5 sm:px-6">
        {/* Swiss Legal Dossier Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2DDD3] bg-[#FFFFFF] px-5 py-2.5 shadow-[0_1px_3px_rgba(20,22,27,0.05)]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#059669]/35 bg-[#ECFDF5] text-[#059669]">
              <FileLock2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-[#14161B] sm:text-lg">
                  VaultDesk
                </h1>
                <span className="rounded-full border border-[#059669]/30 bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#065F46]">
                  Privacy-First AI Document Studio
                </span>
              </div>
              <p className="text-xs text-[#4B505C]">
                Uses Chrome Gemini Nano (On-Device) + Optional Firebase AI Logic (Cloud) ·
                Informational Risk Triage Only
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={isMuted}
              onClick={handleToggleMute}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D4CFC4] bg-[#F7F5F0] px-3 text-xs font-medium text-[#14161B] transition-colors duration-200 ease-editorial hover:bg-[#ECE8DF]"
            >
              {isMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-[#5A5F6D]" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
              )}
              <span>{isMuted ? 'Muted' : 'Sound On'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsComplianceOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D4CFC4] bg-[#F7F5F0] px-3 text-xs font-medium text-[#14161B] transition-colors duration-200 ease-editorial hover:bg-[#ECE8DF]"
            >
              <Info className="h-3.5 w-3.5 text-[#0369A1]" aria-hidden="true" />
              <span>Privacy &amp; AI Notice</span>
            </button>

            <button
              type="button"
              onClick={handleWipeSession}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3 text-xs font-semibold text-[#9F1239] transition-colors duration-200 ease-editorial hover:bg-[#FFE4E6]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Wipe Session</span>
            </button>
          </div>
        </header>

        {/* Minimal Visual-First Homepage */}
        {showQuickStart ? (
          <section
            aria-label="Quick start"
            className="dossier-enter rounded-2xl border border-[#E2DDD3] bg-[#FFFFFF] p-5 shadow-[0_2px_6px_rgba(20,22,27,0.04)] sm:p-7"
          >
            <div className="mx-auto max-w-4xl">
              <div className="text-center">
                <h2 className="text-2xl font-bold tracking-tight text-[#14161B] sm:text-3xl">
                  Analyze sensitive documents with AI — without leaking private data.
                </h2>

                {/* 3-Step Visual Micro-Guide (10 words, instant clarity) */}
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs font-medium text-[#3F4450]">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E2DDD3] bg-[#F7F5F0] px-3 py-1">
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#14161B] text-[10px] font-bold text-[#FFFFFF]">
                      1
                    </span>
                    Paste or Drop Doc
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#9CA3AF]" aria-hidden="true" />
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#059669]/30 bg-[#ECFDF5] px-3 py-1 text-[#065F46]">
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#059669] text-[10px] font-bold text-[#FFFFFF]">
                      2
                    </span>
                    Auto-Mask PII Locally
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#9CA3AF]" aria-hidden="true" />
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0284C7]/30 bg-[#F0F9FF] px-3 py-1 text-[#075985]">
                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#0284C7] text-[10px] font-bold text-[#FFFFFF]">
                      3
                    </span>
                    Get Safe AI Audit
                  </span>
                </div>
              </div>

              <HeroPrivacyShowcase />

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    playPaperSwipe();
                    setWorkspaceOpen(true);
                    setActiveStep('document');
                  }}
                  className="inline-flex h-11 items-center gap-2.5 rounded-xl bg-[#14161B] px-6 text-sm font-semibold text-[#FFFFFF] shadow-[0_8px_20px_rgba(20,22,27,0.16)] transition-all duration-200 ease-editorial hover:bg-[#232730] active:scale-[0.99]"
                >
                  <span>Start Analyzing a Document</span>
                  <ArrowRight className="h-4 w-4 text-[#34D399]" aria-hidden="true" />
                </button>

                {SYNTHETIC_SAMPLES[0] !== undefined && (
                  <button
                    type="button"
                    onClick={() => {
                      const firstSample = SYNTHETIC_SAMPLES[0];
                      if (firstSample !== undefined) {
                        handleLoadSample(firstSample);
                      }
                    }}
                    className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#D4CFC4] bg-[#F7F5F0] px-5 text-sm font-semibold text-[#14161B] transition-colors duration-200 ease-editorial hover:border-[#059669]/60 hover:bg-[#ECFDF5] hover:text-[#065F46]"
                  >
                    <Sparkles className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                    <span>Try Sample Contract (1-Click)</span>
                  </button>
                )}
              </div>
            </div>
          </section>
        ) : (
          <>
            {/* Unmistakable Live Processing Banner whenever AI is running */}
            {(isRunningLocalTriage || isRunningCloudEscalation) && (
              <div
                role="status"
                aria-live="polite"
                className="dossier-enter flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#059669]/40 bg-[#ECFDF5] px-4 py-3 text-xs text-[#065F46] shadow-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="led-beacon h-2.5 w-2.5 rounded-full bg-[#059669]" />
                  <span>
                    <strong>
                      {isRunningCloudEscalation ? 'Cloud Deep Audit' : 'On-Device AI Scan'}
                      {elapsedSeconds > 0 ? ` (${elapsedSeconds.toFixed(1)}s)` : ''}:
                    </strong>{' '}
                    {livePhaseDetail ||
                      (isRunningCloudEscalation
                        ? 'Sending masked text only to Cloud Gemini…'
                        : 'Running local privacy scan…')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    setIsRunningLocalTriage(false);
                    setIsRunningCloudEscalation(false);
                  }}
                  className="rounded-lg border border-[#059669]/40 bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-semibold text-[#065F46] hover:bg-[#D1FAE5]"
                >
                  Cancel
                </button>
              </div>
            )}

            {/* Guided 1-Screen-1-Focus Stepper Bar with Clear LED Signal Beacons */}
            <nav
              aria-label="Dossier workflow steps"
              className="rounded-2xl border border-[#E2DDD3] bg-[#FFFFFF] p-1.5 shadow-[0_1px_2px_rgba(20,22,27,0.04)]"
            >
              <div role="tablist" aria-label="Dossier stages" className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    {
                      id: 'document',
                      label: '1. Document',
                      done: hasDocument,
                      running: false,
                      badge: hasDocument ? 'Loaded' : 'Pick or Paste',
                    },
                    {
                      id: 'firewall',
                      label: '2. Firewall & X-Ray',
                      done: hasDocument && firewallSession.sanitizedPayload.redactionCount > 0,
                      running: false,
                      badge: `${firewallSession.sanitizedPayload.redactionCount} masked`,
                    },
                    {
                      id: 'audit',
                      label: '3. AI Audit',
                      done: hasAuditOutput,
                      running: isRunningLocalTriage || isRunningCloudEscalation,
                      badge:
                        isRunningLocalTriage || isRunningCloudEscalation
                          ? 'Running…'
                          : hasAuditOutput
                            ? 'Ready'
                            : 'Pending',
                    },
                  ] as const
                ).map((step) => {
                  const isActive = activeStep === step.id;
                  return (
                    <button
                      key={step.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleSelectStep(step.id)}
                      className={`flex h-11 items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold transition-all duration-200 ease-editorial ${
                        isActive
                          ? 'bg-[#14161B] text-[#FFFFFF] shadow-sm ring-2 ring-[#059669]/30'
                          : 'bg-transparent text-[#4B505C] hover:bg-[#F7F5F0] hover:text-[#14161B]'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          step.running || isActive
                            ? 'led-beacon bg-[#34D399]'
                            : step.done
                              ? 'bg-[#059669]'
                              : 'bg-[#CFC9BC]'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{step.label}</span>
                      <span
                        className={`hidden rounded-full px-2 py-0.5 text-[10px] font-semibold sm:inline-block ${
                          isActive
                            ? 'bg-[#059669] text-[#FFFFFF]'
                            : 'border border-[#DDD7CB] bg-[#F7F5F0] text-[#4B505C]'
                        }`}
                      >
                        {step.badge}
                      </span>
                    </button>
                  );
                })}
              </div>
            </nav>

            {/* 1-Screen-1-Focus Stage + Calm Desktop Contextual Side-Preview */}
            <main className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div
                key={`stage-${activeStep}-${sessionVersion}`}
                className="dossier-enter lg:col-span-8"
              >
                {activeStep === 'document' && (
                  <InputPane
                    rawText={rawText}
                    onChangeRawText={(text) => {
                      setRawText(text);
                      setActiveSampleId(null);
                    }}
                    onLoadSample={handleLoadSample}
                    onLoadSampleReceiptPng={handleLoadSampleReceiptPng}
                    onUploadFile={(file) => {
                      void processUploadedFile(file);
                    }}
                    imageArtifact={imageArtifact}
                    onRemoveImage={() => setImageArtifact(null)}
                    allowCloudFallback={allowCloudFallback}
                    onToggleCloudFallback={setAllowCloudFallback}
                    isRunningLocalTriage={isRunningLocalTriage}
                    onRunLocalTriage={handleRunLocalTriage}
                    onCancelInference={() => {
                      abortRef.current?.abort();
                      setIsRunningLocalTriage(false);
                      setIsRunningCloudEscalation(false);
                    }}
                    onProceedToFirewall={() => handleSelectStep('firewall')}
                    activeSampleId={activeSampleId}
                    redactionCount={firewallSession.sanitizedPayload.redactionCount}
                  />
                )}

                {activeStep === 'firewall' && (
                  <FirewallPane
                    key={`firewall-${sessionVersion}`}
                    session={firewallSession}
                    manualTerms={manualTerms}
                    suggestedManualTerm={suggestedManualTerm}
                    aiMaskSuggestions={aiMaskSuggestions}
                    aiMaskSource={aiMaskSource}
                    isSuggestingMasks={isSuggestingMasks}
                    onSuggestAiMasks={handleSuggestAiMasks}
                    onAddManualTerm={handleAddManualTerm}
                    onRemoveManualTerm={handleRemoveManualTerm}
                    onToggleToken={handleToggleToken}
                    isOnline={isOnline}
                    firebaseConfigured={runtime.configured}
                    isRunningLocalTriage={isRunningLocalTriage}
                    isRunningCloudEscalation={isRunningCloudEscalation}
                    onRunLocalTriage={handleRunLocalTriage}
                    onRunCloudEscalation={handleRunCloudEscalation}
                  />
                )}

                {activeStep === 'audit' && (
                  <AuditPane
                    entries={firewallSession.entries}
                    localTriage={localTriage}
                    cloudAudit={cloudAudit}
                    traceSteps={traceSteps}
                    activeError={activeError}
                    isRunningLocalTriage={isRunningLocalTriage}
                    isRunningCloudEscalation={isRunningCloudEscalation}
                    livePhaseDetail={livePhaseDetail}
                    liveStreamText={liveStreamText}
                    elapsedSeconds={elapsedSeconds}
                    onCancelInference={() => {
                      abortRef.current?.abort();
                      setIsRunningLocalTriage(false);
                      setIsRunningCloudEscalation(false);
                    }}
                    onDismissError={() => setActiveError(null)}
                    rehydrateEnabled={rehydrateEnabled}
                    onToggleRehydrate={setRehydrateEnabled}
                    onExportJson={handleExportJson}
                    onExportMarkdown={handleExportMarkdown}
                  />
                )}
              </div>

              {/* Contextual Desktop Side-Preview */}
              <aside
                aria-label="Dossier side preview"
                className="hidden flex-col gap-3.5 lg:col-span-4 lg:flex"
              >
                {activeStep === 'document' && (
                  <div className="dossier-enter flex h-full flex-col justify-between rounded-2xl border border-[#E2DDD3] bg-[#FFFFFF] p-4 shadow-[0_1px_3px_rgba(20,22,27,0.05)] sm:p-5">
                    {!hasDocument ? (
                      <>
                        <div className="space-y-3">
                          <div className="flex items-center justify-between border-b border-[#E8E4DB] pb-3">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14161B]">
                              <ShieldCheck className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                              How to Use (3 Steps)
                            </span>
                            <span className="rounded-full border border-[#059669]/30 bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#065F46]">
                              0 B PII Leaked
                            </span>
                          </div>

                          <ol className="space-y-2.5 text-xs text-[#3F4450]">
                            <li className="flex items-start gap-2.5 rounded-xl border border-[#059669]/35 bg-[#ECFDF5]/60 p-3">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#059669] text-[10px] font-bold text-[#FFFFFF]">
                                1
                              </span>
                              <div>
                                <p className="font-bold text-[#14161B]">Add a document on the left</p>
                                <p className="mt-0.5 text-[11px] text-[#4B505C]">
                                  Click any sample pill, paste text, or drop a file.
                                </p>
                              </div>
                            </li>
                            <li className="flex items-start gap-2.5 rounded-xl border border-[#E8E4DB] bg-[#F7F5F0] p-3">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#14161B] text-[10px] font-bold text-[#FFFFFF]">
                                2
                              </span>
                              <div>
                                <p className="font-bold text-[#14161B]">Auto-mask private details</p>
                                <p className="mt-0.5 text-[11px] text-[#4B505C]">
                                  Emails, phones &amp; IDs become black ink bars in your browser.
                                </p>
                              </div>
                            </li>
                            <li className="flex items-start gap-2.5 rounded-xl border border-[#E8E4DB] bg-[#F7F5F0] p-3">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0284C7] text-[10px] font-bold text-[#FFFFFF]">
                                3
                              </span>
                              <div>
                                <p className="font-bold text-[#14161B]">Run safe AI risk audit</p>
                                <p className="mt-0.5 text-[11px] text-[#4B505C]">
                                  Analyze offline with On-Device AI or optional Cloud AI.
                                </p>
                              </div>
                            </li>
                          </ol>
                        </div>

                        {SYNTHETIC_SAMPLES[0] !== undefined && (
                          <div className="mt-3.5 border-t border-[#E8E4DB] pt-3">
                            <button
                              type="button"
                              onClick={() => {
                                const firstSample = SYNTHETIC_SAMPLES[0];
                                if (firstSample !== undefined) {
                                  handleLoadSample(firstSample);
                                }
                              }}
                              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#059669]/40 bg-[#ECFDF5] px-4 text-xs font-semibold text-[#065F46] transition-colors duration-200 ease-editorial hover:bg-[#D1FAE5]"
                            >
                              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Load Demo Contract Now</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="space-y-3">
                          <div className="flex items-center justify-between border-b border-[#E8E4DB] pb-3">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#14161B]">
                              <ShieldCheck className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                              Live Masked Preview
                            </span>
                            <span className="rounded-full border border-[#059669]/30 bg-[#ECFDF5] px-2.5 py-0.5 text-[10px] font-bold text-[#065F46]">
                              {firewallSession.sanitizedPayload.redactionCount} blocked · 0 B sent
                            </span>
                          </div>

                          <div className="rounded-xl border border-[#DDD7CB] bg-[#FAFAF7] p-3">
                            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[#4B505C]">
                              What AI Sees (Black Bars Replace Private Data)
                            </p>
                            <p className="line-clamp-8 font-mono text-[11px] leading-relaxed text-[#14161B]">
                              {firewallSession.sanitizedSegments.slice(0, 22).map((seg, idx) =>
                                seg.kind === 'redacted' ? (
                                  <span
                                    key={`side-seg-${idx}`}
                                    className="mx-0.5 inline-block rounded-[3px] bg-[#18181B] px-1 py-0.5 text-[10px] font-semibold text-[#FAF8F5]"
                                  >
                                    {seg.text}
                                  </span>
                                ) : (
                                  <span key={`side-plain-${idx}`}>{seg.text}</span>
                                ),
                              )}
                            </p>
                          </div>

                          <p className="text-[11px] leading-relaxed text-[#5A5F6D]">
                            Want to hide extra company names or run{' '}
                            <strong className="text-[#075985]">AI Suggest Masks</strong> before
                            scanning?
                          </p>
                        </div>

                        <div className="mt-3.5 border-t border-[#E8E4DB] pt-3">
                          <button
                            type="button"
                            onClick={() => handleSelectStep('firewall')}
                            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#D4CFC4] bg-[#F7F5F0] px-4 text-xs font-semibold text-[#14161B] transition-colors duration-200 ease-editorial hover:border-[#059669]/50 hover:bg-[#ECE8DF]"
                          >
                            <span>Customize Masks &amp; AI Suggest</span>
                            <ArrowRight className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {activeStep === 'firewall' && (
                  <div className="dossier-enter flex h-full flex-col justify-between rounded-2xl border border-[#E2DDD3] bg-[#FFFFFF] p-5 shadow-[0_1px_3px_rgba(20,22,27,0.05)]">
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between border-b border-[#E8E4DB] pb-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14161B]">
                          <FileText className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                          Dossier Checklist
                        </span>
                        <span className="font-mono text-[11px] text-[#4B505C]">
                          {tokenBudget.estimatedTokens.toLocaleString()} tok
                        </span>
                      </div>

                      <ul className="space-y-2 text-xs text-[#3F4450]">
                        <li className="flex items-start gap-2 rounded-xl border border-[#E8E4DB] bg-[#F7F5F0] p-2.5">
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]"
                            aria-hidden="true"
                          />
                          <span>
                            <strong>Click any black ink bar</strong> in the inspector to toggle
                            masking on or off.
                          </span>
                        </li>
                        <li className="flex items-start gap-2 rounded-xl border border-[#E8E4DB] bg-[#F7F5F0] p-2.5">
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]"
                            aria-hidden="true"
                          />
                          <span>
                            <strong>{firewallSession.sanitizedPayload.activeTokenCount}</strong>{' '}
                            unique token type(s) active across{' '}
                            <strong>{firewallSession.sanitizedPayload.redactionCount}</strong>{' '}
                            occurrences.
                          </span>
                        </li>
                        {imageArtifact !== null && (
                          <li className="flex items-start gap-2 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-2.5 text-[#075985]">
                            <FileImage className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>
                              Image <strong>{imageArtifact.name}</strong> stays strictly on-device (0
                              B uploaded).
                            </span>
                          </li>
                        )}
                      </ul>
                    </div>

                    <div className="mt-4 flex flex-col gap-2 border-t border-[#E8E4DB] pt-3.5">
                      <button
                        type="button"
                        onClick={() => handleSelectStep('document')}
                        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[#D4CFC4] bg-[#F7F5F0] px-3 text-xs font-semibold text-[#14161B] transition-colors duration-200 ease-editorial hover:bg-[#ECE8DF]"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Back to 1. Document</span>
                      </button>
                      {hasAuditOutput && (
                        <button
                          type="button"
                          onClick={() => handleSelectStep('audit')}
                          className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[#059669]/40 bg-[#ECFDF5] px-3 text-xs font-semibold text-[#065F46] transition-colors duration-200 ease-editorial hover:bg-[#D1FAE5]"
                        >
                          <span>View 3. AI Audit</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {activeStep === 'audit' && (
                  <div className="dossier-enter flex h-full flex-col justify-between rounded-2xl border border-[#E2DDD3] bg-[#FFFFFF] p-5 shadow-[0_1px_3px_rgba(20,22,27,0.05)]">
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between border-b border-[#E8E4DB] pb-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14161B]">
                          <Sparkles className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                          Verified Boundary Seal
                        </span>
                        <span className="rounded-full border border-[#059669]/30 bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#065F46]">
                          Ephemeral
                        </span>
                      </div>

                      <PrivacyBoundaryIndicator
                        redactionCount={firewallSession.sanitizedPayload.redactionCount}
                        rawPiiSentBytes={firewallSession.rawPiiSentBytes}
                        imageBytesSentToCloud={0}
                        isRunningLocalTriage={isRunningLocalTriage}
                        isRunningCloudEscalation={isRunningCloudEscalation}
                        isOnline={isOnline}
                        compact
                      />

                      <div className="rounded-xl border border-[#DDD7CB] bg-[#FAFAF7] p-3 text-xs text-[#3F4450]">
                        <p className="font-semibold text-[#14161B]">Masked Identifiers Held Locally</p>
                        {firewallSession.entries.length === 0 ? (
                          <p className="mt-1 text-[#5A5F6D]">No PII tokens mapped in session.</p>
                        ) : (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {firewallSession.entries.map((entry) => (
                              <span
                                key={`audit-tok-${entry.token}`}
                                className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                                  entry.enabled
                                    ? 'border-[#18181B] bg-[#18181B] text-[#FAF8F5]'
                                    : 'border-[#D4CFC4] bg-[#FFFFFF] text-[#5A5F6D] line-through'
                                }`}
                              >
                                {entry.token}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-col gap-2 border-t border-[#E8E4DB] pt-3.5">
                      <button
                        type="button"
                        onClick={() => handleSelectStep('firewall')}
                        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-[#D4CFC4] bg-[#F7F5F0] px-3 text-xs font-semibold text-[#14161B] transition-colors duration-200 ease-editorial hover:bg-[#ECE8DF]"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Inspect 2. Firewall &amp; X-Ray</span>
                      </button>
                    </div>
                  </div>
                )}
              </aside>
            </main>
          </>
        )}

        {/* Permanently Bottom-Anchored Engine Runtime Status (Consistent across Landing & Steps 1-3) */}
        <TelemetryHud
          isOnline={isOnline}
          inferenceSource={latestSource}
          latencyMs={latestLatency}
          rawPiiSentBytes={firewallSession.rawPiiSentBytes}
          imageBytesSentToCloud={0}
          redactionCount={firewallSession.sanitizedPayload.redactionCount}
          appCheckStatus={runtime.appCheckStatus}
          remoteConfigStatus={runtime.remoteConfigStatus}
          cloudModelName={runtime.remoteValues.cloudModel}
          nanoState={nanoState}
          nanoDownloadPct={nanoDownloadPct}
          isInitializingNano={isInitializingNano}
          isRunningLocalTriage={isRunningLocalTriage}
          isRunningCloudEscalation={isRunningCloudEscalation}
          onInitializeNano={handleInitializeNano}
          tokenBudget={tokenBudget}
        />

        {/* Persistent Footer Non-Advice & Governance Notice */}
        <footer className="rounded-2xl border border-[#E2DDD3] bg-[#FFFFFF] px-4 py-2.5 text-[11px] text-[#4B505C] shadow-[0_1px_2px_rgba(20,22,27,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 font-medium text-[#92400E]">
              <Shield className="h-3.5 w-3.5 shrink-0 text-[#B45309]" aria-hidden="true" />
              <span>{NON_ADVICE_DISCLAIMER}</span>
            </p>
            <button
              type="button"
              onClick={() => setIsComplianceOpen(true)}
              className="font-semibold text-[#075985] underline-offset-2 hover:underline"
            >
              Privacy Policy &amp; Apache-2.0 License
            </button>
          </div>
          <p className="mt-0.5 text-[10px] text-[#5A5F6D]">{HONEST_BOUNDARY_NOTICE}</p>
        </footer>
      </div>

      <ComplianceModal
        isOpen={isComplianceOpen}
        onClose={() => setIsComplianceOpen(false)}
        onWipeSession={handleWipeSession}
      />
    </div>
  );
}

export function App(): React.JSX.Element {
  const [resetKey, setResetKey] = useState(0);
  return (
    <ErrorBoundary onResetSession={() => setResetKey((prev) => prev + 1)}>
      <VaultDeskWorkbench key={resetKey} />
    </ErrorBoundary>
  );
}

export default App;
