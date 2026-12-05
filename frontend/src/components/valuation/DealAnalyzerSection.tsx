"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Download,
  Scale,
  Search,
  Sparkles,
} from "lucide-react";
import { EChart } from "@/components/charts/EChart";
import { AnalyticalBrief, Badge, Card, KpiCard, NoticeBanner, SectionHeader } from "@/components/ui/Primitives";
import { useIntelligence } from "@/context/IntelligenceContext";
import { api } from "@/lib/api";
import { fmtNum, modelToSlug } from "@/lib/format";
import { getVehicleMedia } from "@/lib/vehicleMedia";
import { useValuationController } from "@/lib/useDependentSpec";
import { SpecStatusStrip } from "@/components/ui/SpecStatusStrip";
import type {
  BenchmarkEvaluateResponse,
  HoldoutBenchmarkRow,
  MetadataResponse,
  PredictExplainResponse,
} from "@/lib/types";

const SYNTHETIC_DEMO_CASE: {
  model: string;
  year: number;
  transmission: string;
  mileage: number;
  fuelType: string;
  tax: number;
  mpg: number;
  engineSize: number;
  asking_price: number;
  reference_population: "train" | "all";
} = {
  model: "Fiesta",
  year: 2018,
  transmission: "Manual",
  mileage: 8500,
  fuelType: "Petrol",
  tax: 145,
  mpg: 55.4,
  engineSize: 1.0,
  asking_price: 14950,
  reference_population: "train",
};

const SPARSE_CASE_MUSTANG: typeof SYNTHETIC_DEMO_CASE = {
  model: "Mustang",
  year: 2019,
  transmission: "Manual",
  mileage: 5000,
  fuelType: "Petrol",
  tax: 145,
  mpg: 22.8,
  engineSize: 5.0,
  asking_price: 34000,
  reference_population: "train",
};

function classTone(cls: string): "amber" | "green" | "blue" | "neutral" | "red" {
  if (cls === "Above cohort Q3") return "amber";
  if (cls === "Within cohort IQR") return "green";
  if (cls === "Below cohort Q1") return "blue";
  return "neutral";
}

