import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  Cpu,
  FileImage,
  FileText,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  type ValidatedImageArtifact,
} from '../lib/schemas';
import { SYNTHETIC_SAMPLES, type SyntheticSampleDoc } from '../lib/samples';

export interface InputPaneProps {
  readonly rawText: string;
  readonly onChangeRawText: (text: string) => void;
  readonly onLoadSample: (sample: SyntheticSampleDoc) => void;
  readonly onLoadSampleReceiptPng: () => void;
  readonly onUploadFile: (file: File) => void;
  readonly imageArtifact: ValidatedImageArtifact | null;
  readonly onRemoveImage: () => void;
  readonly allowCloudFallback: boolean;
  readonly onToggleCloudFallback: (allowed: boolean) => void;
  readonly isRunningLocalTriage: boolean;
  readonly onRunLocalTriage: () => void;
  readonly onCancelInference: () => void;
  readonly activeSampleId: SyntheticSampleDoc['id'] | null;
}

export function InputPane(props: InputPaneProps): React.JSX.Element {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    if (file) {
      props.onUploadFile(file);
    }
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) {
      props.onUploadFile(file);
    }
  };

  return (
    <section
      aria-labelledby="pane-input-heading"
      className="flex h-full flex-col rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-500/20 text-xs font-bold text-emerald-300">
            1
          </span>
          <h2 id="pane-input-heading" className="text-sm font-semibold text-white">
            Sensitive Document Input
          </h2>
        </div>
        <span className="rounded-md border border-slate-700 bg-slate-950 px-2 py-0.5 text-[11px] font-medium text-slate-300">
          In-Memory Only
        </span>
      </div>

      {/* Synthetic Samples */}
      <div className="mt-3">
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
          1-Click Synthetic Demo Samples (Zero Real PII)
        </p>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          {SYNTHETIC_SAMPLES.map((sample) => {
            const isSelected = props.activeSampleId === sample.id;
            return (
              <button
                key={sample.id}
                type="button"
                onClick={() => props.onLoadSample(sample)}
                className={`flex flex-col items-start rounded-xl border px-2.5 py-2 text-left transition ${
                  isSelected
                    ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-100'
                    : 'border-slate-700/80 bg-slate-950/70 text-slate-200 hover:border-slate-600 hover:bg-slate-800/80'
                }`}
              >
                <span className="flex items-center gap-1 text-xs font-semibold">
                  <FileText className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  {sample.label}
                </span>
                <span className="mt-0.5 text-[10px] text-slate-400">{sample.badge}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={props.onLoadSampleReceiptPng}
            className="flex flex-col items-start rounded-xl border border-slate-700/80 bg-slate-950/70 px-2.5 py-2 text-left text-slate-200 transition hover:border-emerald-500/50 hover:bg-slate-800/80"
          >
            <span className="flex items-center gap-1 text-xs font-semibold">
              <FileImage className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              Receipt PNG
            </span>
            <span className="mt-0.5 text-[10px] text-slate-400">Multimodal Nano</span>
          </button>
        </div>
      </div>

      {/* File Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`mt-3 rounded-xl border border-dashed p-3 transition ${
          isDragging
            ? 'border-emerald-400 bg-emerald-500/10'
            : 'border-slate-700 bg-slate-950/50 hover:border-slate-600'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Upload className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>Drop `.txt`, `.md`, `.png`, or `.jpg` (magic-byte checked, max 4 MB)</span>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
          >
            Browse File
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept={`.txt,.md,${ALLOWED_IMAGE_MIME_TYPES.join(',')}`}
            onChange={handleFileChange}
            className="sr-only"
            aria-label="Upload text or PNG/JPEG document file"
          />
        </div>
      </div>

      {/* Attached Local Image Card */}
      {props.imageArtifact !== null && (
        <div className="mt-2.5 flex items-center justify-between gap-2.5 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src={`data:${props.imageArtifact.mimeType};base64,${props.imageArtifact.base64Data}`}
              alt={`Local preview of ${props.imageArtifact.name} (0 B sent to cloud)`}
              className="h-11 w-14 shrink-0 rounded-lg border border-sky-400/40 bg-slate-950 object-cover"
            />
            <div className="min-w-0">
              <p className="truncate font-semibold text-sky-100">{props.imageArtifact.name}</p>
              <p className="text-[11px] text-sky-200/80">
                {props.imageArtifact.mimeType} · {(props.imageArtifact.sizeBytes / 1024).toFixed(1)} KB ·
                Held locally (0 B sent to cloud)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={props.onRemoveImage}
            aria-label="Remove attached image"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-400/40 bg-slate-950/60 px-2 py-1 text-[11px] font-medium text-sky-100 hover:bg-slate-900"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            Remove
          </button>
        </div>
      )}

      {/* Document Textarea */}
      <div className="mt-3 flex flex-1 flex-col">
        <label htmlFor="sensitive-doc-input" className="text-xs font-medium text-slate-300">
          Document Text (processed locally by PII Firewall before any AI call)
        </label>
        <textarea
          id="sensitive-doc-input"
          value={props.rawText}
          onChange={(e) => props.onChangeRawText(e.target.value)}
          rows={11}
          placeholder="Paste a contract, clinic summary, or expense statement — or click a synthetic sample above..."
          className="mt-1.5 w-full flex-1 resize-y rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-emerald-400"
        />
      </div>

      {/* Consent Checkbox & Action */}
      <div className="mt-3 space-y-2.5 border-t border-slate-800 pt-3">
        <label className="flex cursor-pointer items-start gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={props.allowCloudFallback}
            onChange={(e) => props.onToggleCloudFallback(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-950 text-emerald-500 focus:ring-emerald-400"
          />
          <span>
            Allow <strong>sanitized text-only</strong> cloud fallback during Step 1 triage if Chrome
            Gemini Nano is unavailable (raw PII &amp; images are never sent).
          </span>
        </label>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={props.isRunningLocalTriage}
            onClick={props.onRunLocalTriage}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-md transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {props.isRunningLocalTriage ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Running Local Redact &amp; Triage...</span>
              </>
            ) : (
              <>
                <Cpu className="h-4 w-4" aria-hidden="true" />
                <span>Run Local Redact &amp; Triage (PREFER_ON_DEVICE)</span>
              </>
            )}
          </button>

          {props.isRunningLocalTriage && (
            <button
              type="button"
              onClick={props.onCancelInference}
              aria-label="Cancel running triage"
              className="inline-flex items-center gap-1 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3 py-2.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
            >
              <XCircle className="h-4 w-4" aria-hidden="true" />
              Cancel
            </button>
          )}
        </div>

        <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <Sparkles className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          <span>Works 100% offline with Chrome Gemini Nano or Deterministic Firewall.</span>
        </p>
      </div>
    </section>
  );
}
