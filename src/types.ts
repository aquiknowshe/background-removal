export type QualityModel = 'isnet_quint8' | 'isnet_fp16';

export type BackgroundMode = 'transparent' | 'solid' | 'gradient' | 'blur' | 'image';

export type AspectRatioPreset = 'original' | '1:1' | '4:5' | '16:9' | '9:16';

export type ExportFormat = 'image/png' | 'image/webp' | 'image/jpeg';

export type BrushToolMode = 'none' | 'erase' | 'restore';

export interface GradientPreset {
  id: string;
  name: string;
  from: string;
  to: string;
  angle: number;
}

export interface BackgroundSettings {
  mode: BackgroundMode;
  solidColor: string;
  gradient: GradientPreset;
  blurAmount: number;
  customImageUrl: string | null;
  dropShadow: boolean;
  shadowBlur: number;
  shadowOpacity: number;
}

export interface RefineSettings {
  feather: number;       // 0..10 px
  edgeContrast: number;  // -50..50
  autoTrim: boolean;
  trimPadding: number;   // 0..25 %
  aspectRatio: AspectRatioPreset;
}

export interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface StudioPhoto {
  id: string;
  name: string;
  fileSize: number;
  originalUrl: string;
  width: number;
  height: number;
  status: 'queued' | 'processing' | 'done' | 'error';
  progress: number;
  progressStage: string;
  errorMessage?: string;
  processingTimeMs?: number;
  /** Original pixel data at working resolution */
  originalCanvas?: HTMLCanvasElement;
  /** AI-processed foreground pixel data (decontaminated RGB + original AI alpha) */
  aiCanvas?: HTMLCanvasElement;
  /** Base alpha mask returned by AI (0..255 per pixel) */
  baseAlpha?: Uint8ClampedArray;
  /** User-editable alpha mask (0..255 per pixel) */
  workingAlpha?: Uint8ClampedArray;
  /** Undo/redo snapshots of workingAlpha */
  undoStack: Uint8ClampedArray[];
  redoStack: Uint8ClampedArray[];
  /** Extracted subject palette + harmonious backdrop suggestions */
  subjectPalette: string[];
  smartBackdropPalette: string[];
  /** Bounding box of foreground pixels */
  trimBounds?: BoundingBox;
}
