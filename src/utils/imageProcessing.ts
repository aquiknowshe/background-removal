import { ASPECT_RATIO_OPTIONS } from '../constants';
import type {
  BackgroundSettings,
  BoundingBox,
  BrushToolMode,
  RefineSettings,
  StudioPhoto,
} from '../types';

const MAX_WORKING_DIMENSION = 2200;

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

export function createCanvasFromImage(
  img: HTMLImageElement,
  maxDimension = MAX_WORKING_DIMENSION
): HTMLCanvasElement {
  const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(img, 0, 0, width, height);
  return canvas;
}

export async function createCanvasFromBlob(
  blob: Blob,
  targetWidth: number,
  targetHeight: number
): Promise<HTMLCanvasElement> {
  // Fast path: raw image/x-rgba8 output from @imgly/background-removal (skips PNG encode/decode)
  if (blob.type.startsWith('image/x-rgba8')) {
    const widthMatch = /width=(\d+)/.exec(blob.type);
    const heightMatch = /height=(\d+)/.exec(blob.type);
    const rawW = widthMatch ? parseInt(widthMatch[1], 10) : targetWidth;
    const rawH = heightMatch ? parseInt(heightMatch[1], 10) : targetHeight;
    const rawBytes = new Uint8ClampedArray(await blob.arrayBuffer());

    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = rawW;
    srcCanvas.height = rawH;
    const srcCtx = srcCanvas.getContext('2d');
    if (!srcCtx) throw new Error('Canvas 2D context unavailable');
    srcCtx.putImageData(new ImageData(rawBytes, rawW, rawH), 0, 0);

    if (rawW === targetWidth && rawH === targetHeight) {
      return srcCanvas;
    }

    const outCanvas = document.createElement('canvas');
    outCanvas.width = targetWidth;
    outCanvas.height = targetHeight;
    const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });
    if (!outCtx) throw new Error('Canvas 2D context unavailable');
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(srcCanvas, 0, 0, targetWidth, targetHeight);
    return outCanvas;
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    loadImageElement(url)
      .then((img) => {
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('Canvas 2D context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        URL.revokeObjectURL(url);
        resolve(canvas);
      })
      .catch((err) => {
        URL.revokeObjectURL(url);
        reject(err);
      });
  });
}

export function extractAlphaChannel(canvas: HTMLCanvasElement): Uint8ClampedArray {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return new Uint8ClampedArray(canvas.width * canvas.height);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const alpha = new Uint8ClampedArray(canvas.width * canvas.height);
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = data[i * 4 + 3];
  }
  return alpha;
}

export function computeTrimBounds(
  alpha: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = 12
): BoundingBox {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      if (alpha[rowOffset + x] > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { minX: 0, minY: 0, maxX: width - 1, maxY: height - 1 };
  }

  return { minX, minY, maxX, maxY };
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h * 360, s * 100, l * 100];
}

function hslToHex(h: number, s: number, l: number): string {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const k = (n: number) => (n + hn / 30) % 12;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => ln - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex(f(0) * 255, f(8) * 255, f(4) * 255);
}

/**
 * Extracts dominant subject colors and generates harmonious studio backdrop colors.
 */
