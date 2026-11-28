import { createWorker, PSM, type Worker } from 'tesseract.js';
import { CropBox, PreprocessMode } from '../types/counter';

export const CROP_BOXES: CropBox[] = [
  { id: 1, label: 'Counter 1', x: 0.06, y: 0.08, w: 0.41, h: 0.38 },
  { id: 2, label: 'Counter 2', x: 0.53, y: 0.08, w: 0.41, h: 0.38 },
  { id: 3, label: 'Counter 3', x: 0.06, y: 0.54, w: 0.41, h: 0.38 },
  { id: 4, label: 'Counter 4', x: 0.53, y: 0.54, w: 0.41, h: 0.38 },
];

let workerInstance: Worker | null = null;
let workerPromise: Promise<Worker> | null = null;

async function getOcrWorker(): Promise<Worker> {
  if (workerInstance) return workerInstance;
  if (workerPromise) return workerPromise;

  workerPromise = (async () => {
    const worker = await createWorker('eng');
    await worker.setParameters({
      tessedit_char_whitelist: '0123456789',
      tessedit_pageseg_mode: PSM.SINGLE_LINE,
      user_defined_dpi: '300',
    });
    workerInstance = worker;
    return worker;
  })();

  try {
    return await workerPromise;
  } catch (err) {
    workerPromise = null;
    throw err;
  }
}

export async function terminateOcrWorker(): Promise<void> {
  if (workerInstance) {
    await workerInstance.terminate();
    workerInstance = null;
    workerPromise = null;
  }
}

function computeOtsuThreshold(histogram: Uint32Array, total: number): number {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * histogram[i];

  let sumB = 0;
  let wB = 0;
  let maxVariance = 0;
  let threshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += histogram[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;

    sumB += t * histogram[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);

    if (between > maxVariance) {
      maxVariance = between;
      threshold = t;
    }
  }
  return threshold;
}

export function preprocessCropToCanvas(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  mode: PreprocessMode
): { canvas: HTMLCanvasElement; dataUrl: string } {
  const targetWidth = 360;
  const aspect = sh / Math.max(1, sw);
  const innerW = targetWidth;
  const innerH = Math.max(80, Math.round(targetWidth * aspect));
  const pad = 16;

  const canvas = document.createElement('canvas');
  canvas.width = innerW + pad * 2;
  canvas.height = innerH + pad * 2;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { canvas, dataUrl: '' };
  }

  // White quiet border improves Tesseract segmentation
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, sx, sy, sw, sh, pad, pad, innerW, innerH);

  const imageData = ctx.getImageData(pad, pad, innerW, innerH);
  const data = imageData.data;
  const pixelCount = innerW * innerH;
  const lum = new Uint8Array(pixelCount);
  const hist = new Uint32Array(256);

  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;
    const gray = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
    lum[i] = gray;
    hist[gray]++;
  }

  // Find 2% and 98% percentiles for robust contrast stretching
  let lowBound = 0;
  let highBound = 255;
  let accum = 0;
  const lowTarget = pixelCount * 0.02;
  const highTarget = pixelCount * 0.98;

  for (let i = 0; i < 256; i++) {
    accum += hist[i];
    if (accum >= lowTarget) {
      lowBound = i;
      break;
    }
  }
  accum = 0;
  for (let i = 255; i >= 0; i--) {
    accum += hist[i];
    if (accum >= pixelCount - highTarget) {
      highBound = i;
      break;
    }
  }

  const range = Math.max(20, highBound - lowBound);
  const stretched = new Uint8Array(pixelCount);
  const stretchedHist = new Uint32Array(256);

  for (let i = 0; i < pixelCount; i++) {
    const norm = Math.max(0, Math.min(255, Math.round(((lum[i] - lowBound) / range) * 255)));
    stretched[i] = norm;
    stretchedHist[norm]++;
  }

  const otsu = computeOtsuThreshold(stretchedHist, pixelCount);

  for (let i = 0; i < pixelCount; i++) {
    let val = stretched[i];
    if (mode === 'adaptive') {
      val = val < otsu ? 0 : 255;
    } else if (mode === 'high-contrast') {
      // Sigmoid-like contrast push keeping anti-aliased edges
      const centered = (val - otsu) / 38;
      val = Math.round(255 / (1 + Math.exp(-centered)));
    }
    const idx = i * 4;
    data[idx] = val;
    data[idx + 1] = val;
    data[idx + 2] = val;
    data[idx + 3] = 255;
  }

  ctx.putImageData(imageData, pad, pad);
  return { canvas, dataUrl: canvas.toDataURL('image/png') };
}

export interface ScannedCounterResult {
  id: 1 | 2 | 3 | 4;
  value: number;
  rawText: string;
  confidence: number;
  previewDataUrl: string;
}

export function getVisibleSourceRect(
  sourceWidth: number,
  sourceHeight: number,
  containerWidth: number,
  containerHeight: number
) {
  const scale = Math.max(
    containerWidth / Math.max(1, sourceWidth),
    containerHeight / Math.max(1, sourceHeight)
  );
  const visibleW = containerWidth / scale;
  const visibleH = containerHeight / scale;
  const offsetX = (sourceWidth - visibleW) / 2;
  const offsetY = (sourceHeight - visibleH) / 2;

  return { offsetX, offsetY, visibleW, visibleH };
}

