import type { Config } from '@imgly/background-removal';
import type { QualityModel } from '../types';

export interface RemovalProgress {
  progress: number;
  stage: string;
}

export async function detectWebGpuSupport(): Promise<boolean> {
  try {
    const nav = navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<unknown | null> };
    };
    if (!nav.gpu) return false;
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

function mapProgressStage(
  key: string,
  current: number,
  total: number
): RemovalProgress {
  const ratio = total > 0 ? Math.min(1, Math.max(0, current / total)) : 0;
  const pct = Math.round(ratio * 100);

  if (key.startsWith('fetch:')) {
    const isWasm = key.includes('wasm');
    return {
      progress: Math.max(15, Math.min(60, Math.round(ratio * 60))),
      stage: isWasm
        ? `Loading AI runtime (${pct}%)`
        : `Downloading AI model (${pct}%) — cached after 1st run`,
    };
  }

  if (key === 'compute:decode') {
    return { progress: 65, stage: 'Preparing AI tensor…' };
  }

  if (key.startsWith('compute:inference')) {
    return {
      progress: Math.max(72, 65 + Math.round(ratio * 25)),
      stage: 'Segmenting subject…',
    };
  }

  if (key.startsWith('compute:')) {
    return {
      progress: 92 + Math.round(ratio * 6),
      stage: 'Refining alpha matte…',
    };
  }

  return {
    progress: Math.max(15, pct),
    stage: 'Processing image…',
  };
}

let cachedWebGpu: boolean | null = null;
async function getUseGpu(): Promise<boolean> {
  if (cachedWebGpu === null) {
    cachedWebGpu = await detectWebGpuSupport();
  }
  return cachedWebGpu;
}

function buildConfig(
  model: QualityModel,
  device: 'gpu' | 'cpu',
  onProgress?: (info: RemovalProgress) => void
): Config {
  return {
    model,
    device,
    proxyToWorker: false,
    rescale: false,
    output: {
      format: 'image/x-rgba8',
      quality: 1,
    },
    ...(onProgress
      ? {
          progress: (key: string, current: number, total: number) => {
            onProgress(mapProgressStage(key, current, total));
          },
        }
      : {}),
  };
}

function canvasToRgbaBlob(canvas: HTMLCanvasElement): Blob {
  const maxDim = 1024;
  const scale = Math.min(1, maxDim / Math.max(canvas.width, canvas.height));
  const w = Math.max(1, Math.round(canvas.width * scale));
  const h = Math.max(1, Math.round(canvas.height * scale));

  let srcCanvas = canvas;
  if (w !== canvas.width || h !== canvas.height) {
    srcCanvas = document.createElement('canvas');
    srcCanvas.width = w;
    srcCanvas.height = h;
    const sCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
    if (sCtx) {
      sCtx.drawImage(canvas, 0, 0, w, h);
    }
  }

  const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  const imageData = ctx.getImageData(0, 0, w, h);
  return new Blob([imageData.data], {
    type: `image/x-rgba8; width=${w}; height=${h}`,
  });
}

const preloadedModels = new Set<QualityModel>();
let warmupPromise: Promise<boolean> | null = null;

export async function warmUpModel(model: QualityModel): Promise<boolean> {
  if (preloadedModels.has(model)) return true;
  if (warmupPromise) return warmupPromise;

  warmupPromise = (async () => {
    try {
      const { preload } = await import('@imgly/background-removal');
      const useGpu = await getUseGpu();
      try {
        await preload(buildConfig(model, useGpu ? 'gpu' : 'cpu'));
        preloadedModels.add(model);
        return true;
      } catch (gpuErr) {
        console.warn('WebGPU warmup failed, trying WASM CPU:', gpuErr);
        if (useGpu) {
          cachedWebGpu = false;
          await preload(buildConfig(model, 'cpu'));
          preloadedModels.add(model);
          return true;
        }
        return false;
      }
    } catch (err) {
      console.warn('Model warmup skipped:', err);
      return false;
    } finally {
      warmupPromise = null;
    }
  })();

  return warmupPromise;
}

export async function runAiBackgroundRemoval(
  sourceCanvas: HTMLCanvasElement,
  model: QualityModel,
  onProgress: (info: RemovalProgress) => void
): Promise<Blob> {
  const { segmentForeground } = await import('@imgly/background-removal');
  const rgbaBlob = canvasToRgbaBlob(sourceCanvas);
  const useGpu = await getUseGpu();

  if (useGpu) {
    try {
      onProgress({ progress: 35, stage: 'Initializing WebGPU AI…' });
      const result = await segmentForeground(
        rgbaBlob,
        buildConfig(model, 'gpu', onProgress)
      );
      preloadedModels.add(model);
      return result;
    } catch (gpuError) {
      console.warn(
        'WebGPU background removal failed, falling back to WASM CPU:',
        gpuError
      );
      cachedWebGpu = false;
      onProgress({ progress: 25, stage: 'Switching to WASM engine…' });
    }
  }

  onProgress({ progress: 35, stage: 'Running WASM AI…' });
  const result = await segmentForeground(
    rgbaBlob,
    buildConfig(model, 'cpu', onProgress)
  );
  preloadedModels.add(model);
  return result;
}