export function extractPalettes(
  canvas: HTMLCanvasElement,
  alpha: Uint8ClampedArray
): { subjectPalette: string[]; smartBackdropPalette: string[] } {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return {
      subjectPalette: [],
      smartBackdropPalette: ['#f8fafc', '#1e293b', '#ede9fe', '#fef3c7'],
    };
  }

  const { width, height } = canvas;
  const { data } = ctx.getImageData(0, 0, width, height);
  const buckets = new Map<string, { count: number; rSum: number; gSum: number; bSum: number }>();

  const totalPixels = width * height;
  const step = Math.max(1, Math.floor(totalPixels / 12000));

  for (let i = 0; i < totalPixels; i += step) {
    if (alpha[i] < 140) continue;
    const idx = i * 4;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];

    const qr = r >> 5;
    const qg = g >> 5;
    const qb = b >> 5;
    const key = `${qr}-${qg}-${qb}`;
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.count++;
      bucket.rSum += r;
      bucket.gSum += g;
      bucket.bSum += b;
    } else {
      buckets.set(key, { count: 1, rSum: r, gSum: g, bSum: b });
    }
  }

  const sorted = [...buckets.values()]
    .sort((a, b) => b.count - a.count)
    .map((b) => ({
      r: b.rSum / b.count,
      g: b.gSum / b.count,
      b: b.bSum / b.count,
    }));

  const distinct: { r: number; g: number; b: number }[] = [];
  for (const c of sorted) {
    const tooClose = distinct.some(
      (d) => Math.hypot(d.r - c.r, d.g - c.g, d.b - c.b) < 42
    );
    if (!tooClose) {
      distinct.push(c);
      if (distinct.length >= 4) break;
    }
  }

  const subjectPalette = distinct.map((c) => rgbToHex(c.r, c.g, c.b));
  const primary = distinct[0] ?? { r: 120, g: 130, b: 160 };
  const secondary = distinct[1] ?? primary;
  const [h1, s1] = rgbToHsl(primary.r, primary.g, primary.b);
  const [h2, s2] = rgbToHsl(secondary.r, secondary.g, secondary.b);

  const smartBackdropPalette = [
    // Soft tinted studio light
    hslToHex(h1, Math.min(38, Math.max(14, s1 * 0.45)), 92),
    // Complementary soft backdrop
    hslToHex(h1 + 180, Math.min(45, Math.max(18, s1 * 0.5)), 88),
    // Rich dark studio contrast
    hslToHex(h1 + 180, Math.min(35, Math.max(15, s1 * 0.4)), 14),
    // Harmonious warm/cool midtone
    hslToHex(h2 + 35, Math.min(42, Math.max(16, s2 * 0.5)), 82),
    // Deep studio backdrop matching subject
    hslToHex(h1, Math.min(30, Math.max(12, s1 * 0.35)), 20),
  ];

  return { subjectPalette, smartBackdropPalette };
}

/**
 * Applies a brush stroke to the working alpha mask and returns a new Uint8ClampedArray.
 */
export function applyBrushPoints(
  alpha: Uint8ClampedArray,
  width: number,
  height: number,
  points: { x: number; y: number }[],
  radius: number,
  softness: number,
  mode: BrushToolMode
): Uint8ClampedArray {
  if (mode === 'none' || points.length === 0) return alpha;
  const next = new Uint8ClampedArray(alpha);
  const targetVal = mode === 'restore' ? 255 : 0;
  const rSq = radius * radius;
  const innerRadius = radius * Math.max(0, Math.min(0.95, 1 - softness));

  for (const pt of points) {
    const minX = Math.max(0, Math.floor(pt.x - radius));
    const maxX = Math.min(width - 1, Math.ceil(pt.x + radius));
    const minY = Math.max(0, Math.floor(pt.y - radius));
    const maxY = Math.min(height - 1, Math.ceil(pt.y + radius));

    for (let y = minY; y <= maxY; y++) {
      const dy = y - pt.y;
      const rowOffset = y * width;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - pt.x;
        const dSq = dx * dx + dy * dy;
        if (dSq > rSq) continue;

        const d = Math.sqrt(dSq);
        let strength = 1;
        if (d > innerRadius && radius > innerRadius) {
          const t = (d - innerRadius) / (radius - innerRadius);
          // Smoothstep falloff
          strength = 1 - t * t * (3 - 2 * t);
        }

        const idx = rowOffset + x;
        const current = next[idx];
        if (mode === 'restore') {
          next[idx] = Math.max(current, Math.round(current + (targetVal - current) * strength));
        } else {
          next[idx] = Math.min(current, Math.round(current + (targetVal - current) * strength));
        }
      }
    }
  }

  return next;
}

/**
 * Builds the transparent foreground cutout canvas from originalCanvas + workingAlpha.
 */
