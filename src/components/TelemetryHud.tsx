import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  Cpu,
  Download,
  ExternalLink,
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

const CHROME_FLAG_SHORTCUTS: ReadonlyArray<{
  readonly id: string;
  readonly label: string;
  readonly setting: string;
  readonly url: string;
}> = [
  {
    id: 'gemma4',
    label: 'Gemma 4 for Built-in AI',
    setting: 'Enabled',
    url: 'chrome://flags/#gemma4-for-built-in-ai',
  },
  {
    id: 'prompt-api',
    label: 'Prompt API Multimodal Input',
    setting: 'Enabled',
    url: 'chrome://flags/#prompt-api-for-gemini-nano-multimodal-input',
  },
  {
    id: 'components',
    label: 'Optimization Guide Component',
    setting: 'Click "Check for update"',
    url: 'chrome://components',
  },
  {
    id: 'internals',
    label: 'On-Device Internals',
    setting: 'Check Model Status / Broker',
    url: 'chrome://on-device-internals',
  },
];

export function TelemetryHud(props: TelemetryHudProps): React.JSX.Element {
  const [showSetupGuide, setShowSetupGuide] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyShortcut = (id: string, value: string): void => {
    void (async () => {
      try {
        await navigator.clipboard.writeText(value);
        setCopiedId(id);
        setTimeout(() => {
          setCopiedId((prev) => (prev === id ? null : prev));
        }, 2200);
      } catch (caught: unknown) {
        console.info(
          '[VaultDesk clipboard unavailable]',
          caught instanceof Error ? caught.message : 'copy skipped',
        );
      }
    })();
  };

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

  const isFirewallActive =
    props.redactionCount > 0 || props.isRunningLocalTriage || props.isRunningCloudEscalation;
  const isLocalActive = props.isRunningLocalTriage || props.inferenceSource === 'on_device';
  const isCloudActive = props.isRunningCloudEscalation || props.inferenceSource === 'in_cloud';

  return (
    <section
      aria-label="Live Hybrid AI Pipeline Status"
      className="rounded-2xl border border-[#E2DDD3] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(20,22,27,0.04)]"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.09em] text-[#5A5F6D]">
          Engine Runtime Status · Under the Hood
        </span>
        <span className="text-[11px] text-[#5A5F6D]">
          Lit green/blue nodes show which engine is active right now
        </span>
      </div>

      {/* Visual 3-Engine Runtime Strip (Unnumbered so it never conflicts with Workflow Steps 1-3) */}
      <div className="grid grid-cols-1 items-stretch gap-2.5 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
        {/* Engine A: Local Privacy Firewall */}
        <div
          className={`flex flex-col justify-between rounded-xl border p-3 transition-all duration-300 ease-editorial ${
            isFirewallActive
              ? 'border-[#059669] bg-[#ECFDF5]/80 shadow-[0_4px_14px_rgba(5,150,105,0.10)] ring-2 ring-[#059669]/20'
              : 'border-[#E5E0D6] bg-[#F7F5F0]/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#14161B]">
              <span
                className={`h-2 w-2 rounded-full ${
                  isFirewallActive ? 'led-beacon bg-[#059669]' : 'bg-[#059669]/60'
                }`}
                aria-hidden="true"
              />
              <ShieldCheck className="h-4 w-4 text-[#059669]" aria-hidden="true" />
              <span>Local PII Firewall</span>
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide ${
                isFirewallActive
                  ? 'bg-[#059669] text-[#FFFFFF]'
                  : 'border border-[#059669]/30 bg-[#D1FAE5] text-[#065F46]'
              }`}
            >
              {isFirewallActive ? '● ACTIVE' : 'ALWAYS ON'}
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

        <div className="hidden items-center justify-center md:flex" aria-hidden="true">
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-full border transition-all duration-300 ${
              isLocalActive
                ? 'border-[#059669] bg-[#ECFDF5] text-[#059669]'
                : 'border-[#E5E0D6] bg-[#F7F5F0] text-[#8B867C]'
            }`}
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </div>

        {/* Node 2: On-Device AI (Chrome Gemini Nano) */}
        <div
          className={`flex flex-col justify-between rounded-xl border p-3 transition-all duration-300 ease-editorial ${
            isLocalActive
              ? 'border-[#059669] bg-[#ECFDF5]/85 shadow-[0_4px_16px_rgba(5,150,105,0.14)] ring-2 ring-[#059669]/25'
              : 'border-[#E5E0D6] bg-[#F7F5F0]/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#14161B]">
              <span
                className={`h-2 w-2 rounded-full ${
                  props.isRunningLocalTriage
                    ? 'led-beacon bg-[#059669]'
                    : isLocalActive
                      ? 'bg-[#059669]'
                      : props.nanoState === 'available'
                        ? 'bg-[#10B981]/60'
                        : 'bg-[#D97706]/70'
                }`}
                aria-hidden="true"
              />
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
              <span>On-Device AI (Nano 4)</span>
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide ${
                props.isRunningLocalTriage
                  ? 'bg-[#059669] text-[#FFFFFF]'
                  : isLocalActive
                    ? 'bg-[#065F46] text-[#FFFFFF]'
                    : nanoInfo.tone === 'emerald'
                      ? 'border border-[#059669]/30 bg-[#D1FAE5] text-[#065F46]'
                      : nanoInfo.tone === 'amber'
                        ? 'border border-[#D97706]/30 bg-[#FEF3C7] text-[#92400E]'
                        : 'border border-[#D4CFC4] bg-[#ECE8DF] text-[#3F4450]'
              }`}
            >
              {props.isRunningLocalTriage
                ? '● RUNNING'
                : isLocalActive
                  ? '● USED'
                  : props.nanoState === 'available'
                    ? 'LIVE'
                    : 'FALLBACK'}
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

        <div className="hidden items-center justify-center md:flex" aria-hidden="true">
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-full border transition-all duration-300 ${
              isCloudActive
                ? 'border-[#0284C7] bg-[#F0F9FF] text-[#0284C7]'
                : 'border-[#E5E0D6] bg-[#F7F5F0] text-[#8B867C]'
            }`}
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </div>

        {/* Node 3: Cloud AI (Firebase AI Logic + App Check) */}
        <div
          className={`flex flex-col justify-between rounded-xl border p-3 transition-all duration-300 ease-editorial ${
            isCloudActive
              ? 'border-[#0284C7] bg-[#F0F9FF] shadow-[0_4px_16px_rgba(2,132,199,0.14)] ring-2 ring-[#0284C7]/25'
              : 'border-[#E5E0D6] bg-[#F7F5F0]/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#14161B]">
              <span
                className={`h-2 w-2 rounded-full ${
                  props.isRunningCloudEscalation
                    ? 'led-beacon bg-[#0284C7]'
                    : isCloudActive
                      ? 'bg-[#0284C7]'
                      : props.isOnline
                        ? 'bg-[#0284C7]/50'
                        : 'bg-[#D97706]'
                }`}
                aria-hidden="true"
              />
              <Cloud
                className={`h-4 w-4 ${
                  cloudInfo.tone === 'sky' ? 'text-[#0369A1]' : 'text-[#4B505C]'
                }`}
                aria-hidden="true"
              />
              <span>Cloud AI (Firebase)</span>
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide ${
                props.isRunningCloudEscalation
                  ? 'bg-[#0284C7] text-[#FFFFFF]'
                  : isCloudActive
                    ? 'bg-[#075985] text-[#FFFFFF]'
                    : props.isOnline
                      ? 'border border-[#0369A1]/30 bg-[#E0F2FE] text-[#075985]'
                      : 'border border-[#D97706]/30 bg-[#FEF3C7] text-[#92400E]'
              }`}
            >
              {props.isRunningCloudEscalation ? (
                '● RUNNING'
              ) : isCloudActive ? (
                '● USED'
              ) : (
                <>
                  {props.isOnline ? (
                    <Wifi className="h-2.5 w-2.5" aria-hidden="true" />
                  ) : (
                    <WifiOff className="h-2.5 w-2.5" aria-hidden="true" />
                  )}
                  {props.isOnline ? 'ONLINE' : 'OFFLINE'}
                </>
              )}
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
        <div className="dossier-enter mt-3 grid grid-cols-1 gap-3.5 rounded-xl border border-[#DDD7CB] bg-[#F7F5F0] p-3.5 text-xs text-[#3F4450] md:grid-cols-2">
          {/* Column 1: On-Device Chrome AI with 1-Click Copy Deep Links */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-[#065F46]">
                On-Device AI (Chrome Gemini Nano 4 — $0)
              </p>
              <a
                href="https://developer.chrome.com/docs/ai/built-in"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#059669] underline-offset-2 hover:underline"
              >
                <span>Chrome AI Docs</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>

            <p className="text-[11px] leading-relaxed text-[#5A5F6D]">
              Chrome blocks direct <code>chrome://</code> links from web pages — click any button
              below to copy its exact URL, then paste into a new tab (<code>Ctrl+T</code> →{' '}
              <code>Ctrl+V</code>) and relaunch Chrome:
            </p>

            <div className="grid grid-cols-1 gap-1.5">
              {CHROME_FLAG_SHORTCUTS.map((item) => {
                const isCopied = copiedId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleCopyShortcut(item.id, item.url)}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors duration-200 ease-editorial ${
                      isCopied
                        ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46]'
                        : 'border-[#DDD7CB] bg-[#FFFFFF] text-[#14161B] hover:border-[#059669]/60 hover:bg-[#FAF9F6]'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="block truncate text-[11px] font-semibold">
                        {item.label}{' '}
                        <span className="font-normal text-[#5A5F6D]">→ {item.setting}</span>
                      </span>
                      <span className="block truncate font-mono text-[10px] text-[#6B707D]">
                        {item.url}
                      </span>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#E5E0D6] bg-[#F7F5F0] px-2 py-0.5 text-[10px] font-semibold">
                      {isCopied ? (
                        <>
                          <Check className="h-3 w-3 text-[#059669]" aria-hidden="true" />
                          <span>Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3 text-[#5A5F6D]" aria-hidden="true" />
                          <span>Copy URL</span>
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Column 2: Cloud AI with Direct Clickable Hyperlinks */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-[#075985]">
                Cloud Deep Audit (Firebase Spark Free — $0)
              </p>
              <a
                href="https://console.firebase.google.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-[#BAE6FD] bg-[#F0F9FF] px-2 py-0.5 text-[11px] font-semibold text-[#075985] transition-colors hover:bg-[#E0F2FE]"
              >
                <span>Open Firebase Console</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>

            {props.appCheckStatus === 'active_debug_dev' ||
            props.appCheckStatus === 'active_recaptcha' ? (
              <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-2.5 text-[11px] text-[#065F46]">
                <strong>Connected &amp; Ready:</strong> Firebase AI Logic + App Check are active.
                Review your masked document and click <strong>Approve &amp; Run Cloud Deep Audit</strong>.
              </div>
            ) : (
              <>
                <p className="text-[11px] leading-relaxed text-[#5A5F6D]">
                  Hosted deployments come pre-connected. For local self-hosting without a credit
                  card:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <a
                    href="https://console.firebase.google.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DDD7CB] bg-[#FFFFFF] px-2.5 py-1.5 text-[11px] font-semibold text-[#14161B] transition-colors hover:border-[#0284C7] hover:text-[#075985]"
                  >
                    <span>1. Create Free Spark Project</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                  <a
                    href="https://firebase.google.com/docs/ai-logic/get-started"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DDD7CB] bg-[#FFFFFF] px-2.5 py-1.5 text-[11px] font-semibold text-[#14161B] transition-colors hover:border-[#0284C7] hover:text-[#075985]"
                  >
                    <span>2. Enable AI Logic</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                  <a
                    href="https://firebase.google.com/docs/app-check"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DDD7CB] bg-[#FFFFFF] px-2.5 py-1.5 text-[11px] font-semibold text-[#14161B] transition-colors hover:border-[#0284C7] hover:text-[#075985]"
                  >
                    <span>3. App Check</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyShortcut('env-cmd', 'cp .env.example .env')}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#DDD7CB] bg-[#FFFFFF] px-2.5 py-1.5 font-mono text-[11px] text-[#14161B] transition-colors hover:border-[#0284C7]"
                >
                  <span>cp .env.example .env</span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-sans font-semibold text-[#075985]">
                    {copiedId === 'env-cmd' ? (
                      <>
                        <Check className="h-3 w-3 text-[#059669]" aria-hidden="true" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        Copy
                      </>
                    )}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
