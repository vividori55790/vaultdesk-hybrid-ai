import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  ArrowRight,
  Check,
  Cpu,
  FileImage,
  FileText,
  Loader2,
  Lock,
  SlidersHorizontal,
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
  readonly onProceedToFirewall: () => void;
  readonly activeSampleId: SyntheticSampleDoc['id'] | null;
  readonly redactionCount: number;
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

  const hasContent = props.rawText.trim().length > 0 || props.imageArtifact !== null;

  return (
    <section
      aria-labelledby="pane-input-heading"
      className="flex h-full flex-col rounded-2xl border border-[#E2DDD3] bg-[#FFFFFF] p-4 shadow-[0_1px_3px_rgba(20,22,27,0.05)] sm:p-5"
    >
      {/* Clear Step Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E4DB] pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-md border border-[#059669]/30 bg-[#ECFDF5] text-xs font-bold text-[#065F46]">
            1
          </span>
          <div>
            <h2 id="pane-input-heading" className="text-sm font-bold tracking-tight text-[#14161B]">
              Add a Document
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#D4CFC4] bg-[#F7F5F0] px-3 text-xs font-semibold text-[#14161B] transition-colors duration-200 ease-editorial hover:border-[#059669]/50 hover:bg-[#ECE8DF]"
        >
          <Upload className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
          Upload File (.txt, .md, .png, .jpg)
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

      {/* Explicitly Labeled 1-Click Sample Bar */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11px] font-semibold text-[#5A5F6D]">Try a sample:</span>
        {SYNTHETIC_SAMPLES.map((sample) => {
          const isSelected = props.activeSampleId === sample.id;
          return (
            <button
              key={sample.id}
              type="button"
              onClick={() => props.onLoadSample(sample)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors duration-200 ease-editorial ${
                isSelected
                  ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46] shadow-2xs'
                  : 'border-[#E2DDD3] bg-[#F7F5F0] text-[#3F4450] hover:border-[#059669]/50 hover:bg-[#FAF9F6] hover:text-[#14161B]'
              }`}
            >
              {isSelected ? (
                <Check className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
              ) : (
                <FileText className="h-3.5 w-3.5 text-[#5A5F6D]" aria-hidden="true" />
              )}
              {sample.label}
            </button>
          );
        })}

        <button
          type="button"
          onClick={props.onLoadSampleReceiptPng}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2DDD3] bg-[#F7F5F0] px-2.5 text-xs font-medium text-[#3F4450] transition-colors duration-200 ease-editorial hover:border-[#0369A1]/50 hover:bg-[#F0F9FF] hover:text-[#14161B]"
        >
          <FileImage className="h-3.5 w-3.5 text-[#0369A1]" aria-hidden="true" />
          Receipt PNG
        </button>
      </div>

      {/* Attached Local Image Card */}
      {props.imageArtifact !== null && (
        <div className="dossier-enter mt-3 flex items-center justify-between gap-2.5 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-3 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src={`data:${props.imageArtifact.mimeType};base64,${props.imageArtifact.base64Data}`}
              alt={`Local preview of ${props.imageArtifact.name} (0 B sent to cloud)`}
              className="h-10 w-12 shrink-0 rounded-lg border border-[#7DD3FC] bg-[#FFFFFF] object-cover"
            />
            <div className="min-w-0">
              <p className="truncate font-semibold text-[#14161B]">{props.imageArtifact.name}</p>
              <p className="text-[11px] text-[#075985]">
                {(props.imageArtifact.sizeBytes / 1024).toFixed(1)} KB · Held locally (0 B sent to
                cloud)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={props.onRemoveImage}
            aria-label="Remove attached image"
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#BAE6FD] bg-[#FFFFFF] px-2.5 text-[11px] font-medium text-[#075985] transition-colors duration-200 ease-editorial hover:bg-[#E0F2FE]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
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
          rows={10}
          placeholder="Paste any contract, clinic note, or ledger text here — or drag & drop a .txt / .md / .png / .jpg file…"
          className={`w-full flex-1 resize-y rounded-xl border bg-[#FAFAF7] p-3.5 font-mono text-xs leading-relaxed text-[#14161B] placeholder:text-[#6B707D] transition-colors duration-200 ease-editorial focus:border-[#059669] focus:bg-[#FFFFFF] ${
            isDragging ? 'border-[#059669] ring-2 ring-[#059669]/25' : 'border-[#DDD7CB]'
          }`}
        />
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[#5A5F6D]">
          <span className="inline-flex items-center gap-1">
            <Lock className="h-3 w-3 text-[#059669]" aria-hidden="true" />
            <span>Stays in this browser tab · Private details are masked automatically.</span>
          </span>
          {hasContent && (
            <span className="font-mono font-semibold text-[#065F46]">
              {props.redactionCount} masked
            </span>
          )}
        </div>
      </div>

      {/* Crystal-Clear Primary Action Bar */}
      <div className="mt-3.5 space-y-2 border-t border-[#E8E4DB] pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!hasContent || props.isRunningLocalTriage}
            onClick={props.onRunLocalTriage}
            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-[#047857] px-4 text-xs font-semibold text-[#FFFFFF] shadow-sm transition-colors duration-200 ease-editorial hover:bg-[#065F46] disabled:cursor-not-allowed disabled:bg-[#E5E0D6] disabled:text-[#5A5F6D] disabled:shadow-none"
          >
            {props.isRunningLocalTriage ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Scanning Locally…</span>
              </>
            ) : !hasContent ? (
              <>
                <Cpu className="h-4 w-4" aria-hidden="true" />
                <span>Pick a sample or paste text above to scan</span>
              </>
            ) : (
              <>
                <Cpu className="h-4 w-4" aria-hidden="true" />
                <span>Mask &amp; Run AI Audit (On-Device · 0 B Sent)</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </>
            )}
          </button>

          {hasContent && !props.isRunningLocalTriage && (
            <button
              type="button"
              onClick={props.onProceedToFirewall}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[#D4CFC4] bg-[#F7F5F0] px-3.5 text-xs font-semibold text-[#14161B] transition-colors duration-200 ease-editorial hover:bg-[#ECE8DF] lg:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
              <span>Edit Masks ({props.redactionCount})</span>
            </button>
          )}

          {props.isRunningLocalTriage && (
            <button
              type="button"
              onClick={props.onCancelInference}
              aria-label="Cancel running triage"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 text-xs font-semibold text-[#9F1239] transition-colors duration-200 ease-editorial hover:bg-[#FFE4E6]"
            >
              <XCircle className="h-4 w-4" aria-hidden="true" />
              Cancel
            </button>
          )}
        </div>

        {hasContent && (
          <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#5A5F6D]">
            <input
              type="checkbox"
              checked={props.allowCloudFallback}
              onChange={(e) => props.onToggleCloudFallback(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#C5BEB0] bg-[#FFFFFF] text-[#047857]"
            />
            <span>If On-Device AI is unavailable, allow masked text fallback to Cloud</span>
          </label>
        )}
      </div>
    </section>
  );
}