export function buildForegroundCanvas(
  originalCanvas: HTMLCanvasElement,
  workingAlpha: Uint8ClampedArray,
  featherPx: number,
  edgeContrast: number
): HTMLCanvasElement {
  const { width, height } = originalCanvas;
  const origCtx = originalCanvas.getContext('2d', { willReadFrequently: true });

  const outCanvas = document.createElement('canvas');
  outCanvas.width = width;
  outCanvas.height = height;
  const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });

  if (!origCtx || !outCtx) return outCanvas;

  const origData = origCtx.getImageData(0, 0, width, height).data;
  const outImageData = outCtx.createImageData(width, height);
  const outData = outImageData.data;

  // Compute adjusted alpha with edgeContrast (-50..50)
  // Negative expands/softens edges, positive tightens/chokes halos
  const contrastFactor = 1 + (edgeContrast / 50) * 1.4;
  const shift = (edgeContrast / 50) * 45;

  const len = width * height;
  for (let i = 0; i < len; i++) {
    const p = i * 4;
    let a = workingAlpha[i];
    if (edgeContrast !== 0 && a > 0 && a < 255) {
      a = Math.max(0, Math.min(255, Math.round((a - 128) * contrastFactor + 128 - shift)));
    } else if (edgeContrast > 0 && a === 255) {
      a = 255;
    }

    if (a === 0) {
      outData[p] = 0;
      outData[p + 1] = 0;
      outData[p + 2] = 0;
      outData[p + 3] = 0;
      continue;
    }

    outData[p] = origData[p];
    outData[p + 1] = origData[p + 1];
    outData[p + 2] = origData[p + 2];
    outData[p + 3] = a;
  }

  outCtx.putImageData(outImageData, 0, 0);

  if (featherPx > 0.25) {
    // Blur only the alpha mask via a dedicated mask canvas, then apply source-in composite
    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = width;
    maskCanvas.height = height;
    const maskCtx = maskCanvas.getContext('2d');
    if (maskCtx) {
      maskCtx.filter = `blur(${featherPx.toFixed(1)}px)`;
      maskCtx.drawImage(outCanvas, 0, 0);
      maskCtx.filter = 'none';

      // Build RGB-preserved image masked by blurred alpha
      const rgbCanvas = document.createElement('canvas');
      rgbCanvas.width = width;
      rgbCanvas.height = height;
      const rgbCtx = rgbCanvas.getContext('2d');
      if (rgbCtx) {
        rgbCtx.drawImage(originalCanvas, 0, 0);
        // Overwrite with sharp AI RGB where present
        rgbCtx.drawImage(outCanvas, 0, 0);

        const finalCanvas = document.createElement('canvas');
        finalCanvas.width = width;
        finalCanvas.height = height;
        const finalCtx = finalCanvas.getContext('2d');
        if (finalCtx) {
          finalCtx.drawImage(maskCanvas, 0, 0);
          finalCtx.globalCompositeOperation = 'source-in';
          finalCtx.drawImage(rgbCanvas, 0, 0);
          return finalCanvas;
        }
      }
    }
  }

  return outCanvas;
}

export function computeOutputGeometry(
  photoWidth: number,
  photoHeight: number,
  trimBounds: BoundingBox | undefined,
  refine: RefineSettings
): {
  srcX: number;
  srcY: number;
  srcW: number;
  srcH: number;
  outW: number;
  outH: number;
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
} {
  let srcX = 0;
  let srcY = 0;
  let srcW = photoWidth;
  let srcH = photoHeight;

  if (refine.autoTrim && trimBounds) {
    const bw = Math.max(1, trimBounds.maxX - trimBounds.minX + 1);
    const bh = Math.max(1, trimBounds.maxY - trimBounds.minY + 1);
    srcX = trimBounds.minX;
    srcY = trimBounds.minY;
    srcW = bw;
    srcH = bh;
  }

  const padFactor = refine.autoTrim ? refine.trimPadding / 100 : 0;
  const padPx = Math.round(Math.max(srcW, srcH) * padFactor);
  const contentW = srcW + padPx * 2;
  const contentH = srcH + padPx * 2;

  const preset = ASPECT_RATIO_OPTIONS.find((o) => o.id === refine.aspectRatio);
  const targetRatio = preset?.ratio ?? null;

  let outW = contentW;
  let outH = contentH;

  if (targetRatio) {
    const currentRatio = contentW / contentH;
    if (currentRatio > targetRatio) {
      outW = contentW;
      outH = Math.round(contentW / targetRatio);
    } else {
      outH = contentH;
      outW = Math.round(contentH * targetRatio);
    }
  }

  const drawX = Math.round((outW - srcW) / 2);
  const drawY = Math.round((outH - srcH) / 2);

  return {
    srcX,
    srcY,
    srcW,
    srcH,
    outW: Math.max(1, outW),
    outH: Math.max(1, outH),
    drawX,
    drawY,
    drawW: srcW,
    drawH: srcH,
  };
}

