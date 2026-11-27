import { ArrowRight, Cloud, Lock, ShieldCheck, ShieldOff } from 'lucide-react';

export interface PrivacyBoundaryIndicatorProps {
  readonly redactionCount: number;
  readonly rawPiiSentBytes: number;
  readonly imageBytesSentToCloud: 0;
  readonly isRunningLocalTriage: boolean;
  readonly isRunningCloudEscalation: boolean;
  readonly isOnline: boolean;
  readonly humanVerified?: boolean;
  readonly compact?: boolean;
}

export function PrivacyBoundaryIndicator(
  props: PrivacyBoundaryIndicatorProps,
): React.JSX.Element {
  const isScanning = props.isRunningLocalTriage || props.isRunningCloudEscalation;

  return (
    <div
      aria-label="Privacy Boundary Indicator"
      className={`rounded-xl border border-[#DDD7CB] bg-[#F7F5F0] ${
        props.compact ? 'p-3' : 'p-3.5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#3F4450]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
          <span>Browser Privacy Boundary</span>
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-[#059669]/30 bg-[#ECFDF5] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#065F46]">
          {props.rawPiiSentBytes} B Known PII · {props.imageBytesSentToCloud} B Image
        </span>
      </div>

      <div className="mt-2.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        {/* Browser Vault Perimeter */}
        <div
          className={`rounded-lg border px-2.5 py-2 transition-colors duration-300 ease-editorial ${
            props.isRunningLocalTriage
              ? 'border-[#059669] bg-[#FFFFFF]'
              : 'border-[#E2DDD3] bg-[#FFFFFF]'
          }`}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#14161B]">
            <Lock className="h-3 w-3 shrink-0 text-[#059669]" aria-hidden="true" />
            <span className="truncate">Browser Vault</span>
          </div>
          <p className="mt-0.5 text-[10px] text-[#4B505C]">
            {props.isRunningLocalTriage
              ? 'Scanning locally…'
              : `${props.redactionCount} raw item(s) held`}
          </p>
        </div>

        {/* Animated Shield Barrier */}
        <div className="relative flex flex-col items-center justify-center px-1">
          <div
            className={`flex h-8 w-8 items-center justify-center rounded-full border bg-[#FFFFFF] transition-colors duration-300 ease-editorial ${
              isScanning
                ? 'boundary-seal-pulse border-[#059669] text-[#047857]'
                : 'border-[#059669]/40 text-[#059669]'
            }`}
          >
            {props.rawPiiSentBytes === 0 ? (
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ShieldOff className="h-4 w-4 text-[#BE123C]" aria-hidden="true" />
            )}
          </div>
          {props.isRunningCloudEscalation && (
            <span
              aria-hidden="true"
              className="boundary-packet pointer-events-none absolute -right-2 top-2 rounded bg-[#18181B] px-1 py-0.5 font-mono text-[8px] font-semibold text-[#FAF8F5] shadow-sm"
            >
              [TOK]
            </span>
          )}
          <span className="mt-1 flex items-center gap-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#4B505C]">
            {props.isRunningCloudEscalation ? (
              <>
                <span>Tokens</span>
                <ArrowRight className="h-2.5 w-2.5 text-[#0369A1]" aria-hidden="true" />
              </>
            ) : props.isRunningLocalTriage ? (
              <span className="text-[#065F46]">Sealed</span>
            ) : props.humanVerified ? (
              <span className="text-[#065F46]">Reviewed</span>
            ) : (
              <span className="text-[#B45309]">Verify First</span>
            )}
          </span>
        </div>

        {/* Cloud Perimeter */}
        <div
          className={`rounded-lg border px-2.5 py-2 transition-colors duration-300 ease-editorial ${
            props.isRunningCloudEscalation
              ? 'border-[#0369A1] bg-[#FFFFFF]'
              : 'border-[#E2DDD3] bg-[#FFFFFF]'
          }`}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#14161B]">
            <Cloud
              className={`h-3 w-3 shrink-0 ${
                props.isOnline ? 'text-[#0369A1]' : 'text-[#6B7280]'
              }`}
              aria-hidden="true"
            />
            <span className="truncate">Cloud Boundary</span>
          </div>
          <p className="mt-0.5 text-[10px] text-[#4B505C]">
            {props.isRunningCloudEscalation
              ? 'Sanitized tokens only'
              : props.isOnline
                ? 'Tokens only on approval'
                : 'Offline (Air-Gapped)'}
          </p>
        </div>
      </div>
    </div>
  );
}
