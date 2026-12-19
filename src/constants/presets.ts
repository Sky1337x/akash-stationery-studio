import type {
  BackgroundSettings,
  CropTransform,
  GeminiQuickAction,
  LightingSettings,
  PaperSize,
  PassportPreset,
} from '../types';

export const PASSPORT_PRESETS: PassportPreset[] = [
  {
    id: 'india-35x45',
    name: 'India Passport / Visa',
    region: '35 × 45 mm',
    widthMm: 35,
    heightMm: 45,
    dpi: 300,
    crownTopRatio: 0.11,
    eyeLineRatio: 0.44,
    chinBottomRatio: 0.78,
    note: 'Standard 35×45 mm (413×531 px @ 300 DPI). Plain white or light background.',
  },
  {
    id: 'us-2x2',
    name: 'US Passport / OCI / Visa',
    region: '2 × 2 in (51 × 51 mm)',
    widthMm: 50.8,
    heightMm: 50.8,
    dpi: 300,
    crownTopRatio: 0.12,
    eyeLineRatio: 0.42,
    chinBottomRatio: 0.76,
    note: 'Square 2×2 inch (600×600 px @ 300 DPI). White background required.',
  },
  {
    id: 'uk-eu-35x45',
    name: 'UK / EU / Schengen',
    region: '35 × 45 mm',
    widthMm: 35,
    heightMm: 45,
    dpi: 300,
    crownTopRatio: 0.10,
    eyeLineRatio: 0.45,
    chinBottomRatio: 0.80,
    note: '35×45 mm biometric format. Light grey or cream/white background.',
  },
  {
    id: 'canada-50x70',
    name: 'Canada Passport',
    region: '50 × 70 mm',
    widthMm: 50,
    heightMm: 70,
    dpi: 300,
    crownTopRatio: 0.14,
    eyeLineRatio: 0.42,
    chinBottomRatio: 0.68,
    note: '50×70 mm (591×827 px @ 300 DPI). Plain white or light background.',
  },
  {
    id: 'stamp-25x30',
    name: 'Stamp Size (India)',
    region: '25 × 30 mm',
    widthMm: 25,
    heightMm: 30,
    dpi: 300,
    crownTopRatio: 0.11,
    eyeLineRatio: 0.44,
    chinBottomRatio: 0.79,
    note: 'Compact 25×30 mm stamp photo (295×354 px @ 300 DPI).',
  },
  {
    id: 'custom',
    name: 'Custom Size',
    region: 'Custom mm',
    widthMm: 35,
    heightMm: 45,
    dpi: 300,
    crownTopRatio: 0.11,
    eyeLineRatio: 0.44,
    chinBottomRatio: 0.78,
    note: 'Set your own width and height in millimeters.',
  },
];

export const PAPER_SIZES: PaperSize[] = [
  { id: '3.5x5', name: '3.5 × 5 in (3R)', widthMm: 127.0, heightMm: 88.9 },
  { id: '4x6', name: '4 × 6 in (4R / Postcard)', widthMm: 152.4, heightMm: 101.6 },
  { id: '5x7', name: '5 × 7 in (5R)', widthMm: 177.8, heightMm: 127.0 },
  { id: 'a4', name: 'A4 (210 × 297 mm)', widthMm: 210, heightMm: 297 },
  { id: 'letter', name: 'US Letter (8.5 × 11 in)', widthMm: 215.9, heightMm: 279.4 },
  { id: 'custom', name: 'Custom Sheet Size', widthMm: 177.8, heightMm: 127.0 },
];

export const BACKDROP_SWATCHES = [
  { label: 'Pure White', color: '#FFFFFF' },
  { label: 'Studio Off-White', color: '#F6F7F9' },
  { label: 'Passport Blue', color: '#DCEBFA' },
  { label: 'Sky Blue', color: '#CFE3F7' },
  { label: 'Light Grey', color: '#E5E7EB' },
  { label: 'Red (Visa)', color: '#C81E1E' },
];

