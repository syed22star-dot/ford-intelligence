import type {
  AnalyticsResponse,
  BatchPredictResponse,
  BenchmarkEvaluateResponse,
  CanonicalValuationResponse,
  CompareResponse,
  DeepAnalyticsResponse,
  EvaluationResponse,
  EvidenceSummaryResponse,
  Filters,
  HoldoutBenchmarkRow,
  ListingRow,
  MetadataResponse,
  PredictExplainResponse,
  PredictResponse,
  QualityResponse,
  ResidualsResponse,
  VehicleCatalogItem,
  VehiclePredictionInput,
  VehicleProfileResponse,
  VehiclesCatalogResponse,
} from "./types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "") || "http://127.0.0.1:8000";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function formatApiErrorDetail(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== "object") return fallback;
  const detail = (payload as { detail?: unknown }).detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        if (item && typeof item === "object") {
          const obj = item as { loc?: Array<string | number>; msg?: string };
          const loc = Array.isArray(obj.loc) ? obj.loc.filter((v) => v !== "body").join(".") : "";
          return loc ? `${loc}: ${obj.msg ?? "Invalid value"}` : String(obj.msg ?? "Invalid value");
        }
        return String(item);
      })
      .join(" | ");
  }
  return fallback;
}

const TRANSIENT_COLD_START_STATUSES = new Set([502, 503, 504]);
const COLD_START_BACKOFF_MS = [2000, 4000, 6000];

function waitMs(ms: number, signal?: AbortSignal): Promise<void> {
  if (!signal) return new Promise((resolve) => setTimeout(resolve, ms));
  if (signal.aborted) return Promise.reject(new DOMException("Aborted", "AbortError"));
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function requestJson<T>(
  path: string,
  options?: RequestInit & { timeoutMs?: number; maxAttempts?: number }
): Promise<T> {
  const externalSignal = options?.signal;
  const maxAttempts = options?.maxAttempts ?? 4;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (externalSignal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
    const timeout = setTimeout(
      () => controller.abort(new Error("Request timed out waiting for analytics server")),
      options?.timeoutMs ?? 65000
    );
    try {
      const res = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          ...(options?.headers || {}),
        },
      });
      if (!res.ok) {
        if (TRANSIENT_COLD_START_STATUSES.has(res.status) && attempt < maxAttempts) {
          await waitMs(COLD_START_BACKOFF_MS[Math.min(attempt - 1, COLD_START_BACKOFF_MS.length - 1)], externalSignal ?? undefined);
          continue;
        }
        let body: unknown = null;
        try {
          body = await res.json();
        } catch {
          // fallback text
        }
        throw new ApiError(res.status, formatApiErrorDetail(body, `Request failed (${res.status})`));
      }
      return (await res.json()) as T;
    } catch (err) {
      if (externalSignal?.aborted || (err instanceof DOMException && err.name === "AbortError")) {
        throw err;
      }
      if (err instanceof ApiError && !TRANSIENT_COLD_START_STATUSES.has(err.status)) {
        throw err;
      }
      lastError = err;
      if (attempt < maxAttempts) {
        await waitMs(COLD_START_BACKOFF_MS[Math.min(attempt - 1, COLD_START_BACKOFF_MS.length - 1)], externalSignal ?? undefined);
        continue;
      }
    } finally {
      clearTimeout(timeout);
      if (externalSignal) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Analytics backend did not respond after cold-start retries.");
}

async function downloadBlob(path: string, body: unknown, filename: string): Promise<void> {
  let res: Response | null = null;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (TRANSIENT_COLD_START_STATUSES.has(res.status) && attempt < 2) {
      await waitMs(2500);
      continue;
    }
    break;
  }
  if (!res) throw new Error("Failed to reach analytics server for download.");
  if (!res.ok) {
    let errBody: unknown = null;
    try {
      errBody = await res.json();
    } catch {
      // ignore
    }
    throw new ApiError(res.status, formatApiErrorDetail(errBody, `Download failed (${res.status})`));
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const MAX_POST_READ_CACHE = 24;
const immutableReadCache = new Map<string, Promise<unknown>>();
const postReadCache = new Map<string, Promise<unknown>>();

function withAbortRace<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener("abort", onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      }
    );
  });
}

