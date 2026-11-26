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
): { readonly label: string; readonly tone: 'emerald' | 'amber' | 'neutral' } {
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
      return { label: 'Chrome 139+ Needed (Fallback Active)', tone: 'neutral' };
  }
}

function getCloudStatusInfo(
  isOnline: boolean,
  appCheckStatus: AppCheckStatus,
  isRunning: boolean,
): { readonly label: string; readonly tone: 'sky' | 'amber' | 'neutral' } {
  if (isRunning) {
    return { label: 'Calling Cloud Gemini…', tone: 'sky' };
  }
  if (!isOnline) {
    return { label: 'Offline (Air-Gapped)', tone: 'amber' };
  }
  if (appCheckStatus === 'active_debug_dev' || appCheckStatus === 'active_recaptcha') {
    return { label: 'Connected + App Check Active', tone: 'sky' };
  }
  return { label: 'Needs Spark .env to Call Cloud', tone: 'neutral' };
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
      className="rounded-2xl border border-[#E2DDD3] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(20,22,27,0.04)]"
    >
      {/* Visual 3-Node AI Pipeline */}
      <div className="grid grid-cols-1 items-stretch gap-2.5 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
        {/* Node 1: Local Privacy Firewall */}
        <div
          className={`flex flex-col justify-between rounded-xl border p-3 transition-colors duration-300 ease-editorial ${
            props.redactionCount > 0
              ? 'border-[#059669]/45 bg-[#ECFDF5]/60'
              : 'border-[#E5E0D6] bg-[#F7F5F0]/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14161B]">
              <ShieldCheck className="h-4 w-4 text-[#059669]" aria-hidden="true" />
              <span>1. Local PII Firewall</span>
            </span>
            <span className="rounded-full border border-[#059669]/30 bg-[#D1FAE5] px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#065F46]">
              ALWAYS ON
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#4B505C]">
            {props.redactionCount > 0
              ? `${props.redactionCount} sensitive item(s) masked in browser`
              : 'Masks emails, phones, SSNs, cards & IBANs locally'}
          </p>
          <p className="mt-1 font-mono text-[11px] font-semibold text-[#065F46]">
            Raw PII Sent: {props.rawPiiSentBytes} B · Image Sent: {props.imageBytesSentToCloud} B
          </p>
        </div>

        <div className="hidden items-center justify-center text-[#8B867C] md:flex" aria-hidden="true">
          <ArrowRight className="h-4 w-4" />
        </div>

        {/* Node 2: On-Device AI (Chrome Gemini Nano) */}
        <div
          className={`flex flex-col justify-between rounded-xl border p-3 transition-colors duration-300 ease-editorial ${
            isLocalActive
              ? 'border-[#059669] bg-[#ECFDF5]/70 ring-1 ring-[#059669]/25'
              : 'border-[#E5E0D6] bg-[#F7F5F0]/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14161B]">
              <Cpu
                className={`h-4 w-4 ${
                  nanoInfo.tone === 'emerald'
                    ? 'text-[#059669]'
                    : nanoInfo.tone === 'amber'
                      ? 'text-[#B45309]'
                      : 'text-[#4B505C]'
                }`}
                aria-hidden="true"
              />
              <span>2. On-Device AI (Nano 4)</span>
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide ${
                nanoInfo.tone === 'emerald'
                  ? 'border border-[#059669]/30 bg-[#D1FAE5] text-[#065F46]'
                  : nanoInfo.tone === 'amber'
                    ? 'border border-[#D97706]/30 bg-[#FEF3C7] text-[#92400E]'
                    : 'border border-[#D4CFC4] bg-[#ECE8DF] text-[#3F4450]'
              }`}
            >
              {props.nanoState === 'available' ? 'LIVE' : 'FALLBACK'}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#4B505C]">{nanoInfo.label}</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] text-[#5A5F6D]">
              Budget: {props.tokenBudget.estimatedTokens.toLocaleString()} /{' '}
              {props.tokenBudget.limitTokens.toLocaleString()} tok
            </span>
            {canWarmNano && (
              <button
                type="button"
                onClick={props.onInitializeNano}
                className="inline-flex items-center gap-1 rounded-lg border border-[#059669]/40 bg-[#FFFFFF] px-2 py-0.5 text-[10px] font-semibold text-[#065F46] transition-colors duration-200 ease-editorial hover:bg-[#ECFDF5]"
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

        <div className="hidden items-center justify-center text-[#8B867C] md:flex" aria-hidden="true">
          <ArrowRight className="h-4 w-4" />
        </div>

        {/* Node 3: Cloud AI (Firebase AI Logic + App Check) */}
        <div
          className={`flex flex-col justify-between rounded-xl border p-3 transition-colors duration-300 ease-editorial ${
            isCloudActive
              ? 'border-[#0369A1] bg-[#F0F9FF] ring-1 ring-[#0369A1]/25'
              : 'border-[#E5E0D6] bg-[#F7F5F0]/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14161B]">
              <Cloud
                className={`h-4 w-4 ${
                  cloudInfo.tone === 'sky' ? 'text-[#0369A1]' : 'text-[#4B505C]'
                }`}
                aria-hidden="true"
              />
              <span>3. Cloud AI (Firebase)</span>
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide ${
                props.isOnline
                  ? 'border-[#0369A1]/30 bg-[#E0F2FE] text-[#075985]'
                  : 'border-[#D97706]/30 bg-[#FEF3C7] text-[#92400E]'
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
          <p className="mt-1.5 text-xs text-[#4B505C]">{cloudInfo.label}</p>
          <p className="mt-1 flex items-center gap-1.5 text-[11px] text-[#5A5F6D]">
            <Lock className="h-3 w-3 text-[#059669]" aria-hidden="true" />
            <span>
              {formatAppCheckLabel(props.appCheckStatus)} · {props.cloudModelName}
            </span>
          </p>
        </div>
      </div>

      {/* Compact Bottom Telemetry & Live AI Setup Toggle */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E4DB] pt-2.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-3 text-[#5A5F6D]">
          <span aria-live="polite" className="inline-flex items-center gap-1.5 font-medium text-[#14161B]">
            <Activity className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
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
          <span className="hidden text-[#CFC9BC] sm:inline" aria-hidden="true">
            |
          </span>
          <span className="hidden text-[#5A5F6D] sm:inline">
            Remote Config: {props.remoteConfigStatus}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowSetupGuide((prev) => !prev)}
          aria-expanded={showSetupGuide}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D4CFC4] bg-[#F7F5F0] px-2.5 text-[11px] font-semibold text-[#075985] transition-colors duration-200 ease-editorial hover:bg-[#ECE8DF]"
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
        <div className="dossier-enter mt-3 grid grid-cols-1 gap-3 rounded-xl border border-[#DDD7CB] bg-[#F7F5F0] p-3.5 text-xs text-[#3F4450] md:grid-cols-2">
          <div>
            <p className="font-semibold text-[#065F46]">
              Enable Real On-Device AI (Chrome Gemini Nano 4 — $0)
            </p>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[11px] leading-relaxed text-[#4B505C]">
              <li>
                Open <code className="rounded bg-[#FFFFFF] px-1 py-0.5 text-[#14161B]">chrome://flags</code> in Chrome Desktop (v139+).
              </li>
              <li>
                Enable <strong>ALL 3 flags</strong>: <strong>Gemma 4 for Built-in AI</strong> (
                <code className="rounded bg-[#FFFFFF] px-1 py-0.5 text-[#14161B]">#gemma4-for-built-in-ai</code>),{' '}
                <code className="rounded bg-[#FFFFFF] px-1 py-0.5 text-[#14161B]">#prompt-api-for-gemini-nano-multimodal-input</code> (or{' '}
                <code className="rounded bg-[#FFFFFF] px-1 py-0.5 text-[#14161B]">#prompt-api-for-gemini-nano</code>), and set{' '}
                <code className="rounded bg-[#FFFFFF] px-1 py-0.5 text-[#14161B]">#optimization-guide-on-device-model</code> to{' '}
                <strong>Enabled BypassPerfRequirement</strong> — then relaunch Chrome.
              </li>
              <li>
                Check <code className="rounded bg-[#FFFFFF] px-1 py-0.5 text-[#14161B]">chrome://on-device-internals</code> (needs ~22 GB free disk), then click{' '}
                <strong>Download / Scan Locally</strong> here.
              </li>
            </ol>
          </div>
          <div>
            <p className="font-semibold text-[#075985]">
              Enable Real Cloud Deep Audit (Firebase Spark Free — $0)
            </p>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[11px] leading-relaxed text-[#4B505C]">
              <li>
                Copy <code className="rounded bg-[#FFFFFF] px-1 py-0.5 text-[#14161B]">.env.example</code> →{' '}
                <code className="rounded bg-[#FFFFFF] px-1 py-0.5 text-[#14161B]">.env</code> and paste your free Firebase
                Spark web config (no credit card required).
              </li>
              <li>
                Enable Firebase AI Logic (Gemini Developer API) + App Check debug token in Firebase
                Console.
              </li>
              <li>
                Click <strong>Approve &amp; Run Cloud Deep Audit</strong> to receive
                structured Gemini risk scoring &amp; negotiation counter-proposals.
              </li>
            </ol>
          </div>
        </div>
      )}
    </section>
  );
}
