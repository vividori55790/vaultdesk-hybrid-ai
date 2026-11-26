import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileLock2, Info, Shield, Trash2 } from 'lucide-react';
import { AuditPane } from './components/AuditPane';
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
import { createSyntheticReceiptPngFile, type SyntheticSampleDoc } from './lib/samples';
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
        probeOnDeviceNanoAvailability(true),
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

  const handleWipeSession = useCallback((): void => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRawText('');
    setActiveSampleId(null);
    setSuggestedManualTerm(null);
    setManualTerms([]);
    setDisabledTokens(new Set());
    setImageArtifact(null);
    setLocalTriage(null);
    setCloudAudit(null);
    setActiveError(null);
    setIsRunningLocalTriage(false);
    setIsRunningCloudEscalation(false);
    setSessionVersion((prev) => prev + 1);
    setStatusAnnouncement('Session memory wiped. Zero documents or identifiers remain in memory.');
  }, []);

  const handleLoadSample = useCallback((sample: SyntheticSampleDoc): void => {
    setRawText(sample.content);
    setActiveSampleId(sample.id);
    setSuggestedManualTerm(sample.suggestedManualTerm);
    setManualTerms([]);
    setDisabledTokens(new Set());
    setLocalTriage(null);
    setCloudAudit(null);
    setActiveError(null);
    setStatusAnnouncement(`Loaded synthetic sample: ${sample.label}.`);
  }, []);

  const processUploadedFile = useCallback(async (file: File): Promise<void> => {
    setActiveError(null);
    const lowerName = file.name.toLowerCase();
    if (file.type === 'image/png' || file.type === 'image/jpeg' || lowerName.endsWith('.png') || lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) {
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
          return;
        }
        setImageArtifact(validated.data);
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
      }
      return;
    }

    if (file.type === 'text/plain' || file.type === 'text/markdown' || lowerName.endsWith('.txt') || lowerName.endsWith('.md')) {
      try {
        const text = await readBlobAsText(file);
        const checked = validateTextDocument(text);
        if (!checked.ok) {
          setActiveError(checked.error);
          return;
        }
        setRawText(checked.data);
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
        setStatusAnnouncement(
          `Local triage completed via ${result.data.inferenceSource} in ${result.data.latencyMs} ms.`,
        );
      } else {
        setActiveError(result.error);
      }
    })();
  }, [allowCloudFallback, firewallSession, imageArtifact, rawText, runtime]);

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
        setStatusAnnouncement(
          `Cloud escalation completed via ${result.data.inferenceSource} in ${result.data.latencyMs} ms.`,
        );
      } else {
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
      {/* Screen-reader live region */}
      <div className="sr-only" aria-live="polite">
        {statusAnnouncement}
      </div>

      <div className="mx-auto flex max-w-[1480px] flex-col gap-3.5 px-4 py-4">
        {/* Top Header + Advance AI Disclosure (Korea AI Basic Act Art. 31 / EU AI Act Art. 50) */}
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

        {/* Live Telemetry HUD */}
        <TelemetryHud
          isOnline={isOnline}
          inferenceSource={latestSource}
          latencyMs={latestLatency}
          rawPiiSentBytes={firewallSession.rawPiiSentBytes}
          imageBytesSentToCloud={0}
          appCheckStatus={runtime.appCheckStatus}
          remoteConfigStatus={runtime.remoteConfigStatus}
          cloudModelName={runtime.remoteValues.cloudModel}
          nanoState={nanoState}
          nanoDownloadPct={nanoDownloadPct}
          isInitializingNano={isInitializingNano}
          onInitializeNano={handleInitializeNano}
          tokenBudget={tokenBudget}
        />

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
          <div className={`lg:col-span-4 ${mobileTab === 'input' ? 'block' : 'hidden lg:block'}`}>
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
            className={`lg:col-span-4 ${mobileTab === 'firewall' ? 'block' : 'hidden lg:block'}`}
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

          <div className={`lg:col-span-4 ${mobileTab === 'audit' ? 'block' : 'hidden lg:block'}`}>
            <AuditPane
              entries={firewallSession.entries}
              localTriage={localTriage}
              cloudAudit={cloudAudit}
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
