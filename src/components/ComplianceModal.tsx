import { useEffect, useRef } from 'react';
import { ArrowRight, FileLock2, Trash2, X } from 'lucide-react';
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
      className="dossier-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-[#14161B]/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compliance-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          props.onClose();
        }
      }}
    >
      <div className="dossier-modal-panel flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#D4CFC4] bg-[#FAF9F6] text-[#14161B] shadow-[0_28px_72px_rgba(20,22,27,0.28)]">
        {/* Archival Editorial Charter Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E2DDD3] bg-[#F7F5F0] px-7 py-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#047857]">
              <FileLock2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>VaultDesk · Privacy &amp; AI Charter</span>
            </div>
            <h2
              id="compliance-modal-title"
              className="font-editorial text-xl font-semibold tracking-tight text-[#14161B] sm:text-2xl"
            >
              Privacy Notice, AI Transparency &amp; Governance
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={props.onClose}
            aria-label="Close privacy and AI notice modal"
            className="rounded-lg border border-[#D4CFC4] bg-[#FFFFFF] p-1.5 text-[#3F4450] transition-colors duration-200 ease-editorial hover:border-[#14161B]/40 hover:text-[#14161B]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Dedicated Top-Aligned Editorial Clauses (Zero Rainbow Pastel Boxes!) */}
        <div
          ref={scrollBodyRef}
          className="flex-1 divide-y divide-[#E8E4DB] overflow-y-auto bg-[#FFFFFF] px-7 py-2 text-[13px] leading-relaxed text-[#3F4450]"
        >
          {/* Clause 01 */}
          <section className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-[56px_1fr]">
            <span className="font-mono text-xs font-bold tracking-wider text-[#059669]">01</span>
            <div>
              <h3 className="font-editorial text-base font-semibold text-[#14161B]">
                Ephemeral In-Memory Processing
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#4B505C]">
                VaultDesk stores zero document text, uploaded images, or redaction maps on any
                backend database or browser <code>localStorage</code>/<code>IndexedDB</code>. All
                session state remains strictly in volatile memory and is permanently discarded when
                you click <strong className="text-[#14161B]">Wipe Session</strong> or close the tab.
              </p>
            </div>
          </section>

          {/* Clause 02 */}
          <section className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-[56px_1fr]">
            <span className="font-mono text-xs font-bold tracking-wider text-[#059669]">02</span>
            <div className="space-y-2">
              <h3 className="font-editorial text-base font-semibold text-[#14161B]">
                AI Transparency Notice
                <span className="ml-2 font-mono text-[10px] font-medium uppercase tracking-wider text-[#6B707D]">
                  Korea AI Basic Act Art. 31 · EU AI Act Art. 50
                </span>
              </h3>
              <p className="text-xs leading-relaxed text-[#4B505C]">
                VaultDesk routes between two distinct inference boundaries: local{' '}
                <strong className="text-[#14161B]">Chrome Built-in AI</strong> (on-device GPU, 0 B
                network) and optional{' '}
                <strong className="text-[#14161B]">Firebase AI Logic</strong> (Google AI Gemini
                Developer API, gated behind Step 2 Firewall approval). Every output carries an{' '}
                <code className="rounded bg-[#F7F5F0] px-1 text-[#14161B]">AI-Generated</code>{' '}
                source badge (<code className="rounded bg-[#F7F5F0] px-1">on_device</code> /{' '}
                <code className="rounded bg-[#F7F5F0] px-1">in_cloud</code> /{' '}
                <code className="rounded bg-[#F7F5F0] px-1">local_deterministic_only</code>) and
                machine-readable provenance metadata in exported reports.
              </p>
              <p className="text-xs leading-relaxed text-[#4B505C]">
                Under Google&apos;s Unpaid Gemini API Terms (free tier outside EEA/UK/CH), escalated
                cloud prompts may be reviewed or used to improve Google products — never approve
                unredacted personal data for cloud escalation.
              </p>
              <p className="border-l-2 border-[#D4CFC4] pl-3 text-[11px] text-[#5A5F6D]">
                <strong className="text-[#3F4450]">AI-Assisted Development Disclosure:</strong> This
                application&apos;s code, tests, and documentation were built with AI coding
                assistance (Google Antigravity / Gemini) and reviewed and verified by the author.
              </p>
            </div>
          </section>

          {/* Clause 03 */}
          <section className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-[56px_1fr]">
            <span className="font-mono text-xs font-bold tracking-wider text-[#059669]">03</span>
            <div className="space-y-2">
              <h3 className="font-editorial text-base font-semibold text-[#14161B]">
                Honest Boundaries, Language Support &amp; Non-Advice Disclaimer
              </h3>
              <p className="text-xs leading-relaxed text-[#4B505C]">{HONEST_BOUNDARY_NOTICE}</p>
              <p className="text-xs leading-relaxed text-[#4B505C]">
                <strong className="text-[#14161B]">On-Device Language Support:</strong> Supported
                languages vary depending on your browser&apos;s installed local LLM (e.g., Chrome
                Gemini Nano vs. Gemma 4). For broader multilingual accuracy, review masked text in
                Step 2 and run Cloud Deep Audit.
              </p>
              <p className="border-l-2 border-[#B45309] bg-[#FAF9F6] px-3 py-2 text-xs font-semibold text-[#92400E]">
                {NON_ADVICE_DISCLAIMER}
              </p>
            </div>
          </section>

          {/* Clause 04 */}
          <section className="grid grid-cols-1 gap-2 py-5 sm:grid-cols-[56px_1fr]">
            <span className="font-mono text-xs font-bold tracking-wider text-[#059669]">04</span>
            <div className="space-y-2 text-xs text-[#4B505C]">
              <h3 className="font-editorial text-base font-semibold text-[#14161B]">
                Governance &amp; Open-Source License
              </h3>
              <p>
                Licensed under <strong className="text-[#14161B]">Apache-2.0</strong> (see
                repository root <code className="rounded bg-[#F7F5F0] px-1">LICENSE</code> and{' '}
                <code className="rounded bg-[#F7F5F0] px-1">PRIVACY.md</code>). Independent
                open-source hackathon project; not officially endorsed by Google or Firebase.
              </p>
              <p className="pt-1 font-medium text-[#14161B]">
                By continuing to use VaultDesk, you acknowledge and agree to this Privacy Notice, AI
                Transparency disclosure, and Non-Advice terms.
              </p>
            </div>
          </section>
        </div>

        {/* Sticky Archival Footer */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#E2DDD3] bg-[#F7F5F0] px-7 py-4">
          {isConsentGate ? (
            <>
              <button
                type="button"
                onClick={props.onClose}
                className="inline-flex h-10 items-center rounded-xl border border-[#D4CFC4] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#3F4450] transition-colors duration-200 ease-editorial hover:border-[#14161B]/40 hover:text-[#14161B]"
              >
                Cancel
              </button>
              <button
                ref={acceptBtnRef}
                type="button"
                onClick={() => props.onAccept?.()}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#14161B] px-5 text-xs font-semibold text-[#FFFFFF] shadow-sm transition-colors duration-200 ease-editorial hover:bg-[#047857]"
              >
                <span>Agree &amp; Continue</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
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
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Wipe Session Memory Now
              </button>

              <button
                type="button"
                onClick={props.onClose}
                className="inline-flex h-9 items-center rounded-xl bg-[#14161B] px-4 text-xs font-semibold text-[#FFFFFF] transition-colors duration-200 ease-editorial hover:bg-[#047857]"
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
