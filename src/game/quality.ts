export type Quality = 'low' | 'medium' | 'high';

export interface QualityPreset {
  label: string;
  desc: string;
  shadows: boolean;
  shadowSize: number;
  /** upper bound for the renderer pixel ratio (the device ratio is used when lower) */
  pixelRatio: number;
}

export const QUALITY_PRESETS: Record<Quality, QualityPreset> = {
  low: { label: 'LOW', desc: 'No shadows, native resolution. Best for older laptops.', shadows: false, shadowSize: 1024, pixelRatio: 1 },
  medium: { label: 'MEDIUM', desc: 'Soft shadows, slightly reduced resolution on sharp screens.', shadows: true, shadowSize: 1024, pixelRatio: 1.5 },
  high: { label: 'HIGH', desc: 'Full-resolution shadows and sharpest image.', shadows: true, shadowSize: 2048, pixelRatio: 2 },
};

export const QUALITIES = Object.keys(QUALITY_PRESETS) as Quality[];
