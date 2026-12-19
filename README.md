# Akash Stationery Studio

Offline-capable Windows desktop & web studio built for photo shop workflows: **Passport Photo Studio**, **Collage Maker**, and **Blend Collage** with 300 DPI layered Photoshop (`.psd`) exports, legacy Windows **Print Pictures** dialog support, and one-click GitHub auto-updates.

- **Download Page:** https://sky1337x.github.io/akash-stationery-studio/
- **Releases:** https://github.com/Sky1337x/akash-stationery-studio/releases

## Features

### 1. Passport Photo & Print Sheet Builder
- Official biometric crop presets and custom sizes (mm / inches) with visual head/eye alignment guides.
- On-device AI background removal (`@imgly/background-removal` in a worker thread) with a dedicated edge-refinement worker (tighten, halo decontamination, edge crispness) and backdrop color/gradient swatches.
- Pixel-level studio lighting controls (exposure, shadows, warmth, brightness, contrast, saturation, sharpen/soften).
- Optional **Gemini AI** photo repair, retouching, and outfit edits (configure your API key in `.env` or the in-app **Settings** modal).
- **Print Sheet** builder with `3.5×5 in`, `4×6 in`, `5×7 in`, `A4`, and custom paper sizes, auto-rotate max-fit packing, corner cut marks, customizable border thickness & color, and **300 DPI** JPG, PNG, and **individual-layer PSD** exports.

### 2. Collage Maker & Blend Collage
- **Collage Maker:** Dynamic multi-photo canvas with Aspect-Ratio Auto, Uniform Grid, Fill Width Rows, Hero Left, and Hero Top arrangements; drag-to-swap photos, 8-point resize handlebars, per-frame pan/zoom/rotation, borders, drop shadows, outer glow, and custom blurred background images.
- **Blend Collage:** Soft Gaussian-feathered edges with adjustable overlap/feather softness, optional tinted edge vignette, and optional framed hero photo modes (`Off`, `Frame + Shadow`, `Frame Only`, `Shadow & Opacity`).
- Both export **300 DPI** JPG, PNG, and **individual-layer PSD** (`Background` + each photo on its own layer).

### 3. Windows Desktop App
- Packaged with Electron + local Express server (`electron/main.mjs`, `server/index.mjs`) for full offline shop use and persistent local preferences.
- Clicking **Print** or **Print Sheet** in the Windows desktop app launches the native legacy Windows **Print Pictures** wizard (`WIA.CommonDialog.ShowPhotoPrintingWizard`) with full preview.
- Includes an **Application Updates** panel inside **Settings** powered by `electron-updater` against GitHub Releases.

## Development & Build

### Prerequisites
- Node.js 20+ (22+ recommended)
- Optional: Copy `.env.example` to `.env` and set `GEMINI_API_KEY` (or enter it in the app's **Settings** dialog).

### Commands

```bash
# Start local backend + Vite dev server (http://localhost:5173)
npm run dev

# Type-check TypeScript
npm run typecheck

# Build web bundle into dist/
npm run build

# Build Windows NSIS installer + portable .exe + latest.yml into release/
npm run dist:win
```

## License

Proprietary — Akash Stationery Studio.
