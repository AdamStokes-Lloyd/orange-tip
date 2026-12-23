// Keep geometry and feeding contacts identical across devices. Only the
// drawing distance of small ground details, shadows and pixel density vary.
export const quality = {
  performance: { pixelRatio: 1, shadowSize: 0, detailRadius: 6 },
  high: { pixelRatio: 1.5, shadowSize: 1024, detailRadius: 9 },
  ultra: { pixelRatio: 2, shadowSize: 2048, detailRadius: 14 },
};
export type Quality = keyof typeof quality;
export function readQuality(): Quality {
  try {
    const saved = window.localStorage.getItem('orange-tip.quality');
    if (saved === 'performance' || saved === 'ultra') return saved;
  } catch {
    // Storage is optional in private browsing.
  }
  return 'high';
}
