import type { AspectRatioPreset, BackgroundSettings, GradientPreset, RefineSettings } from './types';

export const SOLID_PRESETS = [
  '#ffffff',
  '#f4f4f5',
  '#18181b',
  '#09090b',
  '#fef3c7',
  '#dbeafe',
  '#fce7f3',
  '#dcfce7',
  '#ede9fe',
  '#ffedd5',
];

export const GRADIENT_PRESETS: GradientPreset[] = [
  { id: 'studio-slate', name: 'Studio Slate', from: '#1e293b', to: '#0f172a', angle: 135 },
  { id: 'soft-pearl', name: 'Soft Pearl', from: '#ffffff', to: '#e4e4e7', angle: 160 },
  { id: 'violet-mist', name: 'Violet Mist', from: '#4c1d95', to: '#0ea5e9', angle: 135 },
  { id: 'peach-glow', name: 'Peach Glow', from: '#ffedd5', to: '#fecdd3', angle: 135 },
  { id: 'mint-breeze', name: 'Mint Breeze', from: '#d1fae5', to: '#cffafe', angle: 135 },
  { id: 'sunset-amber', name: 'Sunset Amber', from: '#f97316', to: '#db2777', angle: 135 },
  { id: 'midnight-aurora', name: 'Aurora', from: '#0f172a', to: '#312e81', angle: 145 },
  { id: 'ocean-deep', name: 'Ocean Deep', from: '#0284c7', to: '#1e1b4b', angle: 150 },
];

export const DEFAULT_BACKGROUND_SETTINGS: BackgroundSettings = {
  mode: 'transparent',
  solidColor: '#ffffff',
  gradient: GRADIENT_PRESETS[1],
  blurAmount: 18,
  customImageUrl: null,
  dropShadow: false,
  shadowBlur: 28,
  shadowOpacity: 0.35,
};

export const DEFAULT_REFINE_SETTINGS: RefineSettings = {
  feather: 0,
  edgeContrast: 0,
  autoTrim: false,
  trimPadding: 6,
  aspectRatio: 'original',
};

export const ASPECT_RATIO_OPTIONS: { id: AspectRatioPreset; label: string; ratio: number | null }[] = [
  { id: 'original', label: 'Original', ratio: null },
  { id: '1:1', label: '1:1 Square', ratio: 1 },
  { id: '4:5', label: '4:5 Portrait', ratio: 4 / 5 },
  { id: '16:9', label: '16:9 Wide', ratio: 16 / 9 },
  { id: '9:16', label: '9:16 Story', ratio: 9 / 16 },
];

export const SAMPLE_PHOTOS = [
  {
    id: 'sample-sneaker',
    name: 'Sneaker.jpg',
    label: 'Product',
    url: '/samples/sneaker.jpg',
  },
  {
    id: 'sample-portrait',
    name: 'Corgi.jpg',
    label: 'Pet & Fur',
    url: '/samples/portrait.jpg',
  },
  {
    id: 'sample-product',
    name: 'Ceramics.jpg',
    label: 'Studio Object',
    url: '/samples/product.jpg',
  },
];
