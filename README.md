# Dissolve My Background Studio — Free AI Background Remover

A fast, 100% free, privacy-first AI background removal web studio. All AI segmentation runs directly inside the user's browser via WebGPU / WebAssembly (`@imgly/background-removal` + `onnxruntime-web`) — no backend server, no API keys, no usage limits, and photos never leave the user's device.

## Smart Features

- **On-Device AI Segmentation**: Supports **Fast** (`isnet_quint8`) and **HD Precision** (`isnet_fp16`) models with automatic WebGPU acceleration and WASM fallback.
- **Smart Subject Palette**: Automatically extracts dominant colors from the isolated subject and suggests harmonious studio backdrop colors.
- **Interactive Before/After Compare**: Draggable split slider + zoom and pan controls.
- **Touch-up Brush & Edge Refinement**: Manual **Erase** and **Restore** brush with adjustable size, softness, Undo/Redo (`Ctrl+Z` / `Ctrl+Shift+Z`), edge feathering, and halo choke.
- **Studio Backdrops & Portrait Bokeh**: Transparent, blurred original background (depth bokeh), solid colors, gradients, custom image upload, and realistic studio drop shadows.
- **Smart Auto-Trim & Aspect Ratios**: One-click transparent margin trimming with adjustable padding and `1:1`, `4:5`, `16:9`, `9:16` framing.
- **Batch Queue & Flexible Export**: Drop multiple photos or paste (`Ctrl+V`) from clipboard; export PNG, WebP, or JPEG, or copy directly to clipboard.

## Local Development

```bash
npm install
npm run dev
```

## Build for Production

```bash
npm run build
```

This generates a static bundle in `dist/` that can be deployed for free anywhere.

## Deploy in Seconds

- **Vercel**: Run `npx vercel` or import the repo — `vercel.json` is pre-configured.
- **Netlify**: Drag and drop the `dist/` folder or connect your repo — `netlify.toml` is pre-configured.
- **Cloudflare Pages**: Build command `npm run build`, output directory `dist`.
