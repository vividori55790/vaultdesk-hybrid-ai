import { useEffect, useRef } from 'react';
import { FileCheck2, ShieldAlert, Trash2, X } from 'lucide-react';
import { HONEST_BOUNDARY_NOTICE, NON_ADVICE_DISCLAIMER } from '../lib/schemas';

export interface ComplianceModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onWipeSession: () => void;
}

export function ComplianceModal(props: ComplianceModalProps): React.JSX.Element | null {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!props.isOpen) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        props.onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [props.isOpen, props.onClose]);

  if (!props.isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compliance-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          props.onClose();
        }
      }}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <FileCheck2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            <h2 id="compliance-modal-title" className="text-lg font-semibold text-white">
              Privacy Notice, AI Transparency &amp; Governance
            </h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={props.onClose}
            aria-label="Close privacy and AI notice modal"
            className="rounded-lg border border-slate-700 p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-sm leading-relaxed text-slate-300">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
            <h3 className="font-semibold text-emerald-200">
              1. Ephemeral In-Memory Processing (Zero Server Storage)
            </h3>
            <p className="mt-1 text-xs text-slate-200">
              VaultDesk stores zero document text, uploaded images, or redaction maps on any backend
              database or browser localStorage/IndexedDB. All session state stays strictly in volatile
              memory and is discarded when you click <strong>Wipe Session</strong> or close the tab.
            </p>
          </div>

          <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3.5">
            <h3 className="font-semibold text-sky-200">
              2. AI Transparency Notice (Korea AI Basic Act Art. 31 &amp; EU AI Act Art. 50)
            </h3>
            <p className="mt-1 text-xs text-slate-200">
              VaultDesk uses generative AI models: Chrome Built-in AI (Gemini Nano) for optional on-device
              triage and Firebase AI Logic (Google AI Gemini Developer API) for explicit user-approved
              cloud escalation. Every output displays an <code>AI-Generated</code> source badge (
              <code>on_device</code> vs <code>in_cloud</code> vs <code>local_deterministic_only</code>)
              and embeds machine-readable provenance metadata in exported audit reports. Under
              Google&apos;s Unpaid Gemini API Terms (free tier outside EEA/UK/CH), escalated cloud
              inputs may be reviewed or used to improve Google products—never escalate unredacted
              personal data.
            </p>
            <p className="mt-2 text-xs text-slate-300">
              <strong>AI-Assisted Development Disclosure:</strong> This application&apos;s code,
              tests, and documentation were built with AI coding assistance (Google Antigravity /
              Gemini) and reviewed and verified by the author.
            </p>
          </div>

          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5">
            <div className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <div>
                <h3 className="font-semibold text-amber-200">
                  3. Honest Boundaries &amp; Non-Advice Disclaimer
                </h3>
                <p className="mt-1 text-xs text-slate-200">{HONEST_BOUNDARY_NOTICE}</p>
                <p className="mt-2 text-xs font-semibold text-amber-100">{NON_ADVICE_DISCLAIMER}</p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-3.5 text-xs text-slate-300">
            <p>
              <strong>Open-Source License:</strong> Apache-2.0 (see repository root{' '}
              <code>LICENSE</code> and <code>PRIVACY.md</code>). Independent open-source hackathon
              project; not officially endorsed by Google or Firebase.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
          <button
            type="button"
            onClick={() => {
              props.onWipeSession();
              props.onClose();
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-500/50 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Wipe Session Memory Now
          </button>

          <button
            type="button"
            onClick={props.onClose}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            Understood &amp; Close
          </button>
        </div>
      </div>
    </div>
  );
}