export const DEFAULT_CROP: CropTransform = {
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  rotation: 0,
  flipH: false,
};

export const DEFAULT_BACKGROUND: BackgroundSettings = {
  removed: false,
  bgColor: '#FFFFFF',
  edgeFeather: 0.5,
  edgeTighten: 1.0,
  edgeDecontaminate: 75,
  edgeCrispness: 35,
  bgModel: 'isnet_fp16',
};

export const DEFAULT_LIGHTING: LightingSettings = {
  brightness: 0,
  contrast: 0,
  exposure: 0,
  shadows: 0,
  warmth: 0,
  saturation: 0,
  sharpness: 0,
  soften: 0,
};

export const LIGHTING_PRESETS: Array<{ id: string; label: string; values: LightingSettings }> = [
  {
    id: 'original',
    label: 'Original',
    values: { ...DEFAULT_LIGHTING },
  },
  {
    id: 'studio',
    label: 'Bright Studio',
    values: {
      brightness: 10,
      contrast: 8,
      exposure: 12,
      shadows: 18,
      warmth: 2,
      saturation: 4,
      sharpness: 18,
      soften: 12,
    },
  },
  {
    id: 'natural',
    label: 'Warm Natural',
    values: {
      brightness: 6,
      contrast: 5,
      exposure: 6,
      shadows: 12,
      warmth: 10,
      saturation: 6,
      sharpness: 10,
      soften: 15,
    },
  },
  {
    id: 'crisp',
    label: 'Crisp ID',
    values: {
      brightness: 5,
      contrast: 14,
      exposure: 8,
      shadows: 14,
      warmth: 0,
      saturation: 2,
      sharpness: 32,
      soften: 0,
    },
  },
];

export const GEMINI_MODELS = [
  { id: 'gemini-3.1-flash-lite-image', label: 'Gemini 3.1 Flash Lite Image (Fast)' },
  { id: 'gemini-nano-banana-2.1', label: 'Nano Banana 2.1 (Balanced Edit)' },
  { id: 'gemini-nano-banana-3', label: 'Nano Banana 3 (High Quality)' },
];

export const GEMINI_QUICK_ACTIONS: GeminiQuickAction[] = [
  {
    id: 'even-lighting',
    label: 'Fix Shadows & Studio Lighting',
    description: 'Removes harsh face/neck shadows and balances studio illumination.',
    prompt:
      'Balance the lighting on this portrait to look like soft, even professional passport studio lighting. Remove harsh shadows under the eyes, nose, and chin, and fix uneven exposure while keeping natural skin texture and exact facial identity.',
  },
  {
    id: 'retouch',
    label: 'Clean Blemishes & Flyaways',
    description: 'Subtle skin cleanup, reduce shine, and tidy stray hair.',
    prompt:
      'Perform a natural, subtle passport-photo retouch: gently reduce temporary blemishes, oil shine, and stray flyaway hairs around the head, while keeping natural pores, moles, and exact facial features unchanged.',
  },
  {
    id: 'white-bg',
    label: 'Studio White Backdrop',
    description: 'Replaces cluttered background cleanly with even studio white.',
    prompt:
      'Replace the entire background with a clean, uniform, shadow-free pure white (#FFFFFF) passport studio background. Keep hair edges, ears, and shoulders crisp and natural without altering the person.',
  },
  {
    id: 'formal-attire',
    label: 'Formal Blazer / Collar',
    description: 'Upgrades casual top into neat dark formal attire.',
    prompt:
      'Replace the person’s clothing below the neck with a neat, tailored dark navy or charcoal formal blazer and crisp white collared shirt suitable for an official passport photo. Keep the face, neck, hair, and pose completely unchanged.',
  },
  {
    id: 'sharpen-restore',
    label: 'Enhance & Deblur',
    description: 'Improves focus, clarity, and detail on soft or low-res photos.',
    prompt:
      'Enhance clarity, sharpness, and fine detail on this portrait to make it crisp and high-resolution for a 300 DPI passport print, without over-smoothing or changing facial likeness.',
  },
];
