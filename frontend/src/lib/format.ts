import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function fmtNum(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "Unavailable";
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function fmtPct(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "Unavailable";
  return `${value.toFixed(decimals)}%`;
}

export function modelToSlug(model: string): string {
  return model
    .trim()
    .toLowerCase()
    .replace(/\+/g, "-plus")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function slugToModelName(slug: string, availableModels: string[]): string | null {
  const raw = slug.trim().toLowerCase();
  const candidates = raw.startsWith("ford-") ? [raw, raw.slice(5)] : [raw];
  for (const normalized of candidates) {
    const exact = availableModels.find(
      (m) => modelToSlug(m) === normalized || m.toLowerCase() === normalized
    );
    if (exact) return exact;
  }
  return null;
}

export interface HistogramBin {
  center: number;
  start: number;
  end: number;
  count: number;
}

export function buildHistogramBins(
  values: number[],
  binCount: number,
  fixedRange?: [number, number]
): HistogramBin[] {
  const finite = values.filter((v) => Number.isFinite(v));
  const safeBins = Math.max(1, binCount);
  let minVal = fixedRange ? fixedRange[0] : finite.length ? Math.min(...finite) : 0;
  let maxVal = fixedRange ? fixedRange[1] : finite.length ? Math.max(...finite) : 1;
  if (maxVal <= minVal) {
    minVal -= 0.5;
    maxVal += 0.5;
  }
  const step = (maxVal - minVal) / safeBins;
  const bins: HistogramBin[] = Array.from({ length: safeBins }, (_, i) => {
    const start = minVal + i * step;
    const end = start + step;
    return { center: Number(((start + end) * 0.5).toFixed(4)), start, end, count: 0 };
  });
  for (const v of finite) {
    if (v < minVal || v > maxVal) continue;
    const rawIdx = Math.floor((v - minVal) / step);
    const idx = Math.max(0, Math.min(safeBins - 1, rawIdx));
    bins[idx].count += 1;
  }
  return bins;
}
