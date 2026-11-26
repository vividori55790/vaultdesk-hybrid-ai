import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  Cpu,
  FileImage,
  FileText,
  Loader2,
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
      className="flex h-full flex-col rounded-2xl border border-white/10 bg-[#11141c] p-4 shadow-xl"
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-500/20 text-xs font-bold text-emerald-300">
            1
          </span>
          <h2 id="pane-input-heading" className="text-sm font-semibold text-white">
            Document
          </h2>
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-white/10"
        >
          <Upload className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          Upload File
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

      {/* Compact Sample Switcher */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {SYNTHETIC_SAMPLES.map((sample) => {
          const isSelected = props.activeSampleId === sample.id;
          return (
            <button
              key={sample.id}
              type="button"
              onClick={() => props.onLoadSample(sample)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                isSelected
                  ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
                  : 'border-white/10 bg-[#0b0d13] text-slate-300 hover:border-white/20 hover:text-white'
              }`}
            >
              <FileText className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              {sample.label}
            </button>
          );
        })}

        <button
          type="button"
          onClick={props.onLoadSampleReceiptPng}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0b0d13] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-sky-400/60 hover:text-white"
        >
          <FileImage className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
          Receipt PNG
        </button>
      </div>

      {/* Attached Local Image Card */}
      {props.imageArtifact !== null && (
        <div className="mt-3 flex items-center justify-between gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src={`data:${props.imageArtifact.mimeType};base64,${props.imageArtifact.base64Data}`}
              alt={`Local preview of ${props.imageArtifact.name} (0 B sent to cloud)`}
              className="h-11 w-14 shrink-0 rounded-lg border border-sky-400/30 bg-[#090b10] object-cover"
            />
            <div className="min-w-0">
              <p className="truncate font-semibold text-sky-100">{props.imageArtifact.name}</p>
              <p className="text-[11px] text-sky-200/80">
                {(props.imageArtifact.sizeBytes / 1024).toFixed(1)} KB · Held locally (0 B sent to
                cloud)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={props.onRemoveImage}
            aria-label="Remove attached image"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-400/30 bg-[#090b10]/70 px-2 py-1 text-[11px] font-medium text-sky-100 hover:bg-[#090b10]"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Document Textarea + Drag Drop Target */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className="mt-3 flex flex-1 flex-col"
      >
        <label htmlFor="sensitive-doc-input" className="sr-only">
          Document Text
        </label>
        <textarea
          id="sensitive-doc-input"
          value={props.rawText}
          onChange={(e) => props.onChangeRawText(e.target.value)}
          rows={13}
          placeholder="Paste text here, or drop a .txt / .md / .png / .jpg file…"
          className={`w-full flex-1 resize-y rounded-xl border bg-[#090b10] p-3.5 font-mono text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 transition focus:border-emerald-400 ${
            isDragging ? 'border-emerald-400 ring-2 ring-emerald-500/30' : 'border-white/10'
          }`}
        />
      </div>

      {/* Primary Local Scan CTA */}
      <div className="mt-3 space-y-2.5 border-t border-white/10 pt-3">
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
                <span>Scanning Locally…</span>
              </>
            ) : (
              <>
                <Cpu className="h-4 w-4" aria-hidden="true" />
                <span>Run Local Redact &amp; Triage</span>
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

        <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-400">
          <input
            type="checkbox"
            checked={props.allowCloudFallback}
            onChange={(e) => props.onToggleCloudFallback(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-600 bg-[#090b10] text-emerald-500"
          />
          <span>Allow masked text fallback to Cloud if Chrome Nano is unavailable</span>
        </label>
      </div>
    </section>
  );
}