export function DealAnalyzerSection({ embedded = false }: { embedded?: boolean }) {
  const searchParams = useSearchParams();
  const initialModel = searchParams.get("model");
  const { setEstimatorInput, setSelectedModel } = useIntelligence();

  const [tab, setTab] = useState<"custom" | "queue">("custom");
  const [meta, setMeta] = useState<MetadataResponse | null>(null);
  const [form, setForm] = useState(SYNTHETIC_DEMO_CASE);
  const [explainRes, setExplainRes] = useState<PredictExplainResponse | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const evalFetcher = useCallback(
    async (payload: typeof SYNTHETIC_DEMO_CASE, signal: AbortSignal) => {
      const res = await api.evaluateBenchmark(payload, signal);
      api
        .predictExplain(
          {
            model: payload.model,
            year: payload.year,
            transmission: payload.transmission,
            mileage: payload.mileage,
            fuelType: payload.fuelType,
            tax: payload.tax,
            mpg: payload.mpg,
            engineSize: payload.engineSize,
          },
          signal
        )
        .then((ex) => {
          if (!signal.aborted) setExplainRes(ex);
        })
        .catch(() => {
          if (!signal.aborted) setExplainRes(null);
        });
      return res;
    },
    []
  );

  const {
    profile,
    status,
    result: evalRes,
    errorMsg: evalErr,
    isDirty,
    dependentOptions,
    precheck,
    executeValuation,
    selectModelAndHydrate,
    applySuggestedValidSpec,
  } = useValuationController<typeof SYNTHETIC_DEMO_CASE, BenchmarkEvaluateResponse>({
    form,
    setForm,
    meta,
    askingPrice: form.asking_price,
    referencePopulation: form.reference_population,
    onModelSync: setSelectedModel,
    fetcher: evalFetcher,
    isSparseResult: (res) => !res.eligible,
  });

  const loadingEval = status === "loading" || status === "validating";

  // Holdout triage queue state
  const [queueModel, setQueueModel] = useState("");
  const [queueClass, setQueueClass] = useState("");
  const [queuePreset, setQueuePreset] = useState<
    "" | "extreme_above_q3" | "extreme_below_q1" | "ml_divergence" | "insufficient"
  >("");
  const [queuePage, setQueuePage] = useState(1);
  const [queueData, setQueueData] = useState<{
    total: number;
    anomaly_summary?: {
      total_holdout: number;
      extreme_above_q3_gt20pct: number;
      extreme_below_q1_lt15pct: number;
      ml_cohort_divergence_gt2500: number;
      insufficient_comparables: number;
    };
    rows: HoldoutBenchmarkRow[];
  }>({ total: 0, rows: [] });
  const [selectedHoldout, setSelectedHoldout] = useState<HoldoutBenchmarkRow | null>(null);

  useEffect(() => {
    api.metadata().then(setMeta).catch(() => {});
  }, []);

  const runEvaluate = useCallback(
    async (payload: typeof form) => {
      setExplainRes(null);
      const res = await executeValuation(payload);
      if (res) {
        setSelectedModel(payload.model);
        setEstimatorInput({
          model: payload.model,
          year: payload.year,
          transmission: payload.transmission,
          mileage: payload.mileage,
          fuelType: payload.fuelType,
          tax: payload.tax,
          mpg: payload.mpg,
          engineSize: payload.engineSize,
        });
      }
      return res;
    },
    [executeValuation, setEstimatorInput, setSelectedModel]
  );

  // Hydrate model-specific specs when navigated from Showroom / Homepage / Fleet (?model=...)
  const hydrateAndEvaluateModel = useCallback(
    async (modelName: string) => {
      setExplainRes(null);
      await selectModelAndHydrate(
        modelName,
        (typical) => {
          const hydrated = {
            model: typical.model,
            year: typical.year,
            transmission: typical.transmission,
            mileage: typical.mileage,
            fuelType: typical.fuelType,
            tax: typical.tax,
            mpg: typical.mpg,
            engineSize: typical.engineSize,
            asking_price: typical.asking_price,
            reference_population: "train" as const,
          };
          setEstimatorInput({
            model: hydrated.model,
            year: hydrated.year,
            transmission: hydrated.transmission,
            mileage: hydrated.mileage,
            fuelType: hydrated.fuelType,
            tax: hydrated.tax,
            mpg: hydrated.mpg,
            engineSize: hydrated.engineSize,
          });
          return hydrated;
        },
        true
      );
    },
    [selectModelAndHydrate, setEstimatorInput]
  );

  useEffect(() => {
    if (initialModel) {
      hydrateAndEvaluateModel(initialModel);
    } else {
      setSelectedModel(SYNTHETIC_DEMO_CASE.model);
      runEvaluate(SYNTHETIC_DEMO_CASE);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialModel]);

  useEffect(() => {
    if (tab !== "queue") return;
    api
      .holdoutBenchmarks({
        model: queueModel || undefined,
        classification: queueClass || undefined,
        priority_preset: queuePreset || undefined,
        page: queuePage,
        page_size: 15,
      })
      .then((res) => setQueueData({ total: res.total, anomaly_summary: res.anomaly_summary, rows: res.rows }))
      .catch(() => {});
  }, [tab, queueModel, queueClass, queuePreset, queuePage]);

  const media = getVehicleMedia(form.model, null);
  const mlPred = evalRes?.ml_estimate?.predicted_price ?? null;
  const bandLo = evalRes?.ml_estimate?.heuristic_band?.lower ?? null;
  const bandHi = evalRes?.ml_estimate?.heuristic_band?.upper ?? null;

  const plotPoints = [
    evalRes?.benchmark_p25,
    evalRes?.benchmark_median,
    evalRes?.benchmark_p75,
    evalRes?.ml_estimate?.peer_segment?.price_p25,
    evalRes?.ml_estimate?.peer_segment?.median_price,
    evalRes?.ml_estimate?.peer_segment?.price_p75,
    mlPred,
    evalRes?.subject.asking_price,
  ].filter((x): x is number => typeof x === "number" && Number.isFinite(x));

  const xMin = plotPoints.length ? Math.max(0, Math.floor(Math.min(...plotPoints) * 0.85)) : 0;
  const xMax = plotPoints.length ? Math.ceil(Math.max(...plotPoints) * 1.1) : 25000;

  return (
    <div className="space-y-5">
      {!embedded ? (
      <SectionHeader
        eyebrow="Experience C · Pricing & Fleet Decision Center"
        title="Deal Analyzer & Comparable Screening Desk"
        description="Benchmark any vehicle specification and asking price against exact 6-feature peers (minimum n = 30 comparables), review concrete peer listings, and isolate holdout outliers."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/estimator?model=${encodeURIComponent(form.model)}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3 py-2 text-xs font-medium text-[#0B2135] hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-100"
            >
              Scenario Estimator <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            {evalRes && precheck.valid && status !== "unsupported" && status !== "error" && !isDirty ? (
              <button
                type="button"
                onClick={async () => {
                  setExportError(null);
                  try {
                    await api.exportPdf({
                      report_type: "benchmark_deal",
                      benchmark: {
                        ...evalRes.subject,
                        reference_population: evalRes.reference_population,
                        comparable_count: evalRes.comparable_count,
                        benchmark_median: evalRes.benchmark_median,
                        benchmark_p25: evalRes.benchmark_p25,
                        benchmark_p75: evalRes.benchmark_p75,
                        ml_estimate: evalRes.ml_estimate?.predicted_price ?? null,
                      },
                    });
                  } catch (err) {
                    setExportError(err instanceof Error ? err.message : "Failed to generate benchmark PDF.");
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#066873]"
              >
                <Download className="h-3.5 w-3.5" /> Benchmark PDF
              </button>
            ) : null}
          </div>
        }
      />
      ) : (<div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-[13.5px] text-slate-600 dark:text-slate-300">Evaluate asking prices against strict 6-feature market peers (n &ge; 30) or inspect holdout triage anomalies.</p>
      <div className="flex flex-wrap gap-2">
            <Link
              href={`/estimator?model=${encodeURIComponent(form.model)}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3 py-2 text-xs font-medium text-[#0B2135] hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-100"
            >
              Scenario Estimator <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            {evalRes && precheck.valid && status !== "unsupported" && status !== "error" && !isDirty ? (
              <button
                type="button"
                onClick={async () => {
                  setExportError(null);
                  try {
                    await api.exportPdf({
                      report_type: "benchmark_deal",
                      benchmark: {
                        ...evalRes.subject,
                        reference_population: evalRes.reference_population,
                        comparable_count: evalRes.comparable_count,
                        benchmark_median: evalRes.benchmark_median,
                        benchmark_p25: evalRes.benchmark_p25,
                        benchmark_p75: evalRes.benchmark_p75,
                        ml_estimate: evalRes.ml_estimate?.predicted_price ?? null,
                      },
                    });
                  } catch (err) {
                    setExportError(err instanceof Error ? err.message : "Failed to generate benchmark PDF.");
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#066873]"
              >
                <Download className="h-3.5 w-3.5" /> Benchmark PDF
              </button>
            ) : null}
          </div>
    </div>)}

      {exportError ? (
        <NoticeBanner tone="red" title="PDF Export Failed">
          {exportError}
        </NoticeBanner>
      ) : null}

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("custom")}
          className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === "custom"
              ? "bg-[#087E8B] text-white shadow-sm"
              : "border border-[#DBE3EC] bg-white text-slate-600 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-300"
          }`}
        >
          Single-Vehicle Evaluator &amp; Peer Evidence
        </button>
        <button
          type="button"
          onClick={() => setTab("queue")}
          className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === "queue"
              ? "bg-[#087E8B] text-white shadow-sm"
              : "border border-[#DBE3EC] bg-white text-slate-600 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-300"
          }`}
        >
          Holdout Triage Queue (Synthetic Demo)
        </button>
      </div>

      {tab === "custom" ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left Configuration Column */}
          <Card className="p-4 lg:col-span-5">
            {media.photoSrc ? (
              <div className="relative mb-3.5 h-36 w-full overflow-hidden rounded-xl bg-slate-900">
                <img
                  src={media.photoSrc}
                  alt={`Ford ${form.model} reference preview`}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#061320]/85 via-transparent to-transparent" />
                <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between text-white">
                  <div>
                    <p className="text-xs font-bold">
                      {form.year} Ford {form.model}
                    </p>
                    <p className="text-[11px] text-slate-200">
                      {form.engineSize.toFixed(1)}L {form.fuelType} · {form.transmission}
                    </p>
                  </div>
                  <Link
                    href={`/showroom/${modelToSlug(form.model)}`}
                    className="rounded-md bg-white/15 px-2 py-1 text-[11px] font-semibold backdrop-blur-sm hover:bg-white/25"
                  >
                    3D Profile &rarr;
                  </Link>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0B2135] dark:text-white">
                <Scale className="h-4 w-4 text-[#087E8B]" /> Subject Vehicle Specification
              </h2>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setForm(SYNTHETIC_DEMO_CASE);
                  runEvaluate(SYNTHETIC_DEMO_CASE);
                }}
                className="rounded-md border border-[#DBE3EC] px-2.5 py-1 text-[11px] font-medium hover:bg-slate-50 dark:border-[#1E3A56] dark:hover:bg-[#132D46]"
              >
                Load Synthetic Demo (Fiesta 2018)
              </button>
              <button
                type="button"
                onClick={() => hydrateAndEvaluateModel(form.model)}
                className="rounded-md border border-[#DBE3EC] px-2.5 py-1 text-[11px] font-medium text-[#087E8B] hover:bg-slate-50 dark:border-[#1E3A56]"
              >
                <Sparkles className="mr-1 inline h-3 w-3" /> Hydrate Typical {form.model}
              </button>
              <button
                type="button"
                onClick={() => {
                  setForm(SPARSE_CASE_MUSTANG);
                  runEvaluate(SPARSE_CASE_MUSTANG);
                }}
                className="rounded-md border border-amber-300 px-2.5 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300"
              >
                Sparse Mustang Example
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runEvaluate(form);
              }}
              className="mt-3.5 space-y-3"
            >
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Model (auto-hydrates spec)</span>
                  <select
                    value={form.model}
                    onChange={(e) => hydrateAndEvaluateModel(e.target.value)}
                    className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                  >
                    {(meta?.prediction_options.model ?? [form.model]).map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Asking Price</span>
                  <input
                    type="number"
                    value={form.asking_price}
                    onChange={(e) => setForm({ ...form, asking_price: Number(e.target.value) })}
                    className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 font-semibold tabular-nums dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Year</span>
                  <input
                    type="number"
                    value={form.year}
                    onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
                    className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 tabular-nums dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Mileage</span>
                  <input
                    type="number"
                    value={form.mileage}
                    onChange={(e) => setForm({ ...form, mileage: Number(e.target.value) })}
                    className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 tabular-nums dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Transmission</span>
                  <select
                    value={form.transmission}
                    onChange={(e) => setForm({ ...form, transmission: e.target.value })}
                    className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                  >
                    {(meta?.prediction_options.transmission ?? ["Manual", "Automatic", "Semi-Auto"]).map(
                      (t) => {
                      const supported = dependentOptions.transmissionsForYearFuel.includes(t);
                      return (
                        <option key={t} value={t}>
                          {supported ? t : `${t} (Not in ${form.year} ${form.model})`}
                        </option>
                      );
                    }
                  )}
                </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Fuel Type</span>
                  <select
                    value={form.fuelType}
                    onChange={(e) => setForm({ ...form, fuelType: e.target.value })}
                    className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                  >
                    {(meta?.prediction_options.fuelType ?? ["Petrol", "Diesel", "Hybrid", "Electric"]).map(
                      (f) => {
                        const supported = dependentOptions.fuelsForYear.includes(f);
                        return (
                          <option key={f} value={f}>
                            {supported ? f : `${f} (Not in ${form.year} ${form.model})`}
                          </option>
                        );
                      }
                    )}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">Engine Size (L)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={form.engineSize}
                    onChange={(e) => setForm({ ...form, engineSize: Number(e.target.value) })}
                    className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 tabular-nums dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-slate-500">MPG / Annual Tax</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      step="0.1"
                      aria-label="MPG"
                      value={form.mpg}
                      onChange={(e) => setForm({ ...form, mpg: Number(e.target.value) })}
                      className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2 py-1.5 tabular-nums dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                    />
                    <input
                      type="number"
                      aria-label="Annual Tax"
                      value={form.tax}
                      onChange={(e) => setForm({ ...form, tax: Number(e.target.value) })}
                      className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2 py-1.5 tabular-nums dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                    />
                  </div>
                </label>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="text-[11px] font-medium text-slate-500">Reference Cohort Split</span>
                <select
                  value={form.reference_population}
                  onChange={(e) =>
                    setForm({ ...form, reference_population: e.target.value as "train" | "all" })
                  }
                  className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                >
                  <option value="train">Permitted k&ge;30 Training Cohorts (Leakage-free)</option>
                  <option value="all">Synthetic Demo Snapshot (1,800 demo rows)</option>
                </select>
              </label>

              <SpecStatusStrip
                status={status}
                model={form.model}
                isDirty={isDirty}
                errorMsg={evalErr}
                dependentOptions={dependentOptions}
                precheck={precheck}
                onSelectYear={(yr) => setForm((prev) => ({ ...prev, year: yr }))}
                onApplySuggested={() =>
                  applySuggestedValidSpec(
                    (sug) => ({
                      model: sug.model,
                      year: sug.year,
                      transmission: sug.transmission,
                      mileage: sug.mileage,
                      fuelType: sug.fuelType,
                      tax: sug.tax,
                      mpg: sug.mpg,
                      engineSize: sug.engineSize,
                      asking_price: sug.asking_price ?? form.asking_price,
                      reference_population: form.reference_population,
                    }),
                    true
                  )
                }
              />

              <button
                type="submit"
                disabled={loadingEval}
                className="w-full rounded-xl bg-[#087E8B] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#066873] disabled:opacity-50"
              >
                {loadingEval ? "Evaluating Comparables..." : "Run Comparable & ML Benchmark"}
              </button>
            </form>
          </Card>

          {/* Right Verdict, Visual Position & Concrete Peer Listings */}
          <div className="space-y-4 lg:col-span-7">
            {evalErr || status === "unsupported" || status === "error" || !precheck.valid ? (
              <NoticeBanner tone="red" title="Benchmark Validation Error — Outputs Cleared">
                <div className="space-y-2">
                  <p>
                    {evalErr ??
                      precheck.reason ??
                      "Unsupported vehicle specification. Previously displayed benchmarks and exports have been cleared."}
                  </p>
                  {profile ? (
                    <button
                      type="button"
                      onClick={() =>
                        applySuggestedValidSpec(
                          (sug) => ({
                            model: sug.model,
                            year: sug.year,
                            transmission: sug.transmission,
                            mileage: sug.mileage,
                            fuelType: sug.fuelType,
                            tax: sug.tax,
                            mpg: sug.mpg,
                            engineSize: sug.engineSize,
                            asking_price: sug.asking_price ?? form.asking_price,
                            reference_population: form.reference_population,
                          }),
                          true
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-md bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                    >
                      Restore Valid {form.model} Specification
                    </button>
                  ) : null}
                </div>
              </NoticeBanner>
            ) : null}

            {evalRes && precheck.valid && status !== "unsupported" && status !== "error" ? (
              <>
                <NoticeBanner
                  tone={
                    evalRes.eligible
                      ? evalRes.classification === "Within cohort IQR"
                        ? "green"
                        : "amber"
                      : "amber"
                  }
                  title={`Decision Classification: ${evalRes.classification}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {evalRes.subject.year} Ford {evalRes.subject.model} · Band{" "}
                      <strong>{evalRes.mileage_band} odo</strong> ·{" "}
                      <strong>{evalRes.comparable_count} peers</strong>{" "}
                      {evalRes.eligible
                        ? `(threshold ≥ ${evalRes.min_comparables_required} met)`
                        : `(below strict min. ${evalRes.min_comparables_required})`}
                    </span>
                    <Badge tone={classTone(evalRes.classification)}>
                      {evalRes.diff_pct !== null
                        ? `${evalRes.diff_pct > 0 ? "+" : ""}${evalRes.diff_pct.toFixed(2)}% vs median`
                        : "Strict Benchmark Abstained"}
                    </Badge>
                  </div>
                  <p className="mt-1.5 font-medium text-[#0B2135] dark:text-slate-100">
                    Recommended Action: {evalRes.recommended_action}
                  </p>
                </NoticeBanner>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <KpiCard
                    label="Asking Price"
                    value={fmtNum(evalRes.subject.asking_price)}
                    subvalue={
                      evalRes.diff_amount !== null
                        ? `${evalRes.diff_amount > 0 ? "+" : ""}${fmtNum(evalRes.diff_amount)} vs peer median`
                        : "Submitted asking"
                    }
                  />
                  <KpiCard
                    label="Cohort Median"
                    value={evalRes.eligible ? fmtNum(evalRes.benchmark_median) : "Abstained"}
                    subvalue={`${evalRes.comparable_count} matched peers`}
                    badge={evalRes.eligible ? "Eligible" : "n < 30"}
                    tone={evalRes.eligible ? "teal" : "amber"}
                  />
                  <KpiCard
                    label="Comparable IQR"
                    value={
                      evalRes.eligible
                        ? `${fmtNum(evalRes.benchmark_p25)}–${fmtNum(evalRes.benchmark_p75)}`
                        : "Abstained"
                    }
                    subvalue="Q1 to Q3 middle spread"
                  />
                  <KpiCard
                    label="ML Benchmark Est."
                    value={mlPred !== null ? fmtNum(mlPred, 2) : "Unavailable"}
                    subvalue={
                      bandLo !== null && bandHi !== null
                        ? `90th pct training OOF band: ${fmtNum(bandLo, 0)}–${fmtNum(bandHi, 0)}`
                        : "Heuristic unavailable"
                    }
                    tone="blue"
                  />
                </div>

                {/* Price Positioning Scale Chart */}
                <Card className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                        {evalRes.eligible
                          ? "Price Position vs Strict 6-Feature Benchmark & ML Estimate"
                          : "Price Position vs Broad 4-Feature Descriptive Peers (Strict Abstained)"}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {evalRes.eligible
                          ? "Strict 6-feature cohort box (model/year/fuel/transmission/engineSize/mileage band; n ≥ 30) compared with ML forecast and asking price"
                          : "Strict 6-feature cohort n < 30; blue reference shows broad descriptive 4-feature spread (ignores engineSize & mileage band) — NOT a strict benchmark"}
                      </p>
                    </div>
                    <Badge tone={evalRes.eligible ? "teal" : "amber"}>
                      {evalRes.eligible ? "Strict 6-Feature Cohort" : "Broad Descriptive Only"}
                    </Badge>
                  </div>
                  <EChart
                    height={165}
                    ariaLabel="Asking price versus cohort quartiles and ML estimate"
                    option={{
                      tooltip: { trigger: "item" },
                      grid: { left: 105, right: 26, top: 14, bottom: 26 },
                      xAxis: {
                        type: "value",
                        min: xMin,
                        max: xMax,
                        axisLabel: { fontSize: 10 },
                      },
                      yAxis: {
                        type: "category",
                        data: [
                          "Subject Asking",
                          "ML Estimate",
                          evalRes.eligible ? "Cohort Median" : "Broad Peer Med",
                          evalRes.eligible ? "Cohort Q3" : "Broad Q3",
                          evalRes.eligible ? "Cohort Q1" : "Broad Q1",
                        ],
                      },
                      series: [
                        {
                          type: "bar",
                          barWidth: 16,
                          data: [
                            {
                              value: evalRes.subject.asking_price,
                              itemStyle: {
                                color:
                                  evalRes.classification === "Above cohort Q3"
                                    ? "#DC2626"
                                    : evalRes.classification === "Within cohort IQR"
                                    ? "#047857"
                                    : "#0F172A",
                              },
                            },
                            {
                              value: mlPred ?? 0,
                              itemStyle: { color: "#087E8B" },
                            },
                            {
                              value:
                                Math.round(
                                  (evalRes.eligible
                                    ? evalRes.benchmark_median
                                    : evalRes.ml_estimate?.peer_segment?.median_price) ?? 0
                                ),
                              itemStyle: { color: "#3478AD" },
                            },
                            {
                              value:
                                Math.round(
                                  (evalRes.eligible
                                    ? evalRes.benchmark_p75
                                    : evalRes.ml_estimate?.peer_segment?.price_p75) ?? 0
                                ),
                              itemStyle: { color: "#93C5FD" },
                            },
                            {
                              value:
                                Math.round(
                                  (evalRes.eligible
                                    ? evalRes.benchmark_p25
                                    : evalRes.ml_estimate?.peer_segment?.price_p25) ?? 0
                                ),
                              itemStyle: { color: "#CBD5E1" },
                            },
                          ],
                          label: {
                            show: true,
                            position: "right",
                            fontSize: 10,
                            formatter: (params: unknown) => {
                              const p = params as { value?: number };
                              return typeof p.value === "number" ? fmtNum(p.value, Number.isInteger(p.value) ? 0 : 2) : "";
                            },
                          },
                        },
                      ],
                    }}
                  />
                </Card>

                {/* Concrete Comparable Peer Listings Table */}
                {evalRes.peer_listings && evalRes.peer_listings.length > 0 ? (
                  <Card className="overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DBE3EC] px-4 py-2.5 dark:border-[#1E3A56]">
                      <div>
                        <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                          Nearest Comparable Listings ({evalRes.peer_listings.length} shown)
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          {evalRes.peer_listings_scope === "exact_6_feature_cohort"
                            ? "Exact 6-feature cohort matches sorted by closest mileage"
                            : "Illustrative broader segment peers only — DOES NOT satisfy strict n ≥ 30 threshold"}
                        </p>
                      </div>
                      <Badge
                        tone={
                          evalRes.peer_listings_scope === "exact_6_feature_cohort" ? "teal" : "amber"
                        }
                      >
                        {evalRes.peer_listings_scope === "exact_6_feature_cohort"
                          ? "Exact Peers"
                          : "Descriptive Only"}
                      </Badge>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#F4F7FA] text-[10px] uppercase text-slate-500 dark:bg-[#0A1B2B]">
                          <tr>
                            <th className="px-3 py-2">ID</th>
                            <th className="px-3 py-2">Spec</th>
                            <th className="px-3 py-2 text-right">Odometer (Units)</th>
                            <th className="px-3 py-2 text-right">MPG</th>
                            <th className="px-3 py-2 text-right">Asking Price</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-[#1E3A56]">
                          {evalRes.peer_listings.slice(0, 8).map((p) => (
                            <tr key={p.listing_id} className="hover:bg-slate-50 dark:hover:bg-[#132D46]">
                              <td className="px-3 py-1.5 font-mono text-[11px] text-slate-500">
                                #{p.listing_id}
                              </td>
                              <td className="px-3 py-1.5 font-medium">
                                {p.year} {p.model} · {p.engineSize.toFixed(1)}L {p.fuelType} ({p.transmission})
                              </td>
                              <td className="px-3 py-1.5 text-right tabular-nums">
                                {fmtNum(p.mileage)}
                              </td>
                              <td className="px-3 py-1.5 text-right tabular-nums">
                                {p.mpg.toFixed(1)}
                              </td>
                              <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-[#087E8B]">
                                {fmtNum(p.price)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                ) : null}

                {/* Compact Sensitivity Drivers Strip */}
                {explainRes?.feature_sensitivities?.length ? (
                  <Card className="p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        Key Local ML Drivers vs Median {form.model} Baseline (
                        {fmtNum(explainRes.model_baseline.predicted_price, 0)})
                      </h3>
                      <span className="text-[11px] text-slate-400">Non-causal single-feature deltas</span>
                    </div>
                    <div className="mt-2.5 grid gap-2 sm:grid-cols-4">
                      {explainRes.feature_sensitivities.slice(0, 4).map((s) => (
                        <div
                          key={s.feature}
                          className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs dark:border-[#1E3A56]"
                        >
                          <span className="block text-[10px] uppercase text-slate-400">{s.feature}</span>
                          <span className="font-semibold">{String(s.subject_value)}</span>
                          <span
                            className={`ml-1.5 text-[11px] font-bold tabular-nums ${
                              s.price_delta_vs_baseline >= 0 ? "text-emerald-700" : "text-rose-600"
                            }`}
                          >
                            {s.price_delta_vs_baseline >= 0 ? "+" : ""}
                            {fmtNum(s.price_delta_vs_baseline, 0)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </Card>
                ) : null}

                {evalRes.warnings.length > 0 ? (
                  <NoticeBanner tone="info" title="Review Policy & Limitations">
                    <ul className="list-disc space-y-0.5 pl-4">
                      {evalRes.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </NoticeBanner>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      ) : (
        /* Holdout Triage Queue */
        <div className="space-y-4">
          {queueData.anomaly_summary ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  {
                    id: "extreme_above_q3" as const,
                    label: "Extreme Above Q3 (>+20%)",
                    count: queueData.anomaly_summary.extreme_above_q3_gt20pct,
                    tone: "border-amber-300 bg-amber-50/70 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200",
                  },
                  {
                    id: "extreme_below_q1" as const,
                    label: "Deep Below Q1 (<-15%)",
                    count: queueData.anomaly_summary.extreme_below_q1_lt15pct,
                    tone: "border-sky-300 bg-sky-50/70 text-sky-900 dark:border-sky-800/60 dark:bg-sky-950/30 dark:text-sky-200",
                  },
                  {
                    id: "ml_divergence" as const,
                    label: "ML vs Cohort Gap >2,500",
                    count: queueData.anomaly_summary.ml_cohort_divergence_gt2500,
                    tone: "border-rose-300 bg-rose-50/70 text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-200",
                  },
                  {
                    id: "insufficient" as const,
                    label: "Sparse Abstentions (n<30)",
                    count: queueData.anomaly_summary.insufficient_comparables,
                    tone: "border-slate-300 bg-slate-50/70 text-slate-800 dark:border-slate-700 dark:bg-[#0A1B2B] dark:text-slate-200",
                  },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setQueuePage(1);
                    setQueueClass("");
                    setQueuePreset((prev) => (prev === preset.id ? "" : preset.id));
                  }}
                  className={`rounded-xl border p-3.5 text-left transition ${preset.tone} ${
                    queuePreset === preset.id ? "ring-2 ring-[#087E8B]" : "hover:opacity-90"
                  }`}
                >
                  <p className="text-[11px] font-semibold uppercase tracking-wide">{preset.label}</p>
                  <p className="mt-1 text-2xl font-bold tabular-nums">{fmtNum(preset.count)}</p>
                  <p className="mt-0.5 text-[11px] opacity-80">
                    {queuePreset === preset.id ? "Active priority filter · click to clear" : "Click to isolate triage queue"}
                  </p>
                </button>
              ))}
            </div>
          ) : null}

          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Search className="h-4 w-4 text-slate-400" />
                <select
                  value={queueModel}
                  onChange={(e) => {
                    setQueuePage(1);
                    setQueueModel(e.target.value);
                  }}
                  aria-label="Filter holdout queue by model"
                  className="rounded-lg border border-[#DBE3EC] bg-white px-3 py-1.5 text-xs dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                >
                  <option value="">All Models</option>
                  {meta?.filter_options.model.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  value={queueClass}
                  onChange={(e) => {
                    setQueuePage(1);
                    setQueueClass(e.target.value);
                  }}
                  aria-label="Filter holdout queue by classification"
                  className="rounded-lg border border-[#DBE3EC] bg-white px-3 py-1.5 text-xs dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                >
                  <option value="">All Classifications</option>
                  <option value="Above cohort Q3">Above cohort Q3</option>
                  <option value="Within cohort IQR">Within cohort IQR</option>
                  <option value="Below cohort Q1">Below cohort Q1</option>
                  <option value="Insufficient comparables">Insufficient comparables</option>
                </select>
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                {fmtNum(queueData.total)} synthetic demo holdout records · Click any row to load in evaluator
              </span>
            </div>
          </Card>

          {selectedHoldout ? (
            <NoticeBanner tone="green" title={`Inspecting Held-out Listing #${selectedHoldout.listing_id}`}>
              {selectedHoldout.year} {selectedHoldout.model} · Asking {fmtNum(selectedHoldout.price)} vs
              cohort median {fmtNum(selectedHoldout.benchmark_median)} ({selectedHoldout.classification}) ·{" "}
              {selectedHoldout.recommended_action}
            </NoticeBanner>
          ) : null}

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F7FA] text-[11px] uppercase text-slate-500 dark:bg-[#0A1B2B]">
                  <tr>
                    <th className="px-4 py-2.5">Listing</th>
                    <th className="px-4 py-2.5">Vehicle</th>
                    <th className="px-4 py-2.5">Mileage Band</th>
                    <th className="px-4 py-2 text-right">Asking</th>
                    <th className="px-4 py-2 text-right">Peers</th>
                    <th className="px-4 py-2 text-right">Cohort Med</th>
                    <th className="px-4 py-2 text-right">Gap %</th>
                    <th className="px-4 py-2 text-right">ML Est</th>
                    <th className="px-4 py-2">Classification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E3A56]">
                  {queueData.rows.map((r) => (
                    <tr
                      key={r.listing_id}
                      onClick={() => {
                        setSelectedHoldout(r);
                        const nextPayload = {
                          model: r.model,
                          year: r.year,
                          transmission: r.transmission,
                          mileage: r.mileage,
                          fuelType: r.fuelType,
                          tax: r.tax,
                          mpg: r.mpg,
                          engineSize: r.engineSize,
                          asking_price: r.price,
                          reference_population: "train" as const,
                        };
                        setForm(nextPayload);
                        setSelectedModel(r.model);
                        setTab("custom");
                        runEvaluate(nextPayload);
                      }}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-[#132D46]"
                    >
                      <td className="px-4 py-2 font-mono text-[11px]">#{r.listing_id}</td>
                      <td className="px-4 py-2 font-medium">
                        {r.year} {r.model} ({r.engineSize.toFixed(1)} {r.fuelType})
                      </td>
                      <td className="px-4 py-2">{r.mileage_band}</td>
                      <td className="px-4 py-2 text-right font-semibold tabular-nums">{fmtNum(r.price)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{r.n ?? 0}</td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        {r.benchmark_median ? fmtNum(r.benchmark_median) : "Unavailable"}
                      </td>
                      <td className="px-4 py-2 text-right font-semibold tabular-nums">
                        {r.gap_pct !== null ? `${r.gap_pct > 0 ? "+" : ""}${r.gap_pct.toFixed(1)}%` : "—"}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-[#087E8B]">
                        {fmtNum(r.ml_prediction, 2)}
                      </td>
                      <td className="px-4 py-2">
                        <Badge tone={classTone(r.classification)}>{r.classification}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-[#DBE3EC] px-4 py-2.5 text-xs dark:border-[#1E3A56]">
              <span>
                Page {queuePage} of {Math.max(1, Math.ceil(queueData.total / 15))}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={queuePage <= 1}
                  onClick={() => setQueuePage((p) => Math.max(1, p - 1))}
                  className="rounded border border-slate-200 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={queuePage >= Math.ceil(queueData.total / 15)}
                  onClick={() => setQueuePage((p) => p + 1)}
                  className="rounded border border-slate-200 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700"
                >
                  Next
                </button>
              </div>
            </div>
          </Card>
        </div>
      )}

      <AnalyticalBrief
        question={`Does the submitted asking price for this ${form.model} sit fairly within exact 6-feature market peers (n ≥ 30) or require analyst escalation?`}
        evidence={
          evalRes
            ? `${evalRes.comparable_count} matched training comparables; ${evalRes.eligible ? `IQR ${fmtNum(evalRes.benchmark_p25)}–${fmtNum(evalRes.benchmark_p75)} (median ${fmtNum(evalRes.benchmark_median)})` : "strict threshold n ≥ 30 not met (Abstained)"}.`
            : "Strict cohort benchmarking requires a valid observed model/year/fuel/transmission specification."
        }
        decision="Escalate >±20% deviations and sparse abstentions for trim, option-pack, and condition audit instead of mechanical auto-repricing."
        limitation="Historical asking-price dataset only; 41.7% of holdout listings legitimately abstain when exact 6-key training peers fall below 30."
        nextAction="Inspect nearest peer rows directly above or switch to the Holdout Triage Queue tab to filter anomalous listings fleet-wide."
      />
    </div>
  );
}