export async function scanFourCounters(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  containerWidth: number,
  containerHeight: number,
  mode: PreprocessMode,
  onProgress?: (stepIndex: number, total: number) => void
): Promise<ScannedCounterResult[]> {
  const sourceWidth =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
        ? source.naturalWidth
        : source.width;
  const sourceHeight =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
        ? source.naturalHeight
        : source.height;

  if (!sourceWidth || !sourceHeight) {
    throw new Error('Camera or image source has no video dimensions yet.');
  }

  const { offsetX, offsetY, visibleW, visibleH } = getVisibleSourceRect(
    sourceWidth,
    sourceHeight,
    containerWidth || sourceWidth,
    containerHeight || sourceHeight
  );

  const worker = await getOcrWorker();
  const results: ScannedCounterResult[] = [];

  for (let i = 0; i < CROP_BOXES.length; i++) {
    const box = CROP_BOXES[i];
    onProgress?.(i + 1, CROP_BOXES.length);

    const sx = Math.max(0, offsetX + box.x * visibleW);
    const sy = Math.max(0, offsetY + box.y * visibleH);
    const sw = Math.min(sourceWidth - sx, box.w * visibleW);
    const sh = Math.min(sourceHeight - sy, box.h * visibleH);

    const { canvas, dataUrl } = preprocessCropToCanvas(source, sx, sy, sw, sh, mode);

    await worker.setParameters({
      tessedit_char_whitelist: '0123456789',
      tessedit_pageseg_mode: PSM.SINGLE_LINE,
    });

    let recognition = await worker.recognize(canvas);
    let digits = (recognition.data.text || '').replace(/\D/g, '');

    // Fallback pass with SPARSE_TEXT if single-line failed to catch digits
    if (!digits) {
      await worker.setParameters({
        tessedit_char_whitelist: '0123456789',
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      });
      recognition = await worker.recognize(canvas);
      digits = (recognition.data.text || '').replace(/\D/g, '');
    }

    const parsed = digits ? parseInt(digits, 10) : 0;
    results.push({
      id: box.id,
      value: Number.isFinite(parsed) ? parsed : 0,
      rawText: digits,
      confidence: Math.round(recognition.data.confidence || 0),
      previewDataUrl: dataUrl,
    });
  }

  return results;
}

const SAMPLE_PRESETS: Array<[number, number, number, number]> = [
  [142, 287, 195, 164],
  [318, 204, 318, 251],
  [94, 412, 376, 289],
  [520, 485, 520, 410],
];

let presetCursor = 0;

/**
 * Generates both sample counter values and a synthetic 4-LCD-counter composite
 * image matching the exact 2x2 framing boxes so users can verify the winner flow
 * immediately or run live Tesseract.js OCR against the rendered LCD screens.
 */
export function generateSampleCounters(): {
  counts: [number, number, number, number];
  imageDataUrl: string;
} {
  const counts = SAMPLE_PRESETS[presetCursor % SAMPLE_PRESETS.length];
  presetCursor++;

  const width = 960;
  const height = 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    return { counts, imageDataUrl: '' };
  }

  // Dark matte inspection mat surface
  ctx.fillStyle = '#151B26';
  ctx.fillRect(0, 0, width, height);

  // Subtle surface grid lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < width; gx += 48) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = 0; gy < height; gy += 48) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }

  CROP_BOXES.forEach((box, index) => {
    const bx = box.x * width;
    const by = box.y * height;
    const bw = box.w * width;
    const bh = box.h * height;

    // Physical tally counter housing
    ctx.fillStyle = '#242C3A';
    ctx.beginPath();
    ctx.roundRect(bx + 12, by + 10, bw - 24, bh - 20, 22);
    ctx.fill();
    ctx.strokeStyle = '#3B475C';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Inner pale-olive LCD screen bezel
    const lcdX = bx + 38;
    const lcdY = by + 44;
    const lcdW = bw - 76;
    const lcdH = bh - 104;

    ctx.fillStyle = '#B8C4A8';
    ctx.beginPath();
    ctx.roundRect(lcdX, lcdY, lcdW, lcdH, 10);
    ctx.fill();
    ctx.strokeStyle = '#11161F';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Crisp dark numeric digits for reliable OCR
    ctx.fillStyle = '#11181C';
    ctx.font = 'bold 68px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(counts[index]), lcdX + lcdW / 2, lcdY + lcdH / 2 + 2);

    // Physical counter label & button detail
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 15px "DM Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`UNIT ${box.id}`, lcdX + 4, by + bh - 34);

    ctx.fillStyle = '#384457';
    ctx.beginPath();
    ctx.arc(bx + bw - 56, by + bh - 36, 13, 0, Math.PI * 2);
    ctx.fill();
  });

  return {
    counts,
    imageDataUrl: canvas.toDataURL('image/png'),
  };
}
