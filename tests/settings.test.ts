import { beforeEach, describe, expect, it } from 'vitest';
import { QUALITIES, QUALITY_PRESETS } from '../src/game/quality';

const mem = new Map<string, string>();
(globalThis as any).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
};

import { CROSSHAIR_COLORS, DEFAULT_SETTINGS, loadSettings, saveSettings } from '../src/persist';

describe('settings', () => {
  beforeEach(() => mem.clear());

  it('defaults are valid and round-trip', () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    const custom = { ...DEFAULT_SETTINGS, invertY: true, quality: 'low' as const, showFps: true, crosshairColor: '#ff5f6a', crosshairSize: 1.6, crosshairDot: true, fov: 100 };
    saveSettings(custom);
    expect(loadSettings()).toEqual(custom);
  });

  it('old saves without the new fields still load with defaults for them', () => {
    mem.set('sp_settings', JSON.stringify({ sensitivity: 1.4, volume: 0.2, fov: 90 }));
    expect(loadSettings()).toEqual({ ...DEFAULT_SETTINGS, sensitivity: 1.4, volume: 0.2, fov: 90 });
  });

  it('rejects bad values for the new fields', () => {
    mem.set('sp_settings', JSON.stringify({ invertY: 'yes', quality: 'ultra', showFps: 1, crosshairColor: 'red', crosshairSize: 99, crosshairDot: 'true' }));
    const s = loadSettings();
    expect(s.invertY).toBe(false);
    expect(s.quality).toBe(DEFAULT_SETTINGS.quality);
    expect(s.showFps).toBe(false);
    expect(s.crosshairColor).toBe(DEFAULT_SETTINGS.crosshairColor);
    expect(s.crosshairSize).toBe(2); // clamped
    expect(s.crosshairDot).toBe(false);
  });

  it('quality presets get cheaper going down, and the default is a real preset', () => {
    expect(QUALITIES).toEqual(['low', 'medium', 'high']);
    const [lo, mid, hi] = QUALITIES.map((q) => QUALITY_PRESETS[q]);
    expect(lo.shadows).toBe(false);
    expect(mid.shadows && hi.shadows).toBe(true);
    expect(lo.pixelRatio).toBeLessThan(mid.pixelRatio);
    expect(mid.pixelRatio).toBeLessThan(hi.pixelRatio);
    expect(hi.shadowSize).toBeGreaterThanOrEqual(mid.shadowSize);
    expect(QUALITIES).toContain(DEFAULT_SETTINGS.quality);
    expect(CROSSHAIR_COLORS.some((c) => c.id === DEFAULT_SETTINGS.crosshairColor)).toBe(true);
  });
});
