import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileImage,
  FileLock2,
  FileText,
  Info,
  PenLine,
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
  type CloudEscalationResult,
  type LocalTriageResult,
  type NanoAvailabilityState,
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
  }, []);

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

      <div className="mx-auto flex max-w-[1360px] flex-col gap-4 px-4 py-5 sm:px-6">
        {/* Swiss Legal Dossier Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2DDD3] bg-[#FFFFFF] px-5 py-3.5 shadow-[0_1px_3px_rgba(20,22,27,0.05)]">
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

        {/* Guided First-Time Homepage (Value Prop & Visual Proof FIRST, Technical Pipeline Below) */}
        {showQuickStart ? (
          <>
            <section
              aria-label="Quick start"
              className="dossier-enter rounded-2xl border border-[#E2DDD3] bg-[#FFFFFF] p-6 shadow-[0_2px_6px_rgba(20,22,27,0.04)] sm:p-9"
            >
              <div className="mx-auto max-w-5xl">
                <div className="text-center">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#059669]/30 bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#065F46]">
                    Zero-Leak Hybrid AI · Runs Right in Your Browser
                  </span>
                  <h2 className="mt-3 text-2xl font-bold tracking-tight text-[#14161B] sm:text-3xl">
                    Analyze sensitive documents with AI — without leaking private data.
                  </h2>
                  <p className="mx-auto mt-2 max-w-2xl text-sm leading-relaxed text-[#4B505C]">
                    Normally, pasting contracts, medical notes, or statements into AI chats exposes
                    your real name, email, SSN, and card numbers to external servers.{' '}
                    <strong className="text-[#14161B]">
                      VaultDesk strips personal details locally first, so AI only ever sees safe
                      placeholders.
                    </strong>
                  </p>
                </div>

                {/* 3-Second Visual Before -> Masked -> AI Insight Proof */}
                <div
                  aria-label="How VaultDesk protects your document in 3 steps"
                  className="mt-6 grid grid-cols-1 items-stretch gap-2.5 rounded-2xl border border-[#E2DDD3] bg-[#F7F5F0] p-3.5 md:grid-cols-[1fr_auto_1fr_auto_1fr]"
                >
                  <div className="rounded-xl border border-[#FECDD3] bg-[#FFFFFF] p-3.5">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#BE123C]">
                      1. Your Private Doc (Stays on PC)
                    </span>
                    <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-[#3F4450]">
                      Agreement with{' '}
                      <span className="rounded bg-[#FFE4E6] px-1 font-semibold text-[#9F1239]">
                        Maya Lin
                      </span>{' '}
                      (
                      <span className="rounded bg-[#FFE4E6] px-1 font-semibold text-[#9F1239]">
                        maya@acme.com
                      </span>
                      ) — Unlimited liability, Net-90 payment.
                    </p>
                  </div>

                  <div className="hidden items-center justify-center text-[#9CA3AF] md:flex" aria-hidden="true">
                    <ArrowRight className="h-4 w-4" />
                  </div>

                  <div className="rounded-xl border border-[#A7F3D0] bg-[#FFFFFF] p-3.5">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#065F46]">
                      2. Masked Locally (0 B PII Leaked)
                    </span>
                    <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-[#3F4450]">
                      Agreement with{' '}
                      <span className="rounded bg-[#18181B] px-1.5 py-0.5 font-semibold text-[#FFFFFF]">
                        [PERSON_1]
                      </span>{' '}
                      (
                      <span className="rounded bg-[#18181B] px-1.5 py-0.5 font-semibold text-[#FFFFFF]">
                        [EMAIL_1]
                      </span>
                      ) — Unlimited liability, Net-90 payment.
                    </p>
                  </div>

                  <div className="hidden items-center justify-center text-[#9CA3AF] md:flex" aria-hidden="true">
                    <ArrowRight className="h-4 w-4" />
                  </div>

                  <div className="rounded-xl border border-[#BAE6FD] bg-[#FFFFFF] p-3.5">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#075985]">
                      3. Safe AI Risk Triage
                    </span>
                    <p className="mt-1.5 text-xs font-semibold text-[#14161B]">
                      High Risk Flagged (Offline or Cloud)
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#4B505C]">
                      “Unlimited liability &amp; 90-day payment delay found — suggest capping
                      liability at contract value.”
                    </p>
                  </div>
                </div>

                {/* Immediate 1-Click Try Section */}
                <div className="mt-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#4B505C]">
                      Try it in 1 click with a synthetic sample
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        playPaperSwipe();
                        setWorkspaceOpen(true);
                        setActiveStep('document');
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D4CFC4] bg-[#F7F5F0] px-3.5 text-xs font-semibold text-[#14161B] transition-colors duration-200 ease-editorial hover:bg-[#ECE8DF]"
                    >
                      <PenLine className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                      <span>Paste or Upload Your Own Document</span>
                    </button>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {SYNTHETIC_SAMPLES.map((sample) => (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => handleLoadSample(sample)}
                        className="group flex flex-col justify-between rounded-2xl border border-[#E2DDD3] bg-[#F7F5F0]/70 p-4 text-left transition-colors duration-200 ease-editorial hover:border-[#059669] hover:bg-[#FFFFFF]"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <FileText
                              className="h-5 w-5 text-[#059669] transition-transform duration-200 ease-editorial group-hover:scale-105"
                              aria-hidden="true"
                            />
                            <span className="rounded-md border border-[#DDD7CB] bg-[#FFFFFF] px-2 py-0.5 text-[10px] font-semibold text-[#3F4450]">
                              {sample.badge}
                            </span>
                          </div>
                          <h3 className="mt-2.5 text-sm font-bold text-[#14161B]">{sample.label}</h3>
                          <p className="mt-1 text-xs leading-relaxed text-[#4B505C]">
                            {sample.description}
                          </p>
                        </div>
                        <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#065F46]">
                          Try Sample <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={handleLoadSampleReceiptPng}
                      className="group flex flex-col justify-between rounded-2xl border border-[#E2DDD3] bg-[#F7F5F0]/70 p-4 text-left transition-colors duration-200 ease-editorial hover:border-[#0369A1] hover:bg-[#FFFFFF]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <FileImage
                            className="h-5 w-5 text-[#0369A1] transition-transform duration-200 ease-editorial group-hover:scale-105"
                            aria-hidden="true"
                          />
                          <span className="rounded-md border border-[#BAE6FD] bg-[#E0F2FE] px-2 py-0.5 text-[10px] font-semibold text-[#075985]">
                            Multimodal PNG
                          </span>
                        </div>
                        <h3 className="mt-2.5 text-sm font-bold text-[#14161B]">Receipt PNG</h3>
                        <p className="mt-1 text-xs leading-relaxed text-[#4B505C]">
                          Synthetic receipt photo analyzed strictly on-device — 0 B image ever
                          leaves your browser.
                        </p>
                      </div>
                      <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#075985]">
                        Try Image <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Live AI Engine Status & Setup Panel (Placed cleanly below the hero on landing) */}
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
          </>
        ) : (
          <>
            {/* Live 3-Node AI Pipeline Bar inside Workspace */}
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

            {/* Unmistakable Live Processing Banner whenever AI is running */}
            {(isRunningLocalTriage || isRunningCloudEscalation) && (
              <div
                role="status"
                aria-live="polite"
                className="dossier-enter flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#059669]/40 bg-[#ECFDF5] px-4 py-3 text-xs text-[#065F46] shadow-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#059669]" />
                  <span>
                    <strong>
                      {isRunningCloudEscalation
                        ? 'Cloud Deep Audit'
                        : 'On-Device AI Scan'}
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
            {/* Guided 1-Screen-1-Focus Stepper Bar */}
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
                      badge: hasDocument ? 'Loaded' : 'Empty',
                    },
                    {
                      id: 'firewall',
                      label: '2. Firewall & X-Ray',
                      badge: `${firewallSession.sanitizedPayload.redactionCount} masked`,
                    },
                    {
                      id: 'audit',
                      label: '3. AI Audit',
                      badge: hasAuditOutput ? 'Ready' : 'Pending',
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
                      className={`flex h-10 items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold transition-colors duration-200 ease-editorial ${
                        isActive
                          ? 'bg-[#14161B] text-[#FFFFFF] shadow-xs'
                          : 'bg-transparent text-[#4B505C] hover:bg-[#F7F5F0] hover:text-[#14161B]'
                      }`}
                    >
                      <span>{step.label}</span>
                      <span
                        className={`hidden rounded-full px-2 py-0.5 text-[10px] font-semibold sm:inline-block ${
                          isActive
                            ? 'bg-[#FFFFFF]/15 text-[#FAF8F5]'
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
                  />
                )}

                {activeStep === 'firewall' && (
                  <FirewallPane
                    key={`firewall-${sessionVersion}`}
                    session={firewallSession}
                    manualTerms={manualTerms}
                    suggestedManualTerm={suggestedManualTerm}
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
                  <div className="dossier-enter flex h-full flex-col justify-between rounded-2xl border border-[#E2DDD3] bg-[#FFFFFF] p-5 shadow-[0_1px_3px_rgba(20,22,27,0.05)]">
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between border-b border-[#E8E4DB] pb-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14161B]">
                          <ShieldCheck className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                          Live Redaction Preview
                        </span>
                        <span className="rounded-full border border-[#059669]/30 bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#065F46]">
                          {firewallSession.sanitizedPayload.redactionCount} detected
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

                      <div className="rounded-xl border border-[#DDD7CB] bg-[#FAFAF7] p-3">
                        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[#4B505C]">
                          Sanitized Snippet Preview
                        </p>
                        {firewallSession.sanitizedSegments.length === 0 ? (
                          <p className="text-xs text-[#5A5F6D]">
                            Paste text or choose a sample to preview local redaction ink bars.
                          </p>
                        ) : (
                          <p className="line-clamp-6 font-mono text-[11px] leading-relaxed text-[#14161B]">
                            {firewallSession.sanitizedSegments.slice(0, 18).map((seg, idx) =>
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
                        )}
                      </div>
                    </div>

                    <div className="mt-4 border-t border-[#E8E4DB] pt-3.5">
                      <button
                        type="button"
                        onClick={() => handleSelectStep('firewall')}
                        className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#D4CFC4] bg-[#F7F5F0] px-4 text-xs font-semibold text-[#14161B] transition-colors duration-200 ease-editorial hover:bg-[#ECE8DF]"
                      >
                        <span>Review 2. Firewall &amp; X-Ray</span>
                        <ArrowRight className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                      </button>
                    </div>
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

        {/* Persistent Footer Non-Advice & Governance Notice */}
        <footer className="rounded-2xl border border-[#E2DDD3] bg-[#FFFFFF] px-5 py-3.5 text-[11px] text-[#4B505C] shadow-[0_1px_2px_rgba(20,22,27,0.03)]">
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
          <p className="mt-1 text-[#5A5F6D]">{HONEST_BOUNDARY_NOTICE}</p>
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
