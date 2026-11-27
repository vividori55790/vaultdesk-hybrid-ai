import { useEffect, useRef } from 'react';
import { ArrowRight, FileCheck2, ShieldAlert, Trash2, X } from 'lucide-react';
import { HONEST_BOUNDARY_NOTICE, NON_ADVICE_DISCLAIMER } from '../lib/schemas';

export interface ComplianceModalProps {
  readonly isOpen: boolean;
  readonly mode?: 'info' | 'consent_gate';
  readonly onClose: () => void;
  readonly onAccept?: () => void;
  readonly onWipeSession: () => void;
}

export function ComplianceModal(props: ComplianceModalProps): React.JSX.Element | null {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const acceptBtnRef = useRef<HTMLButtonElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const isConsentGate = props.mode === 'consent_gate';

  useEffect(() => {
    if (!props.isOpen) return;
    if (scrollBodyRef.current !== null) {
      scrollBodyRef.current.scrollTop = 0;
    }
    if (isConsentGate) {
      acceptBtnRef.current?.focus({ preventScroll: true });
    } else {
      closeBtnRef.current?.focus({ preventScroll: true });
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        props.onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [props.isOpen, props.onClose, isConsentGate]);

  if (!props.isOpen) {
    return null;
  }

  return (
    <div
      className="dossier-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#14161B]/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compliance-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          props.onClose();
        }
      }}
    >
      <div className="dossier-modal-panel flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#DDD7CB] bg-[#FFFFFF] text-[#14161B] shadow-2xl">
        {/* Sticky Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E8E4DB] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <FileCheck2 className="h-5 w-5 text-[#059669]" aria-hidden="true" />
            <h2
              id="compliance-modal-title"
              className="font-editorial text-lg font-semibold text-[#14161B]"
            >
              Privacy Notice, AI Transparency &amp; Governance
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={props.onClose}
            aria-label="Close privacy and AI notice modal"
            className="rounded-lg border border-[#D4CFC4] bg-[#F7F5F0] p-1.5 text-[#3F4450] transition-colors duration-200 ease-editorial hover:bg-[#ECE8DF] hover:text-[#14161B]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Dedicated Top-Aligned Scrollable Notice Body */}
        <div
          ref={scrollBodyRef}
          className="flex-1 space-y-3.5 overflow-y-auto px-6 py-4 text-sm leading-relaxed text-[#3F4450]"
        >
          <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3.5">
            <h3 className="font-semibold text-[#065F46]">
              1. Ephemeral In-Memory Processing (Zero Server Storage)
            </h3>
            <p className="mt-1 text-xs text-[#14161B]">
              VaultDesk stores zero document text, uploaded images, or redaction maps on any backend
              database or browser localStorage/IndexedDB. All session state stays strictly in volatile
              memory and is discarded when you click <strong>Wipe Session</strong> or close the tab.
            </p>
          </div>

          <div className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-3.5">
            <h3 className="font-semibold text-[#075985]">
              2. AI Transparency Notice (Korea AI Basic Act Art. 31 &amp; EU AI Act Art. 50)
            </h3>
            <p className="mt-1 text-xs text-[#14161B]">
              VaultDesk uses generative AI models: Chrome Built-in AI (Gemini Nano) for optional on-device
              triage and Firebase AI Logic (Google AI Gemini Developer API) for explicit user-approved
              cloud escalation. Every output displays an <code className="rounded bg-[#FFFFFF] px-1">AI-Generated</code> source badge (
              <code className="rounded bg-[#FFFFFF] px-1">on_device</code> vs <code className="rounded bg-[#FFFFFF] px-1">in_cloud</code> vs <code className="rounded bg-[#FFFFFF] px-1">local_deterministic_only</code>)
              and embeds machine-readable provenance metadata in exported audit reports. Under
              Google&apos;s Unpaid Gemini API Terms (free tier outside EEA/UK/CH), escalated cloud
              inputs may be reviewed or used to improve Google products—never escalate unredacted
              personal data.
            </p>
            <p className="mt-2 text-xs text-[#3F4450]">
              <strong>AI-Assisted Development Disclosure:</strong> This application&apos;s code,
              tests, and documentation were built with AI coding assistance (Google Antigravity /
              Gemini) and reviewed and verified by the author.
            </p>
          </div>

          <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5">
            <div className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
              <div>
                <h3 className="font-semibold text-[#92400E]">
                  3. Honest Boundaries &amp; Non-Advice Disclaimer
                </h3>
                <p className="mt-1 text-xs text-[#14161B]">{HONEST_BOUNDARY_NOTICE}</p>
                <p className="mt-1.5 text-xs text-[#3F4450]">
                  <strong>On-Device Language Support:</strong> Supported languages vary depending on
                  your browser&apos;s installed local LLM (e.g., Chrome Gemini Nano vs. Gemma 4).
                  For broader multilingual accuracy, review masked text in Step 2 and run Cloud Deep
                  Audit.
                </p>
                <p className="mt-2 text-xs font-semibold text-[#92400E]">{NON_ADVICE_DISCLAIMER}</p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#E2DDD3] bg-[#F7F5F0] p-3.5 text-xs text-[#4B505C]">
            <p>
              <strong>Open-Source License:</strong> Apache-2.0 (see repository root{' '}
              <code className="rounded bg-[#FFFFFF] px-1 text-[#14161B]">LICENSE</code> and{' '}
              <code className="rounded bg-[#FFFFFF] px-1 text-[#14161B]">PRIVACY.md</code>). Independent open-source hackathon
              project; not officially endorsed by Google or Firebase.
            </p>
            <p className="mt-2 font-medium text-[#14161B]">
              By continuing to use VaultDesk, you acknowledge and agree to this Privacy Notice, AI
              Transparency disclosure, and Non-Advice terms.
            </p>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#E8E4DB] bg-[#FAF9F6] px-6 py-4">
          {isConsentGate ? (
            <>
              <button
                type="button"
                onClick={props.onClose}
                className="inline-flex h-10 items-center rounded-xl border border-[#D4CFC4] bg-[#F7F5F0] px-4 text-xs font-semibold text-[#3F4450] transition-colors duration-200 ease-editorial hover:bg-[#ECE8DF] hover:text-[#14161B]"
              >
                Cancel
              </button>
              <button
                ref={acceptBtnRef}
                type="button"
                onClick={() => props.onAccept?.()}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#047857] px-5 text-xs font-semibold text-[#FFFFFF] shadow-sm transition-colors duration-200 ease-editorial hover:bg-[#065F46]"
              >
                <span>Agree &amp; Continue</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  props.onWipeSession();
                  props.onClose();
                }}
                className="inline-flex h-9 items-center gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 text-xs font-semibold text-[#9F1239] transition-colors duration-200 ease-editorial hover:bg-[#FFE4E6]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Wipe Session Memory Now
              </button>

              <button
                type="button"
                onClick={props.onClose}
                className="inline-flex h-9 items-center rounded-xl bg-[#047857] px-4 text-xs font-semibold text-[#FFFFFF] transition-colors duration-200 ease-editorial hover:bg-[#065F46]"
              >
                Understood &amp; Close
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
