import {
  Activity,
  Cloud,
  Cpu,
  Download,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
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
  readonly appCheckStatus: AppCheckStatus;
  readonly remoteConfigStatus: RemoteConfigStatus;
  readonly cloudModelName: string;
  readonly nanoState: NanoAvailabilityState;
  readonly nanoDownloadPct: number | null;
  readonly isInitializingNano: boolean;
  readonly onInitializeNano: () => void;
  readonly tokenBudget: TokenBudgetEstimate;
}

function getSourceBadge(source: VaultInferenceSource | null): {
  readonly label: string;
  readonly borderClass: string;
  readonly icon: 'device' | 'cloud' | 'lock';
} {
  if (source === 'on_device') {
    return {
      label: 'AI-Generated · ON_DEVICE',
      borderClass: 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200',
      icon: 'device',
    };
  }
  if (source === 'in_cloud') {
    return {
      label: 'AI-Generated · IN_CLOUD',
      borderClass: 'border-sky-400/60 bg-sky-500/15 text-sky-200 border-dashed',
      icon: 'cloud',
    };
  }
  if (source === 'local_deterministic_only') {
    return {
      label: 'LOCAL_DETERMINISTIC_ONLY',
      borderClass: 'border-amber-400/60 bg-amber-500/15 text-amber-200 border-dotted',
      icon: 'lock',
    };
  }
  return {
    label: 'STANDBY · READY FOR LOCAL SCAN',
    borderClass: 'border-slate-600 bg-slate-800/70 text-slate-300',
    icon: 'lock',
  };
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

function formatNanoLabel(state: NanoAvailabilityState, downloadPct: number | null): string {
  if (downloadPct !== null && state === 'downloading') {
    return `Gemini Nano: Downloading ${downloadPct}%`;
  }
  switch (state) {
    case 'available':
      return 'Gemini Nano: Ready';
    case 'downloadable':
      return 'Gemini Nano: Downloadable';
    case 'downloading':
      return 'Gemini Nano: Downloading...';
    case 'unavailable':
      return 'Gemini Nano: Unavailable';
    case 'unsupported_browser':
      return 'Nano: Chrome 139+ Needed';
  }
}

export function TelemetryHud(props: TelemetryHudProps): React.JSX.Element {
  const badge = getSourceBadge(props.inferenceSource);
  const canWarmNano =
    (props.nanoState === 'downloadable' || props.nanoState === 'available') &&
    !props.isInitializingNano;

  return (
    <section
      aria-label="Live Hybrid Inference Telemetry HUD"
      className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Network Status */}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
              props.isOnline
                ? 'border-sky-500/40 bg-sky-500/10 text-sky-200'
                : 'border-amber-400/70 bg-amber-500/15 text-amber-100'
            }`}
          >
            {props.isOnline ? (
              <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{props.isOnline ? 'Online' : 'Offline (Air-Gapped)'}</span>
          </span>

          {/* Active Inference Source */}
          <span
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${badge.borderClass}`}
          >
            {badge.icon === 'device' && <Cpu className="h-3.5 w-3.5" aria-hidden="true" />}
            {badge.icon === 'cloud' && <Cloud className="h-3.5 w-3.5" aria-hidden="true" />}
            {badge.icon === 'lock' && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>{badge.label}</span>
          </span>

          {/* 0B PII & Image Leak Counter */}
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
              props.rawPiiSentBytes === 0
                ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/70 bg-rose-500/20 text-rose-100'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Raw PII Sent: {props.rawPiiSentBytes} B · Image Sent: {props.imageBytesSentToCloud} B
            </span>
          </span>

          {/* Latency */}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-950/70 px-2.5 py-1 text-xs font-medium text-slate-300">
            <Activity className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <span>{props.latencyMs !== null ? `${props.latencyMs} ms` : 'Latency: —'}</span>
          </span>
        </div>

        {/* Right side: Firebase App Check + Remote Config + Nano Warmup */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/80 px-2.5 py-1 text-xs text-slate-300">
            <Lock className="h-3 w-3 text-emerald-400" aria-hidden="true" />
            <span>{formatAppCheckLabel(props.appCheckStatus)}</span>
          </span>

          <span
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/80 px-2.5 py-1 text-xs text-slate-300"
            title={`Cloud model configured via Remote Config: ${props.cloudModelName}`}
          >
            <SlidersHorizontal className="h-3 w-3 text-sky-400" aria-hidden="true" />
            <span>
              Remote Config: {props.remoteConfigStatus} ({props.cloudModelName})
            </span>
          </span>

          <span className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/80 px-2.5 py-1 text-xs text-slate-200">
            <Cpu className="h-3 w-3 text-emerald-300" aria-hidden="true" />
            <span>{formatNanoLabel(props.nanoState, props.nanoDownloadPct)}</span>
          </span>

          {canWarmNano && (
            <button
              type="button"
              onClick={props.onInitializeNano}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/60 bg-emerald-500/15 px-2.5 py-1 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {props.nanoState === 'available' ? 'Verify Nano' : 'Download Nano'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Token Budget Meter */}
      <div className="mt-2.5 flex items-center gap-3">
        <span className="text-[11px] font-medium text-slate-400">
          On-Device Token Budget ({props.tokenBudget.estimatedTokens.toLocaleString()} /{' '}
          {props.tokenBudget.limitTokens.toLocaleString()} max)
        </span>
        <div
          className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800"
          role="progressbar"
          aria-valuenow={props.tokenBudget.utilizationPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="On-device token budget utilization"
        >
          <div
            className={`h-full transition-all ${
              props.tokenBudget.exceedsOnDeviceLimit
                ? 'bg-amber-400'
                : 'bg-emerald-400'
            }`}
            style={{ width: `${props.tokenBudget.utilizationPct}%` }}
          />
        </div>
        {props.tokenBudget.exceedsOnDeviceLimit && (
          <span className="text-[11px] font-semibold text-amber-300">
            Exceeds Nano cap — safe truncation active
          </span>
        )}
      </div>
    </section>
  );
}
