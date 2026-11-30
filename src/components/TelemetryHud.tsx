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
      className="rounded-2xl border border-[#E2DDD3] bg-[#FFFFFF] px-4 py-2.5 shadow-[0_1px_2px_rgba(20,22,27,0.04)]"
    >
      {/* Ultra-Compact 1-Line Engine Status Bar (Fits comfortably in 1 viewport!) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          {/* Engine 1: Local PII Firewall */}
          <div
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 transition-all duration-300 ${
              isFirewallActive
                ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46] ring-1 ring-[#059669]/20'
                : 'border-[#E5E0D6] bg-[#F7F5F0] text-[#3F4450]'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isFirewallActive ? 'led-beacon bg-[#059669]' : 'bg-[#059669]/60'
              }`}
              aria-hidden="true"
            />
            <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
            <span className="font-semibold text-[#14161B]">Firewall</span>
            <span className="font-mono text-[10px] font-bold text-[#065F46]">
              {props.redactionCount > 0 ? `${props.redactionCount} masked` : 'ON'}
            </span>
          </div>

          <ArrowRight className="hidden h-3 w-3 text-[#9CA3AF] sm:block" aria-hidden="true" />

          {/* Engine 2: On-Device AI (Chrome Built-in AI: Gemini Nano / Gemma 4) */}
          <div
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 transition-all duration-300 ${
              isLocalActive
                ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46] ring-1 ring-[#059669]/25'
                : 'border-[#E5E0D6] bg-[#F7F5F0] text-[#3F4450]'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                props.isRunningLocalTriage
                  ? 'led-beacon bg-[#059669]'
                  : props.nanoState === 'available'
                    ? 'bg-[#059669]'
                    : 'bg-[#D97706]'
              }`}
              aria-hidden="true"
            />
            <Cpu
              className={`h-3.5 w-3.5 ${
                nanoInfo.tone === 'emerald'
                  ? 'text-[#059669]'
                  : nanoInfo.tone === 'amber'
                    ? 'text-[#B45309]'
                    : 'text-[#4B505C]'
              }`}
              aria-hidden="true"
            />
            <span className="font-semibold text-[#14161B]">On-Device AI</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                props.isRunningLocalTriage
                  ? 'bg-[#059669] text-[#FFFFFF]'
                  : props.nanoState === 'available'
                    ? 'bg-[#D1FAE5] text-[#065F46]'
                    : 'bg-[#FEF3C7] text-[#92400E]'
              }`}
            >
              {props.isRunningLocalTriage
                ? 'RUNNING'
                : props.nanoState === 'available'
                  ? 'LIVE'
                  : 'FALLBACK'}
            </span>
            {canWarmNano && (
              <button
                type="button"
                onClick={props.onInitializeNano}
                className="ml-0.5 inline-flex items-center gap-0.5 rounded border border-[#059669]/40 bg-[#FFFFFF] px-1.5 py-0.5 text-[10px] font-semibold text-[#065F46] hover:bg-[#ECFDF5]"
              >
                <Download className="h-2.5 w-2.5" aria-hidden="true" />
                {props.nanoState === 'available'
                  ? 'Verify'
                  : props.nanoState === 'downloadable'
                    ? 'Download'
                    : 'Check'}
              </button>
            )}
          </div>

          <ArrowRight className="hidden h-3 w-3 text-[#9CA3AF] sm:block" aria-hidden="true" />

          {/* Engine 3: Cloud AI (Firebase Spark) — Truthful Connection Status */}
          {(() => {
            const isCloudConnected =
              props.appCheckStatus === 'active_debug_dev' ||
              props.appCheckStatus === 'active_recaptcha';
            return (
              <div
                title={
                  isCloudConnected
                    ? `Firebase AI Logic connected (${props.cloudModelName})`
                    : 'Cloud AI not connected — add free Firebase Spark .env keys to enable'
                }
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 transition-all duration-300 ${
                  isCloudActive
                    ? 'border-[#0284C7] bg-[#F0F9FF] text-[#075985] ring-1 ring-[#0284C7]/25'
                    : 'border-[#E5E0D6] bg-[#F7F5F0] text-[#3F4450]'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    props.isRunningCloudEscalation
                      ? 'led-beacon bg-[#0284C7]'
                      : !props.isOnline
                        ? 'bg-[#D97706]'
                        : isCloudConnected
                          ? 'bg-[#0284C7]'
                          : 'bg-[#9CA3AF]'
                  }`}
                  aria-hidden="true"
                />
                <Cloud
                  className={`h-3.5 w-3.5 ${
                    cloudInfo.tone === 'sky' ? 'text-[#0369A1]' : 'text-[#6B707D]'
                  }`}
                  aria-hidden="true"
                />
                <span className="font-semibold text-[#14161B]">Cloud AI</span>
                <span
                  className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                    props.isRunningCloudEscalation
                      ? 'bg-[#0284C7] text-[#FFFFFF]'
                      : !props.isOnline
                        ? 'bg-[#FEF3C7] text-[#92400E]'
                        : isCloudConnected
                          ? 'bg-[#E0F2FE] text-[#075985]'
                          : 'bg-[#E8E4DB] text-[#5A5F6D]'
                  }`}
                >
                  {props.isRunningCloudEscalation ? (
                    'RUNNING'
                  ) : !props.isOnline ? (
                    <>
                      <WifiOff className="h-2.5 w-2.5" aria-hidden="true" />
                      OFFLINE
                    </>
                  ) : isCloudConnected ? (
                    <>
                      <Wifi className="h-2.5 w-2.5" aria-hidden="true" />
                      CONNECTED
                    </>
                  ) : (
                    'NOT CONNECTED'
                  )}
                </span>
              </div>
            );
          })()}
        </div>

        {/* Right Side: Compact Proof Metrics + Setup Toggle */}
        <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-[#5A5F6D]">
          <span className="font-mono font-semibold text-[#065F46]">
            Raw PII Sent: {props.rawPiiSentBytes} B · Image Sent: {props.imageBytesSentToCloud} B
          </span>
          <span className="hidden items-center gap-1 lg:inline-flex">
            <Lock className="h-3 w-3 text-[#059669]" aria-hidden="true" />
            <span>{formatAppCheckLabel(props.appCheckStatus)}</span>
          </span>
          {props.inferenceSource !== null && (
            <span aria-live="polite" className="hidden items-center gap-1 font-medium text-[#14161B] xl:inline-flex">
              <Activity className="h-3 w-3 text-[#059669]" aria-hidden="true" />
              <span>
                {props.inferenceSource.toUpperCase()}
                {props.latencyMs !== null ? ` (${props.latencyMs}ms)` : ''}
              </span>
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowSetupGuide((prev) => !prev)}
            aria-expanded={showSetupGuide}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#D4CFC4] bg-[#F7F5F0] px-2.5 text-[11px] font-semibold text-[#075985] transition-colors duration-200 ease-editorial hover:bg-[#ECE8DF]"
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
      </div>

      {showSetupGuide && (
        <div className="dossier-enter mt-3 grid grid-cols-1 gap-3.5 rounded-xl border border-[#DDD7CB] bg-[#F7F5F0] p-3.5 text-xs text-[#3F4450] md:grid-cols-2">
          {/* Column 1: On-Device Chrome AI with 1-Click Copy Deep Links */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-[#065F46]">
                On-Device AI (Chrome Built-in AI: Gemini Nano / Gemma 4 — $0)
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
              <code>Ctrl+V</code>) and relaunch Chrome. <em>Supported languages vary by installed
              on-device model (Gemini Nano vs. Gemma 4).</em>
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
