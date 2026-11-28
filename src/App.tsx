import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Calculator, RotateCcw } from 'lucide-react';
import { CounterCard } from './components/CounterCard';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { Viewfinder } from './components/Viewfinder';
import { WinnerSummary } from './components/WinnerSummary';
import { CounterItem, PreprocessMode, ScanPhase, WinnerResult } from './types/counter';
import {
  generateSampleCounters,
  scanFourCounters,
  terminateOcrWorker,
} from './utils/ocrPipeline';
import { calculateWinner } from './utils/winnerLogic';

const INITIAL_COUNTERS: CounterItem[] = [
  { id: 1, label: 'Counter 1', value: 0, manuallyEdited: false },
  { id: 2, label: 'Counter 2', value: 0, manuallyEdited: false },
  { id: 3, label: 'Counter 3', value: 0, manuallyEdited: false },
  { id: 4, label: 'Counter 4', value: 0, manuallyEdited: false },
];

export default function App() {
  const [counters, setCounters] = useState<CounterItem[]>(INITIAL_COUNTERS);
  const [phase, setPhase] = useState<ScanPhase>('requesting-camera');
  const [statusText, setStatusText] = useState<string>('Requesting Camera...');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isLiveCamera, setIsLiveCamera] = useState<boolean>(true);
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [preprocessMode, setPreprocessMode] = useState<PreprocessMode>('adaptive');
  const [torchSupported, setTorchSupported] = useState<boolean>(false);
  const [torchOn, setTorchOn] = useState<boolean>(false);
  const [winnerResult, setWinnerResult] = useState<WinnerResult | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const winnerSectionRef = useRef<HTMLDivElement | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchSupported(false);
    setTorchOn(false);
  }, []);

  const startCamera = useCallback(async () => {
    stopCameraStream();
    setIsLiveCamera(true);
    setUploadedImageUrl(null);
    setCameraError(null);
    setPhase('requesting-camera');
    setStatusText('Requesting Camera...');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPhase('camera-blocked');
      setStatusText('Camera Not Supported — Upload Photo');
      setCameraError(
        'This browser context does not expose camera capture. Upload a photo of the 4 counters or load sample counts.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {
          // Autoplay may resolve asynchronously once metadata arrives
        });
      }

      // Check optional mobile rear-flash torch capability
      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
        const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
          torch?: boolean;
        };
        setTorchSupported(Boolean(caps.torch));
      }

      setPhase('camera-ready');
      setStatusText('Camera Ready');
    } catch (err) {
      const message =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Camera permission was blocked. Allow camera access in Chrome settings or upload a photo.'
          : 'Unable to access rear camera. You can upload a photo from your gallery or test with sample counts.';
      setPhase('camera-blocked');
      setStatusText('Camera Blocked — Upload Fallback Ready');
      setCameraError(message);
    }
  }, [stopCameraStream]);

  useEffect(() => {
    startCamera();
    return () => {
      stopCameraStream();
      terminateOcrWorker().catch(() => {});
    };
  }, [startCamera, stopCameraStream]);

  const handleToggleTorch = async () => {
    const stream = streamRef.current;
    if (!stream) return;
    const [track] = stream.getVideoTracks();
    if (!track) return;

    const nextTorch = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: nextTorch } as MediaTrackConstraintSet],
      });
      setTorchOn(nextTorch);
    } catch {
      setTorchSupported(false);
      setTorchOn(false);
    }
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        stopCameraStream();
        setIsLiveCamera(false);
        setCameraError(null);
        setUploadedImageUrl(reader.result);
        setPhase('image-loaded');
        setStatusText('Photo Loaded — Tap Scan Counters');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleLoadSample = () => {
    stopCameraStream();
    const { counts, imageDataUrl } = generateSampleCounters();
    setIsLiveCamera(false);
    setCameraError(null);
    setUploadedImageUrl(imageDataUrl);
    setCounters((prev) =>
      prev.map((item, idx) => ({
        ...item,
        value: counts[idx],
        ocrRawText: String(counts[idx]),
        ocrConfidence: 99,
        previewDataUrl: undefined,
        manuallyEdited: false,
      }))
    );
    setWinnerResult(null);
    setPhase('ready-to-verify');
    setStatusText('Ready to Verify');
  };

  const handleScanCounters = async () => {
    const source = isLiveCamera ? videoRef.current : imageRef.current;
    const container = containerRef.current;

    if (!source || !container) return;

    setPhase('scanning');
    setStatusText('Scanning LCDs with OCR (1/4)...');
    setWinnerResult(null);

    try {
      const results = await scanFourCounters(
        source,
        container.clientWidth,
        container.clientHeight,
        preprocessMode,
        (step, total) => {
          setStatusText(`Scanning LCDs with OCR (${step}/${total})...`);
        }
      );

      setCounters((prev) =>
        prev.map((item) => {
          const match = results.find((r) => r.id === item.id);
          if (!match) return item;
          return {
            ...item,
            value: match.value,
            ocrRawText: match.rawText,
            ocrConfidence: match.confidence,
            previewDataUrl: match.previewDataUrl,
            manuallyEdited: false,
          };
        })
      );

      setPhase('ready-to-verify');
      setStatusText('Ready to Verify');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'OCR scan failed';
      setPhase('error');
      setStatusText(`Scan failed: ${msg}`);
    }
  };

  const handleCounterValueChange = (id: 1 | 2 | 3 | 4, nextValue: number) => {
    setCounters((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, value: nextValue, manuallyEdited: true } : c
      )
    );
    if (winnerResult) {
      setWinnerResult(null);
    }
  };

  const handleCalculateWinner = () => {
    const result = calculateWinner(counters);
    setWinnerResult(result);
    requestAnimationFrame(() => {
      winnerSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    });
  };

  const handleReset = () => {
    setCounters(INITIAL_COUNTERS);
    setWinnerResult(null);
    if (!isLiveCamera && uploadedImageUrl) {
      setPhase('image-loaded');
      setStatusText('Photo Loaded — Tap Scan Counters');
    } else if (cameraError) {
      setPhase('camera-blocked');
      setStatusText('Camera Blocked — Upload Fallback Ready');
    } else {
      setPhase('camera-ready');
      setStatusText('Camera Ready');
    }
  };

  const winnerIds = new Set(winnerResult?.winners.map((w) => w.id) ?? []);
  const rankById = new Map(winnerResult?.ranked.map((r) => [r.id, r.rank]) ?? []);

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex flex-col">
      {/* Compact Sticky Top App Bar (56px, well within 15% mobile cap) */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0B0E14]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <span className="font-display text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
            TallyScan
          </span>

          <nav
            aria-label="Workflow steps"
            className="hidden md:flex items-center gap-3 text-xs text-slate-400"
          >
            <span className="whitespace-nowrap">01. Arrange 4 Counters</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">02. OCR Scan</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">03. Verify Counts</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">04. Winner</span>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-700/90 bg-[#131822] px-3 text-xs font-medium text-slate-200 transition hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:px-6 lg:py-8">
        {/* Page Heading */}
        <div className="mb-6 max-w-3xl">
          <h1
            className="font-display text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-100"
            style={{ textWrap: 'balance' }}
          >
            Mobile Camera-Based Automatic Winner Detection System
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
            Point your rear camera at 4 physical digital tally counters, extract LCD numbers with
            client-side Tesseract.js OCR, and compute the winner instantly.
          </p>
        </div>

        {/* Hidden Gallery / Photo Upload Input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
          aria-hidden="true"
        />

        {/* Responsive 2-Column Workspace (1-col mobile, 12-col desktop) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Left Column: Camera Viewfinder & Capture */}
          <div className="lg:col-span-7">
            <Viewfinder
              videoRef={videoRef}
              imageRef={imageRef}
              containerRef={containerRef}
              phase={phase}
              statusText={statusText}
              cameraError={cameraError}
              uploadedImageUrl={uploadedImageUrl}
              isLiveCamera={isLiveCamera}
              torchSupported={torchSupported}
              torchOn={torchOn}
              preprocessMode={preprocessMode}
              onToggleTorch={handleToggleTorch}
              onRetryCamera={startCamera}
              onSwitchToCamera={startCamera}
              onScan={handleScanCounters}
              onUploadClick={handleUploadClick}
              onLoadSample={handleLoadSample}
              onPreprocessChange={setPreprocessMode}
            />
          </div>

          {/* Right Column: Counter Verification Cards & Winner Detection */}
          <div className="lg:col-span-5 space-y-5">
            <section aria-label="Detected counter values">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h2 className="font-display text-base font-bold text-slate-100">
                  Counter Readings
                </h2>
                <span className="text-xs text-slate-400">
                  Editable · tap + or - to adjust
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3">
                {counters.map((counter) => (
                  <CounterCard
                    key={counter.id}
                    counter={counter}
                    isWinner={winnerIds.has(counter.id)}
                    isTie={winnerResult?.status === 'tie'}
                    rank={rankById.get(counter.id)}
                    onChangeValue={handleCounterValueChange}
                  />
                ))}
              </div>
            </section>

            {/* Calculate Winner & Reset Controls */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleCalculateWinner}
                className="flex-1 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 active:scale-[0.98] whitespace-nowrap"
              >
                <Calculator className="h-4 w-4" aria-hidden="true" />
                <span>Calculate Winner</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#131822] px-4 text-sm font-medium text-slate-200 transition hover:bg-slate-800 active:scale-[0.98] whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4 text-slate-400" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>

            {/* Winner Result & Ranked Summary */}
            <div ref={winnerSectionRef}>
              <WinnerSummary result={winnerResult} />
            </div>
          </div>
        </div>
      </main>

      <OfflineIndicator />
    </div>
  );
}
