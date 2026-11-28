import React from 'react';
import {
  Camera,
  CameraOff,
  Flashlight,
  ImagePlus,
  Loader2,
  RefreshCw,
  ScanLine,
  Sparkles,
} from 'lucide-react';
import { CROP_BOXES } from '../utils/ocrPipeline';
import { PreprocessMode, ScanPhase } from '../types/counter';

interface ViewfinderProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  imageRef: React.RefObject<HTMLImageElement | null>;
  containerRef: React.RefObject<HTMLDivElement | null>;
  phase: ScanPhase;
  statusText: string;
  cameraError: string | null;
  uploadedImageUrl: string | null;
  isLiveCamera: boolean;
  torchSupported: boolean;
  torchOn: boolean;
  preprocessMode: PreprocessMode;
  onToggleTorch: () => void;
  onRetryCamera: () => void;
  onSwitchToCamera: () => void;
  onScan: () => void;
  onUploadClick: () => void;
  onLoadSample: () => void;
  onPreprocessChange: (mode: PreprocessMode) => void;
}

export const Viewfinder: React.FC<ViewfinderProps> = ({
  videoRef,
  imageRef,
  containerRef,
  phase,
  statusText,
  cameraError,
  uploadedImageUrl,
  isLiveCamera,
  torchSupported,
  torchOn,
  preprocessMode,
  onToggleTorch,
  onRetryCamera,
  onSwitchToCamera,
  onScan,
  onUploadClick,
  onLoadSample,
  onPreprocessChange,
}) => {
  const isScanning = phase === 'scanning';
  const canScan =
    !isScanning &&
    ((isLiveCamera && phase !== 'requesting-camera' && phase !== 'camera-blocked') ||
      Boolean(uploadedImageUrl));

  return (
    <section aria-label="Camera viewfinder and framing guide" className="space-y-4">
      {/* Status Strip & Preprocessing Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm text-slate-300">
          {isScanning || phase === 'requesting-camera' ? (
            <Loader2 className="h-4 w-4 animate-spin text-amber-400 shrink-0" aria-hidden="true" />
          ) : phase === 'camera-blocked' || phase === 'error' ? (
            <CameraOff className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
          ) : (
            <Camera className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
          )}
          <span className="font-medium text-slate-100">{statusText}</span>
        </div>

        {/* Interactive OCR Preprocessing Filter Switch */}
        <div
          role="group"
          aria-label="OCR image contrast mode"
          className="inline-flex items-center rounded-lg border border-slate-800 bg-[#131822] p-0.5"
        >
          {(
            [
              { id: 'adaptive', label: 'Auto LCD' },
              { id: 'high-contrast', label: 'Boost' },
              { id: 'grayscale', label: 'Raw Gray' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onPreprocessChange(opt.id)}
              className={`min-h-[36px] rounded-md px-2.5 text-xs font-medium transition whitespace-nowrap ${
                preprocessMode === opt.id
                  ? 'bg-slate-800 text-amber-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4-Counter Viewfinder Frame */}
      <div
        ref={containerRef}
        className="relative w-full aspect-[4/3] overflow-hidden rounded-2xl border border-slate-800 bg-[#07090D]"
      >
        {/* Live Video Stream */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`h-full w-full object-cover ${
            isLiveCamera && !cameraError ? 'block' : 'hidden'
          }`}
        />

        {/* Uploaded or Sample Composite Image */}
        {uploadedImageUrl && !isLiveCamera && (
          <img
            ref={imageRef}
            src={uploadedImageUrl}
            alt="Captured or uploaded tally counters preview"
            className="h-full w-full object-cover"
          />
        )}

        {/* Camera Blocked / Fallback State */}
        {isLiveCamera && cameraError && !uploadedImageUrl && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#0D1119]">
            <CameraOff className="h-9 w-9 text-slate-500 mb-3" aria-hidden="true" />
            <p className="font-display text-base font-semibold text-slate-100">
              Camera access unavailable
            </p>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-400">
              {cameraError}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onRetryCamera}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-4 text-xs font-medium text-slate-100 transition hover:bg-slate-800"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Retry Camera</span>
              </button>
              <button
                type="button"
                onClick={onUploadClick}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-4 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                <span>Upload Photo</span>
              </button>
            </div>
          </div>
        )}

        {/* 4-Counter Visual Framing Guide Overlay */}
        {((isLiveCamera && !cameraError) || uploadedImageUrl) && (
          <div className="pointer-events-none absolute inset-0">
            {/* Subtle dark perimeter scrim outside boxes */}
            <div className="absolute inset-0 bg-black/15" />

            {CROP_BOXES.map((box) => (
              <div
                key={box.id}
                style={{
                  left: `${box.x * 100}%`,
                  top: `${box.y * 100}%`,
                  width: `${box.w * 100}%`,
                  height: `${box.h * 100}%`,
                }}
                className="absolute rounded-xl border border-amber-400/50 bg-transparent"
              >
                {/* Crisp corner brackets */}
                <span className="absolute -left-0.5 -top-0.5 h-3.5 w-3.5 rounded-tl-md border-l-2 border-t-2 border-amber-400" />
                <span className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-tr-md border-r-2 border-t-2 border-amber-400" />
                <span className="absolute -bottom-0.5 -left-0.5 h-3.5 w-3.5 rounded-bl-md border-b-2 border-l-2 border-amber-400" />
                <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-br-md border-b-2 border-r-2 border-amber-400" />

                {/* Top label inside frame with contrast scrim */}
                <div className="absolute left-2 top-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[11px] font-semibold tracking-tight text-amber-300 backdrop-blur-xs">
                  {box.label}
                </div>
              </div>
            ))}

            {/* Active scanning overlay feedback */}
            {isScanning && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 backdrop-blur-[2px]">
                <Loader2 className="h-8 w-8 animate-spin text-amber-400" aria-hidden="true" />
                <p className="mt-2.5 text-sm font-semibold text-slate-100">{statusText}</p>
              </div>
            )}
          </div>
        )}

        {/* Floating Torch or Camera Return button inside top-right corner */}
        <div className="absolute right-3 top-3 z-10 flex items-center gap-2">
          {!isLiveCamera && (
            <button
              type="button"
              onClick={onSwitchToCamera}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700 bg-black/75 px-3 text-xs font-medium text-slate-100 backdrop-blur-sm transition hover:bg-black/90"
            >
              <Camera className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              <span>Live Camera</span>
            </button>
          )}
          {isLiveCamera && torchSupported && !cameraError && (
            <button
              type="button"
              onClick={onToggleTorch}
              aria-pressed={torchOn}
              aria-label={torchOn ? 'Turn off flashlight' : 'Turn on flashlight'}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border backdrop-blur-sm transition ${
                torchOn
                  ? 'border-amber-400 bg-amber-500 text-slate-950'
                  : 'border-slate-700 bg-black/70 text-slate-200 hover:bg-black/90'
              }`}
            >
              <Flashlight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Instructions & Primary Capture Actions */}
      <p className="text-xs leading-relaxed text-slate-400">
        Align all 4 LCD tally displays inside the four numbered boxes in a single shot, then scan.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={onScan}
          disabled={!canScan}
          className="sm:col-span-1 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
        >
          <ScanLine className="h-4 w-4" aria-hidden="true" />
          <span>{isScanning ? 'Scanning...' : 'Scan Counters'}</span>
        </button>

        <button
          type="button"
          onClick={onUploadClick}
          disabled={isScanning}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#131822] px-4 text-sm font-medium text-slate-200 transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
        >
          <ImagePlus className="h-4 w-4 text-slate-400" aria-hidden="true" />
          <span>Upload Photo</span>
        </button>

        <button
          type="button"
          onClick={onLoadSample}
          disabled={isScanning}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#131822] px-4 text-sm font-medium text-slate-200 transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
        >
          <Sparkles className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <span>Load Sample Counts</span>
        </button>
      </div>
    </section>
  );
};
