import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardPaste,
  Cloud,
  Cpu,
  FileImage,
  FileText,
  GripVertical,
  Loader2,
  Lock,
  ShieldCheck,
  Trash2,
  Upload,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  type ValidatedImageArtifact,
} from '../lib/schemas';
import { SYNTHETIC_SAMPLES, type SyntheticSampleDoc } from '../lib/samples';

const SAMPLE_DRAG_MIME = 'application/x-vaultdesk-sample';

export interface InputPaneProps {
  readonly rawText: string;
  readonly onChangeRawText: (text: string) => void;
  readonly onLoadSample: (sample: SyntheticSampleDoc) => void;
  readonly onLoadSampleReceiptPng: () => void;
  readonly onUploadFile: (file: File) => void;
  readonly imageArtifact: ValidatedImageArtifact | null;
  readonly onRemoveImage: () => void;
  readonly isRunningLocalTriage: boolean;
  readonly onRunLocalDirect: () => void;
  readonly onCancelInference: () => void;
  readonly onProceedToCloudFirewall: () => void;
  readonly activeSampleId: SyntheticSampleDoc['id'] | null;
  readonly redactionCount: number;
}

interface DanglingSampleState {
  readonly id: string;
  readonly label: string;
  readonly ext: string;
  readonly isImage: boolean;
  readonly x: number;
  readonly y: number;
  readonly tiltDeg: number;
  readonly overDropzone: boolean;
}