export async function renderCompositeCanvas(
  photo: StudioPhoto,
  foregroundCanvas: HTMLCanvasElement,
  bg: BackgroundSettings,
  refine: RefineSettings,
  customBgImg?: HTMLImageElement | null
): Promise<HTMLCanvasElement> {
  const geom = computeOutputGeometry(photo.width, photo.height, photo.trimBounds, refine);
  const canvas = document.createElement('canvas');
  canvas.width = geom.outW;
  canvas.height = geom.outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // 1. Background layer
  if (bg.mode === 'solid') {
    ctx.fillStyle = bg.solidColor;
    ctx.fillRect(0, 0, geom.outW, geom.outH);
  } else if (bg.mode === 'gradient') {
    const rad = ((bg.gradient.angle - 90) * Math.PI) / 180;
    const cx = geom.outW / 2;
    const cy = geom.outH / 2;
    const len = Math.hypot(geom.outW, geom.outH) / 2;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * len,
      cy - Math.sin(rad) * len,
      cx + Math.cos(rad) * len,
      cy + Math.sin(rad) * len
    );
    grad.addColorStop(0, bg.gradient.from);
    grad.addColorStop(1, bg.gradient.to);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, geom.outW, geom.outH);
  } else if (bg.mode === 'blur' && photo.originalCanvas) {
    ctx.save();
    // Scale slightly outward to avoid transparent edge artifacts from CSS-style blur
    const bleed = Math.max(24, bg.blurAmount * 2);
    ctx.filter = `blur(${bg.blurAmount}px)`;
    const scale = Math.max(geom.outW / photo.width, geom.outH / photo.height);
    const dw = photo.width * scale + bleed * 2;
    const dh = photo.height * scale + bleed * 2;
    const dx = (geom.outW - dw) / 2;
    const dy = (geom.outH - dh) / 2;
    ctx.drawImage(photo.originalCanvas, dx, dy, dw, dh);
    ctx.restore();
  } else if (bg.mode === 'image' && customBgImg) {
    const imgRatio = customBgImg.naturalWidth / customBgImg.naturalHeight;
    const outRatio = geom.outW / geom.outH;
    let dw = geom.outW;
    let dh = geom.outH;
    if (imgRatio > outRatio) {
      dh = geom.outH;
      dw = geom.outH * imgRatio;
    } else {
      dw = geom.outW;
      dh = geom.outW / imgRatio;
    }
    ctx.drawImage(customBgImg, (geom.outW - dw) / 2, (geom.outH - dh) / 2, dw, dh);
  }

  // 2. Foreground cutout with optional studio drop shadow
  ctx.save();
  if (bg.dropShadow) {
    const scaleRef = Math.max(geom.outW, geom.outH) / 1000;
    ctx.shadowColor = `rgba(0, 0, 0, ${bg.shadowOpacity})`;
    ctx.shadowBlur = Math.max(4, bg.shadowBlur * scaleRef);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(4, bg.shadowBlur * 0.35 * scaleRef);
  }
  ctx.drawImage(
    foregroundCanvas,
    geom.srcX,
    geom.srcY,
    geom.srcW,
    geom.srcH,
    geom.drawX,
    geom.drawY,
    geom.drawW,
    geom.drawH
  );
  ctx.restore();

  return canvas;
}
