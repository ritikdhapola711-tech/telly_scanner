export interface CounterItem {
  id: 1 | 2 | 3 | 4;
  label: string;
  value: number;
  ocrRawText?: string;
  ocrConfidence?: number;
  previewDataUrl?: string;
  manuallyEdited: boolean;
}

export type ScanPhase =
  | 'requesting-camera'
  | 'camera-ready'
  | 'camera-blocked'
  | 'image-loaded'
  | 'scanning'
  | 'ready-to-verify'
  | 'error';

export type PreprocessMode = 'adaptive' | 'high-contrast' | 'grayscale';

export interface CropBox {
  id: 1 | 2 | 3 | 4;
  label: string;
  // Normalized coordinates (0..1) relative to the visible viewfinder rectangle
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WinnerResult {
  status: 'single-winner' | 'tie' | 'all-zero';
  highestCount: number;
  winners: CounterItem[];
  ranked: Array<CounterItem & { rank: number; isWinner: boolean; deltaFromLeader: number }>;
  leadMargin: number;
}
