import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Cloud,
  Cpu,
  Download,
  HelpCircle,
  Lock,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { type AppCheckStatus, type RemoteConfigStatus } from '../lib/firebaseClient';
import { type NanoAvailabilityState, type VaultInferenceSource } from '../lib/hybridRouter';
import { type TokenBudgetEstimate } from '../lib/schemas';

export interface TelemetryHudProps {
  readonly isOnline: boolean;
  readonly inferenceSource: VaultInferenceSource | null;
  readonly latencyMs: number | null;
  readonly rawPiiSentBytes: number;
  readonly imageBytesSentToCloud: 0;
  readonly redactionCount: number;
  readonly appCheckStatus: AppCheckStatus;
  readonly remoteConfigStatus: RemoteConfigStatus;
  readonly cloudModelName: string;
  readonly nanoState: NanoAvailabilityState;
  readonly nanoDownloadPct: number | null;
  readonly isInitializingNano: boolean;
  readonly isRunningLocalTriage: boolean;
  readonly isRunningCloudEscalation: boolean;
  readonly onInitializeNano: () => void;
  readonly tokenBudget: TokenBudgetEstimate;
}

function formatAppCheckLabel(status: AppCheckStatus): string {
  switch (status) {
    case 'active_debug_dev':
      return 'App Check: Active (Dev)';
    case 'active_recaptcha':
      return 'App Check: Active (reCAPTCHA)';
    case 'error':
      return 'App Check: Error';
    case 'not_configured':
      return 'App Check: Needs .env';
  }
}

function getNanoStatusInfo(
  state: NanoAvailabilityState,
  downloadPct: number | null,
  isRunning: boolean,
): { readonly label: string; readonly tone: 'emerald' | 'amber' | 'slate' } {
  if (isRunning) {
    return { label: 'Running On-Device AI…', tone: 'emerald' };
  }
  if (downloadPct !== null && state === 'downloading') {
    return { label: `Downloading Nano ${downloadPct}%`, tone: 'amber' };
  }
  switch (state) {
    case 'available':
      return { label: 'Chrome Gemini Nano Ready', tone: 'emerald' };
    case 'downloadable':
      return { label: 'Nano Downloadable (1-Click)', tone: 'amber' };
    case 'downloading':
      return { label: 'Downloading Nano…', tone: 'amber' };
    case 'unavailable':
      return { label: 'Nano Not Enabled (Fallback Active)', tone: 'amber' };
    case 'unsupported_browser':
      return { label: 'Chrome 139+ Needed (Fallback Active)', tone: 'slate' };
  }
}

function getCloudStatusInfo(
  isOnline: boolean,
  appCheckStatus: AppCheckStatus,
  isRunning: boolean,
): { readonly label: string; readonly tone: 'sky' | 'amber' | 'slate' } {
  if (isRunning) {
    return { label: 'Calling Cloud Gemini…', tone: 'sky' };
  }
  if (!isOnline) {
    return { label: 'Offline (Air-Gapped)', tone: 'amber' };
  }
  if (appCheckStatus === 'active_debug_dev' || appCheckStatus === 'active_recaptcha') {
    return { label: 'Connected + App Check Active', tone: 'sky' };
  }
  return { label: 'Needs Spark .env to Call Cloud', tone: 'slate' };
}

