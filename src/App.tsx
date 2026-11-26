import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileImage,
  FileLock2,
  FileText,
  Info,
  PenLine,
  Shield,
  Trash2,
} from 'lucide-react';
import { AuditPane, type ExecutionTraceStep } from './components/AuditPane';
import { ComplianceModal } from './components/ComplianceModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FirewallPane } from './components/FirewallPane';
import { InputPane } from './components/InputPane';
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

type MobileTab = 'input' | 'firewall' | 'audit';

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
  const [localTriage, setLocalTriage] = useState<LocalTriageResult | null>(null);
  const [cloudAudit, setCloudAudit] = useState<CloudEscalationResult | null>(null);
  const [traceSteps, setTraceSteps] = useState<readonly ExecutionTraceStep[]>([]);
  const [activeError, setActiveError] = useState<AppError | null>(null);
  const [rehydrateEnabled, setRehydrateEnabled] = useState(true);
  const [isComplianceOpen, setIsComplianceOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab>('input');
  const [statusAnnouncement, setStatusAnnouncement] = useState('');
  const [sessionVersion, setSessionVersion] = useState(0);

  const abortRef = useRef<AbortController | null>(null);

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

  const currentStep: 1 | 2 | 3 =
    !hasDocument ? 1 : localTriage === null && cloudAudit === null ? 2 : 3;

  const handleWipeSession = useCallback((): void => {
    abortRef.current?.abort();
    abortRef.current = null;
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
    setSessionVersion((prev) => prev + 1);
    setStatusAnnouncement('Session memory wiped. Zero documents or identifiers remain in memory.');
  }, []);

  const handleLoadSample = useCallback((sample: SyntheticSampleDoc): void => {
    setRawText(sample.content);
    setWorkspaceOpen(true);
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
        setImageArtifact(validated.data);
        setWorkspaceOpen(true);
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
        setRawText(checked.data);
        setWorkspaceOpen(true);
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
        return;
      }
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setActiveError(null);
    setIsRunningLocalTriage(true);
    setTraceSteps([
      {
        label: '1. Local PII Firewall',
        detail: `Masked ${firewallSession.sanitizedPayload.redactionCount} sensitive item(s) · 0 B raw PII / 0 B image sent.`,
        status: 'done',
      },
      {
        label: '2. Probing Chrome Gemini Nano 4',
        detail: `Checking on-device Prompt API (${nanoState})…`,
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
      });

      if (controller.signal.aborted) {
        setIsRunningLocalTriage(false);
        return;
      }

      setIsRunningLocalTriage(false);
      if (result.ok) {
        setLocalTriage(result.data);
        setMobileTab('audit');
        const engineStep: ExecutionTraceStep =
          result.data.inferenceSource === 'on_device'
            ? {
                label: '2. Chrome Gemini Nano 4 (ON_DEVICE)',
                detail: `Executed on-device via Firebase AI Logic in ${result.data.latencyMs} ms.`,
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
                  detail: `Chrome Gemini Nano not active (${nanoState}) → ran transparent local rule analyzer in ${result.data.latencyMs} ms (0 B sent to cloud).`,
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
      }
    })();
  }, [allowCloudFallback, firewallSession, imageArtifact, nanoState, rawText, runtime]);

  const handleRunCloudEscalation = useCallback((): void => {
    const textCheck = validateTextDocument(firewallSession.sanitizedPayload.sanitizedText);
    if (!textCheck.ok) {
      setActiveError(textCheck.error);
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
        setCloudAudit(result.data);
        setMobileTab('audit');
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
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="sr-only" aria-live="polite">
        {statusAnnouncement}
      </div>

      <div className="mx-auto flex max-w-[1440px] flex-col gap-3.5 px-4 py-4">
        {/* Clean Header + Guided 3-Step Indicator */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/95 px-4 py-3 shadow-lg">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
              <FileLock2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
                  VaultDesk
                </h1>
                <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-200">
                  Zero-Leak Hybrid AI Workbench
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Uses Chrome Gemini Nano (On-Device) + Optional Firebase AI Logic (Cloud) ·
                Informational Risk Triage Only
              </p>
            </div>
          </div>

          {/* 3-Step Visual Journey */}
          <nav aria-label="Workflow progress" className="hidden items-center gap-2 xl:flex">
            {[
              { step: 1, label: '1. Load Doc' },
              { step: 2, label: '2. Check Masking' },
              { step: 3, label: '3. AI Risk Audit' },
            ].map((item, idx) => {
              const isDone = currentStep > item.step;
              const isCurrent = currentStep === item.step;
              return (
                <div key={item.step} className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                      isDone
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                        : isCurrent
                          ? 'border-sky-400/70 bg-sky-500/20 text-white'
                          : 'border-slate-800 bg-slate-950 text-slate-500'
                    }`}
                  >
                    {isDone && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                    <span>{item.label}</span>
                  </span>
                  {idx < 2 && <ArrowRight className="h-3.5 w-3.5 text-slate-600" />}
                </div>
              );
            })}
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsComplianceOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
            >
              <Info className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              <span>Privacy &amp; AI Notice</span>
            </button>

            <button
              type="button"
              onClick={handleWipeSession}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Wipe Session</span>
            </button>
          </div>
        </header>

        {/* Live 3-Node AI Pipeline Bar */}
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

        {/* Guided First-Time Quick-Start Hero (Eliminates Empty 3-Pane Overwhelm!) */}
        {showQuickStart ? (
          <section
            aria-label="Quick start"
            className="rounded-2xl border border-slate-800 bg-gradient-to-b from-slate-900 to-slate-950 p-6 shadow-xl sm:p-8"
          >
            <div className="mx-auto max-w-4xl">
              <div className="text-center">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-200">
                  3-Step Privacy-First AI Workflow
                </span>
                <h2 className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  Analyze sensitive documents with AI — without leaking private data.
                </h2>
                <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-400">
                  Pick a synthetic demo document below (or paste your own). VaultDesk masks personal
                  identifiers locally in your browser, triages on-device via Chrome Gemini Nano, and
                  only sends human-approved masked text to Cloud Gemini.
                </p>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {SYNTHETIC_SAMPLES.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleLoadSample(sample)}
                    className="group flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/90 p-4 text-left transition hover:border-emerald-400/70 hover:bg-slate-900"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <FileText
                          className="h-5 w-5 text-emerald-400 transition group-hover:scale-110"
                          aria-hidden="true"
                        />
                        <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                          {sample.badge}
                        </span>
                      </div>
                      <h3 className="mt-3 text-sm font-bold text-white">{sample.label}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-400">
                        {sample.description}
                      </p>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                      Open &amp; Scan <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </button>
                ))}

                <button
                  type="button"
                  onClick={handleLoadSampleReceiptPng}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/90 p-4 text-left transition hover:border-sky-400/70 hover:bg-slate-900"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <FileImage
                        className="h-5 w-5 text-sky-400 transition group-hover:scale-110"
                        aria-hidden="true"
                      />
                      <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
                        Multimodal PNG
                      </span>
                    </div>
                    <h3 className="mt-3 text-sm font-bold text-white">Receipt PNG</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                      Synthetic receipt image validated locally by magic bytes — 0 B image ever
                      uploaded to cloud.
                    </p>
                  </div>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-sky-300">
                    Load Image <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </button>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setWorkspaceOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
                >
                  <PenLine className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  <span>Paste or Upload Your Own Document</span>
                </button>
              </div>
            </div>
          </section>
        ) : (
          <>
            {/* Mobile / Tablet Pane Switcher */}
            <div
              role="tablist"
              aria-label="Workbench panes"
              className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800 bg-slate-900 p-1 lg:hidden"
            >
              {(
                [
                  { id: 'input', label: '1. Input' },
                  { id: 'firewall', label: '2. Firewall' },
                  { id: 'audit', label: '3. AI Audit' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={mobileTab === tab.id}
                  onClick={() => setMobileTab(tab.id)}
                  className={`rounded-lg py-2 text-xs font-semibold transition ${
                    mobileTab === tab.id
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* 3-Pane Responsive Workbench */}
            <main className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
              <div
                className={`lg:col-span-4 ${mobileTab === 'input' ? 'block' : 'hidden lg:block'}`}
              >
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
                  activeSampleId={activeSampleId}
                />
              </div>

              <div
                className={`lg:col-span-4 ${
                  mobileTab === 'firewall' ? 'block' : 'hidden lg:block'
                }`}
              >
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
                  isRunningCloudEscalation={isRunningCloudEscalation}
                  onRunCloudEscalation={handleRunCloudEscalation}
                />
              </div>

              <div
                className={`lg:col-span-4 ${mobileTab === 'audit' ? 'block' : 'hidden lg:block'}`}
              >
                <AuditPane
                  entries={firewallSession.entries}
                  localTriage={localTriage}
                  cloudAudit={cloudAudit}
                  traceSteps={traceSteps}
                  activeError={activeError}
                  isRunningLocalTriage={isRunningLocalTriage}
                  isRunningCloudEscalation={isRunningCloudEscalation}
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
              </div>
            </main>
          </>
        )}

        {/* Persistent Footer Non-Advice & Governance Notice */}
        <footer className="rounded-2xl border border-slate-800/90 bg-slate-900/70 px-4 py-3 text-[11px] text-slate-400">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 font-medium text-amber-200/90">
              <Shield className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
              <span>{NON_ADVICE_DISCLAIMER}</span>
            </p>
            <button
              type="button"
              onClick={() => setIsComplianceOpen(true)}
              className="font-semibold text-sky-300 underline-offset-2 hover:underline"
            >
              Privacy Policy &amp; Apache-2.0 License
            </button>
          </div>
          <p className="mt-1 text-slate-500">{HONEST_BOUNDARY_NOTICE}</p>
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