function cachedRead<T>(
  cache: Map<string, Promise<unknown>>,
  key: string,
  loader: () => Promise<T>,
  maxEntries?: number,
  signal?: AbortSignal
): Promise<T> {
  let req = cache.get(key) as Promise<T> | undefined;
  if (!req) {
    req = loader().catch((err) => {
      cache.delete(key);
      throw err;
    });
    if (maxEntries && cache.size >= maxEntries) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(key, req);
  }
  return withAbortRace(req, signal);
}

export const api = {
  health: (opts?: { timeoutMs?: number; maxAttempts?: number; signal?: AbortSignal }) =>
    requestJson<{ status: string; rows: number; selected_model: string }>("/health", opts),
  metadata: () =>
    cachedRead(immutableReadCache, "metadata", () =>
      requestJson<MetadataResponse>("/api/v1/metadata")
    ),
  vehicles: () =>
    cachedRead(immutableReadCache, "vehicles", () =>
      requestJson<VehiclesCatalogResponse>("/api/v1/vehicles")
    ),
  vehicleProfile: (modelName: string, signal?: AbortSignal) =>
    cachedRead(
      immutableReadCache,
      `profile:${modelName.trim().toLowerCase()}`,
      () =>
        requestJson<VehicleProfileResponse>(
          `/api/v1/vehicles/${encodeURIComponent(modelName)}`
        ),
      undefined,
      signal
    ),
  analytics: (filters: Filters, signal?: AbortSignal) => {
    const body = JSON.stringify(filters);
    return cachedRead(
      postReadCache,
      `analytics:${body}`,
      () =>
        requestJson<AnalyticsResponse>("/api/v1/analytics", {
          method: "POST",
          body,
        }),
      MAX_POST_READ_CACHE,
      signal
    );
  },
  deepAnalytics: (filters: Filters, signal?: AbortSignal) => {
    const body = JSON.stringify(filters);
    return cachedRead(
      postReadCache,
      `deep:${body}`,
      () =>
        requestJson<DeepAnalyticsResponse>("/api/v1/analytics/deep", {
          method: "POST",
          body,
        }),
      MAX_POST_READ_CACHE,
      signal
    );
  },
  listings: (
    payload: {
      filters: Filters;
      page: number;
      page_size: number;
      sort_by: "price" | "year" | "mileage" | "model" | "listing_id";
      descending: boolean;
    },
    signal?: AbortSignal
  ) =>
    requestJson<{ total: number; page: number; page_size: number; rows: ListingRow[] }>(
      "/api/v1/listings",
      {
        method: "POST",
        body: JSON.stringify(payload),
        signal,
      }
    ),
  compare: (models: string[]) => {
    const body = JSON.stringify({ models });
    return cachedRead(
      postReadCache,
      `compare:${body}`,
      () =>
        requestJson<CompareResponse>("/api/v1/compare", {
          method: "POST",
          body,
        }),
      MAX_POST_READ_CACHE
    );
  },
  predict: (input: VehiclePredictionInput, signal?: AbortSignal) =>
    requestJson<PredictResponse>("/api/v1/predict", {
      method: "POST",
      body: JSON.stringify(input),
      signal,
    }),
  predictExplain: (input: VehiclePredictionInput, signal?: AbortSignal) =>
    requestJson<PredictExplainResponse>("/api/v1/predict/explain", {
      method: "POST",
      body: JSON.stringify(input),
      signal,
    }),
  predictBatch: (items: Array<Record<string, unknown>>) =>
    requestJson<BatchPredictResponse>("/api/v1/predict/batch", {
      method: "POST",
      body: JSON.stringify({ items }),
      timeoutMs: 60000,
    }),
  holdoutBenchmarks: (params: {
    model?: string;
    classification?: string;
    eligible_only?: boolean;
    listing_id?: number;
    min_abs_gap_pct?: number;
    min_abs_ml_diff?: number;
    priority_preset?: "extreme_above_q3" | "extreme_below_q1" | "ml_divergence" | "insufficient";
    sort_by?: string;
    descending?: boolean;
    page?: number;
    page_size?: number;
  }) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "" && v !== false) qs.set(k, String(v));
    });
    return requestJson<{
      total: number;
      page: number;
      page_size: number;
      coverage_summary: EvidenceSummaryResponse["summary"]["benchmark"];
      anomaly_summary?: {
        total_holdout: number;
        extreme_above_q3_gt20pct: number;
        extreme_below_q1_lt15pct: number;
        ml_cohort_divergence_gt2500: number;
        insufficient_comparables: number;
      };
      rows: HoldoutBenchmarkRow[];
    }>(`/api/v1/benchmark/holdout?${qs.toString()}`);
  },
  holdoutBenchmarkDetail: (listingId: number) =>
    requestJson<HoldoutBenchmarkRow & { reference_population: string; notes: string[] }>(
      `/api/v1/benchmark/holdout/${listingId}`
    ),
  evaluateBenchmark: (
    input: VehiclePredictionInput & {
      asking_price: number;
      reference_population: "train" | "all";
      exclude_listing_id?: number | null;
    },
    signal?: AbortSignal
  ) =>
    requestJson<BenchmarkEvaluateResponse>("/api/v1/benchmark/evaluate", {
      method: "POST",
      body: JSON.stringify(input),
      signal,
    }),
  evaluateValuation: (
    input: Partial<VehiclePredictionInput> & {
      listing_id?: number;
      asking_price?: number | null;
      reference_population?: "train" | "all";
      exclude_listing_id?: number | null;
    },
    signal?: AbortSignal
  ) =>
    requestJson<CanonicalValuationResponse>("/api/v1/valuation/evaluate", {
      method: "POST",
      body: JSON.stringify(input),
      timeoutMs: 45000,
      signal,
    }),
  evaluation: () =>
    cachedRead(immutableReadCache, "evaluation", () =>
      requestJson<EvaluationResponse>("/api/v1/evaluation")
    ),
  residuals: () =>
    cachedRead(immutableReadCache, "residuals", () =>
      requestJson<ResidualsResponse>("/api/v1/evaluation/residuals")
    ),
  quality: () =>
    cachedRead(immutableReadCache, "quality", () =>
      requestJson<QualityResponse>("/api/v1/quality")
    ),
  evidenceSummary: () =>
    cachedRead(immutableReadCache, "evidenceSummary", () =>
      requestJson<EvidenceSummaryResponse>("/api/v1/evidence/summary")
    ),
  exportCsv: (filters: Filters) =>
    downloadBlob("/api/v1/export.csv", filters, "ford-filtered-listings.csv"),
  exportMarkdown: (filters: Filters) =>
    downloadBlob("/api/v1/report.md", filters, "ford-market-report.md"),
  exportPdf: (payload: {
    report_type:
      | "market_overview"
      | "vehicle_valuation"
      | "vehicle_comparison"
      | "benchmark_deal"
      | "executive_findings"
      | "model_evaluation"
      | "fleet_batch";
    filters?: Filters;
    models?: string[];
    valuation?: Record<string, unknown>;
    benchmark?: Record<string, unknown>;
    batch_summary?: Record<string, unknown>;
    batch_rows?: Array<Record<string, unknown>>;
  }) =>
    downloadBlob(
      "/api/v1/report.pdf",
      payload,
      `ford-intelligence-${payload.report_type.replace(/_/g, "-")}.pdf`
    ),
};

export type { VehicleCatalogItem };