export function TelemetryHud(props: TelemetryHudProps): React.JSX.Element {
  const [showSetupGuide, setShowSetupGuide] = useState(false);

  const nanoInfo = getNanoStatusInfo(
    props.nanoState,
    props.nanoDownloadPct,
    props.isRunningLocalTriage,
  );
  const cloudInfo = getCloudStatusInfo(
    props.isOnline,
    props.appCheckStatus,
    props.isRunningCloudEscalation,
  );

  const canWarmNano =
    props.nanoState !== 'unsupported_browser' && !props.isInitializingNano;

  const isLocalActive = props.isRunningLocalTriage || props.inferenceSource === 'on_device';
  const isCloudActive = props.isRunningCloudEscalation || props.inferenceSource === 'in_cloud';

  return (
    <section
      aria-label="Live Hybrid AI Pipeline Status"
      className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 shadow-lg"
    >
      {/* Visual 3-Node AI Pipeline */}
      <div className="grid grid-cols-1 items-stretch gap-2.5 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
        {/* Node 1: Local Privacy Firewall */}
        <div
          className={`flex flex-col justify-between rounded-xl border p-3 transition ${
            props.redactionCount > 0
              ? 'border-emerald-500/50 bg-emerald-500/10'
              : 'border-slate-800 bg-slate-950/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
              <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>1. Local PII Firewall</span>
            </span>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
              ALWAYS ON
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-300">
            {props.redactionCount > 0
              ? `${props.redactionCount} sensitive item(s) masked in browser`
              : 'Masks emails, phones, SSNs, cards & IBANs locally'}
          </p>
          <p className="mt-1 font-mono text-[11px] font-semibold text-emerald-300">
            Raw PII Sent: {props.rawPiiSentBytes} B · Image Sent: {props.imageBytesSentToCloud} B
          </p>
        </div>

        <div className="hidden items-center justify-center text-slate-600 md:flex" aria-hidden="true">
          <ArrowRight className="h-4 w-4" />
        </div>

        {/* Node 2: On-Device AI (Chrome Gemini Nano) */}
        <div
          className={`flex flex-col justify-between rounded-xl border p-3 transition ${
            isLocalActive
              ? 'border-emerald-400/70 bg-emerald-500/15 ring-1 ring-emerald-400/30'
              : 'border-slate-800 bg-slate-950/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
              <Cpu
                className={`h-4 w-4 ${
                  props.isRunningLocalTriage
                    ? 'animate-pulse text-emerald-300'
                    : nanoInfo.tone === 'emerald'
                      ? 'text-emerald-400'
                      : 'text-amber-400'
                }`}
                aria-hidden="true"
              />
              <span>2. On-Device AI (Nano 4)</span>
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                nanoInfo.tone === 'emerald'
                  ? 'bg-emerald-500/20 text-emerald-200'
                  : nanoInfo.tone === 'amber'
                    ? 'bg-amber-500/20 text-amber-200'
                    : 'bg-slate-800 text-slate-300'
              }`}
            >
              {props.nanoState === 'available' ? 'LIVE' : 'FALLBACK'}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-300">{nanoInfo.label}</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">
              Budget: {props.tokenBudget.estimatedTokens.toLocaleString()} /{' '}
              {props.tokenBudget.limitTokens.toLocaleString()} tok
            </span>
            {canWarmNano && (
              <button
                type="button"
                onClick={props.onInitializeNano}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/50 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
              >
                <Download className="h-3 w-3" aria-hidden="true" />
                {props.nanoState === 'available'
                  ? 'Verify Nano'
                  : props.nanoState === 'downloadable'
                    ? 'Download'
                    : 'Re-check Nano'}
              </button>
            )}
          </div>
        </div>

        <div className="hidden items-center justify-center text-slate-600 md:flex" aria-hidden="true">
          <ArrowRight className="h-4 w-4" />
        </div>

        {/* Node 3: Cloud AI (Firebase AI Logic + App Check) */}
        <div
          className={`flex flex-col justify-between rounded-xl border p-3 transition ${
            isCloudActive
              ? 'border-sky-400/70 bg-sky-500/15 ring-1 ring-sky-400/30'
              : 'border-slate-800 bg-slate-950/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
              <Cloud
                className={`h-4 w-4 ${
                  props.isRunningCloudEscalation
                    ? 'animate-pulse text-sky-300'
                    : cloudInfo.tone === 'sky'
                      ? 'text-sky-400'
                      : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
              <span>3. Cloud AI (Firebase)</span>
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                props.isOnline
                  ? 'bg-sky-500/15 text-sky-200'
                  : 'bg-amber-500/20 text-amber-200'
              }`}
            >
              {props.isOnline ? (
                <Wifi className="h-2.5 w-2.5" aria-hidden="true" />
              ) : (
                <WifiOff className="h-2.5 w-2.5" aria-hidden="true" />
              )}
              {props.isOnline ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-300">{cloudInfo.label}</p>
          <p className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
            <Lock className="h-3 w-3 text-emerald-400" aria-hidden="true" />
            <span>
              {formatAppCheckLabel(props.appCheckStatus)} · {props.cloudModelName}
            </span>
          </p>
        </div>
      </div>

      {/* Compact Bottom Telemetry & Live AI Setup Toggle */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-3 text-slate-400">
          <span aria-live="polite" className="inline-flex items-center gap-1.5 font-medium text-slate-200">
            <Activity className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            <span>
              Last Run:{' '}
              <strong>
                {props.inferenceSource === 'on_device'
                  ? 'AI-Generated · ON_DEVICE'
                  : props.inferenceSource === 'in_cloud'
                    ? 'AI-Generated · IN_CLOUD'
                    : props.inferenceSource === 'local_deterministic_only'
                      ? 'LOCAL_DETERMINISTIC_ONLY (Rule Engine Fallback)'
                      : 'Waiting for your document'}
              </strong>
              {props.latencyMs !== null ? ` (${props.latencyMs} ms)` : ''}
            </span>
          </span>
          <span className="hidden text-slate-600 sm:inline">|</span>
          <span className="hidden text-slate-400 sm:inline">
            Remote Config: {props.remoteConfigStatus}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowSetupGuide((prev) => !prev)}
          aria-expanded={showSetupGuide}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-semibold text-sky-300 transition hover:bg-slate-800"
        >
          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>How to enable Live AI engines</span>
          {showSetupGuide ? (
            <ChevronUp className="h-3 w-3" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3 w-3" aria-hidden="true" />
          )}
        </button>
      </div>

      {showSetupGuide && (
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 rounded-xl border border-slate-700/80 bg-slate-950/90 p-3 text-xs text-slate-300 md:grid-cols-2">
          <div>
            <p className="font-semibold text-emerald-300">
              🖥️ Enable Real On-Device AI (Chrome Gemini Nano 4 — $0)
            </p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-[11px] text-slate-400">
              <li>
                Open <code>chrome://flags</code> in Chrome Desktop (v139+).
              </li>
              <li>
                Enable <strong>ALL 3 flags</strong>: <strong>Gemma 4 for Built-in AI</strong> (
                <code>#gemma4-for-built-in-ai</code>),{' '}
                <code>#prompt-api-for-gemini-nano-multimodal-input</code> (or{' '}
                <code>#prompt-api-for-gemini-nano</code>), and set{' '}
                <code>#optimization-guide-on-device-model</code> to{' '}
                <strong>Enabled BypassPerfRequirement</strong> — then relaunch Chrome.
              </li>
              <li>
                Check <code>chrome://on-device-internals</code> (needs ~22 GB free disk), then click{' '}
                <strong>Download / Scan Locally</strong> here.
              </li>
            </ol>
          </div>
          <div>
            <p className="font-semibold text-sky-300">
              ☁️ Enable Real Cloud Deep Audit (Firebase Spark Free — $0)
            </p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-[11px] text-slate-400">
              <li>
                Copy <code>.env.example</code> → <code>.env</code> and paste your free Firebase
                Spark web config (no credit card required).
              </li>
              <li>
                Enable Firebase AI Logic (Gemini Developer API) + App Check debug token in Firebase
                Console.
              </li>
              <li>
                Click <strong>Approve &amp; Escalate Sanitized Text to Cloud</strong> to receive
                structured Gemini risk scoring &amp; negotiation counter-proposals.
              </li>
            </ol>
          </div>
        </div>
      )}
    </section>
  );
}