export function InputPane(props: InputPaneProps): React.JSX.Element {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const dropzoneRef = useRef<HTMLDivElement | null>(null);
  const suppressNextClickRef = useRef(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dangling, setDangling] = useState<DanglingSampleState | null>(null);
  const [isPasteMode, setIsPasteMode] = useState(false);

  const hasContent = props.rawText.trim().length > 0 || props.imageArtifact !== null;
  const showEditor = hasContent || isPasteMode;

  useEffect(() => {
    if (isPasteMode && !hasContent) {
      textareaRef.current?.focus();
    }
  }, [isPasteMode, hasContent]);

  const loadSampleById = (sampleId: string): void => {
    if (sampleId === 'receipt-png') {
      props.onLoadSampleReceiptPng();
      return;
    }
    const matched = SYNTHETIC_SAMPLES.find((item) => item.id === sampleId);
    if (matched !== undefined) {
      props.onLoadSample(matched);
    }
  };

  const handleSamplePointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
    sampleId: string,
    label: string,
    ext: string,
    isImage: boolean,
  ): void => {
    if (event.button !== 0) return;
    const startX = event.clientX;
    const startY = event.clientY;
    let lastX = startX;
    let activated = false;

    const isPointInsideDropzone = (x: number, y: number): boolean => {
      const rect = dropzoneRef.current?.getBoundingClientRect();
      if (!rect) return false;
      return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
    };

    const onMove = (moveEv: PointerEvent): void => {
      const dist = Math.hypot(moveEv.clientX - startX, moveEv.clientY - startY);
      if (!activated && dist < 6) {
        return;
      }
      activated = true;
      suppressNextClickRef.current = true;
      const vx = moveEv.clientX - lastX;
      lastX = moveEv.clientX;
      const tilt = Math.max(-22, Math.min(22, -vx * 1.45));
      setDangling({
        id: sampleId,
        label,
        ext,
        isImage,
        x: moveEv.clientX,
        y: moveEv.clientY,
        tiltDeg: tilt,
        overDropzone: isPointInsideDropzone(moveEv.clientX, moveEv.clientY),
      });
    };

    const onUp = (upEv: PointerEvent): void => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (activated) {
        const droppedInZone = isPointInsideDropzone(upEv.clientX, upEv.clientY);
        setDangling(null);
        if (droppedInZone) {
          loadSampleById(sampleId);
        }
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 0);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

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

    const droppedSampleId = event.dataTransfer.getData(SAMPLE_DRAG_MIME);
    if (droppedSampleId) {
      loadSampleById(droppedSampleId);
      return;
    }

    const file = event.dataTransfer.files[0];
    if (file) {
      props.onUploadFile(file);
    }
  };

  return (
    <section
      aria-labelledby="pane-input-heading"
      className="flex h-full flex-col rounded-2xl border border-[#E2DDD3] bg-[#FFFFFF] p-4 shadow-[0_1px_3px_rgba(20,22,27,0.05)] sm:p-5"
    >
      {/* Hidden Shared File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept={`.txt,.md,${ALLOWED_IMAGE_MIME_TYPES.join(',')}`}
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Upload text or PNG/JPEG document file"
      />

      {/* Clear Step Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E4DB] pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-md border border-[#059669]/30 bg-[#ECFDF5] text-xs font-bold text-[#065F46]">
            1
          </span>
          <h2
            id="pane-input-heading"
            className="font-editorial text-base font-semibold tracking-tight text-[#14161B]"
          >
            {showEditor ? 'Document Editor' : 'Upload a Document'}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {showEditor && !hasContent && (
            <button
              type="button"
              onClick={() => setIsPasteMode(false)}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D4CFC4] bg-[#F7F5F0] px-2.5 text-xs font-medium text-[#3F4450] transition-colors hover:bg-[#ECE8DF]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Upload
            </button>
          )}
          {showEditor && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#D4CFC4] bg-[#F7F5F0] px-3 text-xs font-semibold text-[#14161B] transition-colors duration-200 ease-editorial hover:border-[#059669]/50 hover:bg-[#ECE8DF]"
            >
              <Upload className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
              Upload Another File
            </button>
          )}
        </div>
      </div>

      {!showEditor ? (
        /* FIRST-VIEW: Centered Hero Dropzone + Draggable / Clickable Samples */
        <div className="dossier-enter mt-4 flex flex-1 flex-col justify-between gap-4">
          <div
            ref={dropzoneRef}
            role="region"
            aria-label="Upload file dropzone"
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`group flex min-h-[300px] flex-1 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-all duration-200 ease-editorial sm:px-12 sm:py-14 ${
              isDragging || dangling?.overDropzone
                ? 'scale-[1.008] border-[#059669] bg-[#ECFDF5] ring-4 ring-[#059669]/20'
                : dangling !== null
                  ? 'border-[#059669]/65 bg-[#F5FBF8]'
                  : 'border-[#CFC9BC] bg-[#FAFAF7] hover:border-[#059669]/70 hover:bg-[#F5F9F7]'
            }`}
          >
            <div
              className={`flex h-16 w-16 items-center justify-center rounded-2xl border transition-transform duration-200 ease-editorial ${
                isDragging || dangling?.overDropzone
                  ? 'scale-110 border-[#059669] bg-[#059669] text-[#FFFFFF] shadow-md'
                  : 'border-[#059669]/25 bg-[#ECFDF5] text-[#059669] group-hover:scale-105'
              }`}
            >
              <UploadCloud className="h-8 w-8" aria-hidden="true" />
            </div>

            <p className="font-editorial mt-5 text-xl font-semibold tracking-tight text-[#14161B] sm:text-2xl">
              {dangling?.overDropzone
                ? `Release to open "${dangling.label}"`
                : dangling !== null
                  ? `Drop "${dangling.label}" right here`
                  : isDragging
                    ? 'Release to load document locally'
                    : 'Drop a file here, or click to upload'}
            </p>

            <p className="mt-1.5 text-xs text-[#5A5F6D] sm:text-sm">
              Supports <span className="font-mono font-semibold text-[#14161B]">.txt</span>,{' '}
              <span className="font-mono font-semibold text-[#14161B]">.md</span>,{' '}
              <span className="font-mono font-semibold text-[#14161B]">.png</span>,{' '}
              <span className="font-mono font-semibold text-[#14161B]">.jpg</span> · Stays 100%
              inside your browser
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#14161B] px-5 text-xs font-semibold text-[#FFFFFF] shadow-sm transition-colors duration-200 ease-editorial hover:bg-[#232730]"
              >
                <Upload className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                <span>Upload File</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsPasteMode(true);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#D4CFC4] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#3F4450] transition-colors duration-200 ease-editorial hover:border-[#14161B]/40 hover:text-[#14161B]"
              >
                <ClipboardPaste className="h-3.5 w-3.5 text-[#5A5F6D]" aria-hidden="true" />
                <span>Or paste text</span>
              </button>
            </div>
          </div>

          {/* Draggable & Clickable Synthetic Sample Cards */}
          <div className="rounded-xl border border-[#E8E4DB] bg-[#F7F5F0]/80 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#3F4450]">
                No file handy? Drag a sample into the box above — or click to open:
              </span>
              <span className="hidden font-mono text-[10px] text-[#5A5F6D] sm:inline">
                Synthetic demo data
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SYNTHETIC_SAMPLES.map((sample) => {
                const isLifted = dangling?.id === sample.id;
                return (
                  <button
                    key={sample.id}
                    type="button"
                    onPointerDown={(e) =>
                      handleSamplePointerDown(e, sample.id, sample.label, '.txt', false)
                    }
                    onClick={() => {
                      if (suppressNextClickRef.current) return;
                      props.onLoadSample(sample);
                    }}
                    title={`Click or grab & dangle "${sample.label}" into the upload box`}
                    className={`group flex select-none cursor-grab items-center gap-2 rounded-xl px-2.5 py-2 text-left transition-all duration-200 ease-editorial active:cursor-grabbing ${
                      isLifted
                        ? 'border-2 border-dashed border-[#B4AEA2] bg-[#E8E4DB]/75 shadow-inner'
                        : 'border border-[#DDD7CB] bg-[#FFFFFF] hover:-translate-y-0.5 hover:border-[#059669] hover:bg-[#ECFDF5]/50 hover:shadow-xs'
                    }`}
                  >
                    <GripVertical
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isLifted ? 'opacity-0' : 'text-[#B4AEA2] group-hover:text-[#059669]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className={`min-w-0 ${isLifted ? 'opacity-0' : ''}`}>
                      <span className="flex items-center gap-1 text-xs font-semibold text-[#14161B]">
                        <FileText className="h-3 w-3 shrink-0 text-[#059669]" aria-hidden="true" />
                        <span className="truncate">{sample.label}</span>
                      </span>
                      <span className="block truncate text-[10px] text-[#5A5F6D]">
                        {sample.badge} · .txt
                      </span>
                    </div>
                  </button>
                );
              })}

              {(() => {
                const isLifted = dangling?.id === 'receipt-png';
                return (
                  <button
                    type="button"
                    onPointerDown={(e) =>
                      handleSamplePointerDown(e, 'receipt-png', 'Receipt PNG', '.png', true)
                    }
                    onClick={() => {
                      if (suppressNextClickRef.current) return;
                      props.onLoadSampleReceiptPng();
                    }}
                    title='Click or grab & dangle "Receipt PNG" into the upload box'
                    className={`group flex select-none cursor-grab items-center gap-2 rounded-xl px-2.5 py-2 text-left transition-all duration-200 ease-editorial active:cursor-grabbing ${
                      isLifted
                        ? 'border-2 border-dashed border-[#B4AEA2] bg-[#E8E4DB]/75 shadow-inner'
                        : 'border border-[#DDD7CB] bg-[#FFFFFF] hover:-translate-y-0.5 hover:border-[#0284C7] hover:bg-[#F0F9FF]/60 hover:shadow-xs'
                    }`}
                  >
                    <GripVertical
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isLifted ? 'opacity-0' : 'text-[#B4AEA2] group-hover:text-[#0284C7]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className={`min-w-0 ${isLifted ? 'opacity-0' : ''}`}>
                      <span className="flex items-center gap-1 text-xs font-semibold text-[#14161B]">
                        <FileImage className="h-3 w-3 shrink-0 text-[#0369A1]" aria-hidden="true" />
                        <span className="truncate">Receipt PNG</span>
                      </span>
                      <span className="block truncate text-[10px] text-[#5A5F6D]">
                        Multimodal · .png
                      </span>
                    </div>
                  </button>
                );
              })()}
            </div>
          </div>

          {/* Physical Pendulum-Dangling Sample Card Portaled to document.body (Exact Viewport Cursor Alignment!) */}
          {dangling !== null &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                aria-hidden="true"
                style={{
                  left: dangling.x,
                  top: dangling.y + 4,
                  transform: `translateX(-50%) rotate(${dangling.tiltDeg}deg) scale(${dangling.overDropzone ? 1.05 : 1})`,
                  transformOrigin: 'top center',
                }}
                className={`pointer-events-none fixed z-50 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 shadow-[0_18px_36px_rgba(20,22,27,0.22)] transition-transform duration-150 ease-editorial ${
                  dangling.overDropzone
                    ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46]'
                    : 'border-[#14161B]/25 bg-[#FFFFFF] text-[#14161B]'
                }`}
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F7F5F0]">
                  {dangling.isImage ? (
                    <FileImage className="h-4 w-4 text-[#0369A1]" />
                  ) : (
                    <FileText className="h-4 w-4 text-[#059669]" />
                  )}
                </span>
                <div>
                  <p className="text-xs font-bold leading-tight">{dangling.label}</p>
                  <p className="font-mono text-[10px] text-[#5A5F6D]">
                    {dangling.overDropzone ? 'Release to load' : `${dangling.ext} · synthetic`}
                  </p>
                </div>
              </div>,
              document.body,
            )}
        </div>
      ) : (
        /* LOADED / EDITING VIEW: Sample Switcher + Editor Textarea + Action CTA */
        <div className="dossier-enter mt-3 flex flex-1 flex-col">
          {/* Compact Sample Switcher */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-semibold text-[#5A5F6D]">Switch sample:</span>
            {SYNTHETIC_SAMPLES.map((sample) => {
              const isSelected = props.activeSampleId === sample.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => props.onLoadSample(sample)}
                  className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors duration-200 ease-editorial ${
                    isSelected
                      ? 'border-[#059669] bg-[#ECFDF5] text-[#065F46]'
                      : 'border-[#E2DDD3] bg-[#F7F5F0] text-[#3F4450] hover:border-[#059669]/50 hover:text-[#14161B]'
                  }`}
                >
                  {isSelected ? (
                    <Check className="h-3 w-3 text-[#059669]" aria-hidden="true" />
                  ) : (
                    <FileText className="h-3 w-3 text-[#5A5F6D]" aria-hidden="true" />
                  )}
                  {sample.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={props.onLoadSampleReceiptPng}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E2DDD3] bg-[#F7F5F0] px-2 text-[11px] font-medium text-[#3F4450] transition-colors duration-200 ease-editorial hover:border-[#0369A1]/50 hover:text-[#14161B]"
            >
              <FileImage className="h-3 w-3 text-[#0369A1]" aria-hidden="true" />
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
                    {(props.imageArtifact.sizeBytes / 1024).toFixed(1)} KB · Held locally (0 B sent
                    to cloud)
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
              ref={textareaRef}
              id="sensitive-doc-input"
              value={props.rawText}
              onChange={(e) => props.onChangeRawText(e.target.value)}
              rows={10}
              placeholder="Paste any contract, clinic note, or ledger text here — or drop a file…"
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

          {/* Explicit Dual-Track Choice: Local Direct (1->3, 0 B Network) vs Cloud via Mandatory Step 2 Firewall (1->2->3) */}
          <div className="mt-3.5 border-t border-[#E8E4DB] pt-3.5">
            {props.isRunningLocalTriage ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#059669]/40 bg-[#ECFDF5] px-4 py-2.5">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#065F46]">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Running Local On-Device AI (0 B Network)…</span>
                </span>
                <button
                  type="button"
                  onClick={props.onCancelInference}
                  aria-label="Cancel running triage"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#FECDD3] bg-[#FFF1F2] px-3 text-xs font-semibold text-[#9F1239] hover:bg-[#FFE4E6]"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Cancel
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {/* Path A: Pure Local On-Device (Skips unnecessary Step 2 masking, strictly 0 B network!) */}
                <button
                  type="button"
                  disabled={!hasContent}
                  onClick={props.onRunLocalDirect}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-[#047857] bg-[#047857] px-4 py-3 text-left text-[#FFFFFF] shadow-sm transition-all duration-200 ease-editorial hover:bg-[#065F46] disabled:cursor-not-allowed disabled:border-[#DDD7CB] disabled:bg-[#E5E0D6] disabled:text-[#5A5F6D] disabled:shadow-none"
                >
                  <div className="min-w-0">
                    <span className="flex items-center gap-1.5 text-xs font-bold">
                      <Cpu className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Run Local AI Now (1 → 3)</span>
                    </span>
                    <span className="mt-0.5 block text-[11px] opacity-90">
                      Stays on PC · 0 B network · No masking needed
                    </span>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </button>

                {/* Path B: Cloud Deep Audit (ALWAYS requires Step 2 Firewall gate — zero accidental cloud leak!) */}
                <button
                  type="button"
                  disabled={!hasContent}
                  onClick={props.onProceedToCloudFirewall}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-[#0284C7]/45 bg-[#F0F9FF] px-4 py-3 text-left text-[#0C4A6E] transition-all duration-200 ease-editorial hover:border-[#0284C7] hover:bg-[#E0F2FE] disabled:cursor-not-allowed disabled:border-[#DDD7CB] disabled:bg-[#F7F5F0] disabled:text-[#6B707D]"
                >
                  <div className="min-w-0">
                    <span className="flex items-center gap-1.5 text-xs font-bold">
                      <Cloud className="h-4 w-4 shrink-0 text-[#0284C7]" aria-hidden="true" />
                      <span>Use Cloud AI → Step 2 Firewall</span>
                    </span>
                    <span className="mt-0.5 flex items-center gap-1 text-[11px] text-[#075985]">
                      <ShieldCheck className="h-3 w-3 shrink-0 text-[#059669]" aria-hidden="true" />
                      <span>Masking required first ({props.redactionCount} detected)</span>
                    </span>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#0284C7] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </button>
              </div>
            )}
            <p className="mt-2 text-[11px] text-[#5A5F6D]">
              Supported languages vary by your browser&apos;s installed on-device local LLM; use
              Cloud AI (via Step 2 Firewall) for broader multilingual coverage.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
