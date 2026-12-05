"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Calculator, Download, RefreshCw, Sparkles } from "lucide-react";
import { EChart } from "@/components/charts/EChart";
import { AnalyticalBrief, Badge, Card, KpiCard, NoticeBanner, SectionHeader } from "@/components/ui/Primitives";
import { SAMPLE_ESTIMATOR_INPUT, useIntelligence } from "@/context/IntelligenceContext";
import { api } from "@/lib/api";
import { fmtNum } from "@/lib/format";
import type {
  CanonicalValuationResponse,
  MetadataResponse,
  VehiclePredictionInput,
} from "@/lib/types";
import { useValuationController } from "@/lib/useDependentSpec";
import { SpecStatusStrip } from "@/components/ui/SpecStatusStrip";

function EstimatorInner() {
  const searchParams = useSearchParams();
  const initialModel = searchParams.get("model");
  const { setEstimatorInput, setSelectedModel } = useIntelligence();

  const [meta, setMeta] = useState<MetadataResponse | null>(null);
  const [form, setForm] = useState<VehiclePredictionInput>(SAMPLE_ESTIMATOR_INPUT);
  const [exportError, setExportError] = useState<string | null>(null);

  const valuationFetcher = useCallback(
    async (payload: VehiclePredictionInput, signal: AbortSignal) =>
      api.evaluateValuation({ ...payload, reference_population: "train" }, signal),
    []
  );

  const {
    profile,
    status,
    result: canonical,
    errorMsg: errMsg,
    isDirty,
    dependentOptions,
    precheck,
    executeValuation,
    selectModelAndHydrate,
    applySuggestedValidSpec,
  } = useValuationController<VehiclePredictionInput, CanonicalValuationResponse>({
    form,
    setForm,
    meta,
    referencePopulation: "train",
    onModelSync: setSelectedModel,
    fetcher: valuationFetcher,
    isSparseResult: (res) => !res.eligible,
  });

  const result = canonical?.explain ?? null;
  const loading = status === "loading" || status === "validating";

  const runEstimate = useCallback(
    async (payload: VehiclePredictionInput) => {
      const res = await executeValuation(payload);
      if (res) {
        setEstimatorInput(payload);
        setSelectedModel(payload.model);
      }
      return res;
    },
    [executeValuation, setEstimatorInput, setSelectedModel]
  );

  const hydrateModelAndEstimate = useCallback(
    async (modelName: string) => {
      await selectModelAndHydrate(
        modelName,
        (typical) => {
          const next: VehiclePredictionInput = {
            model: typical.model,
            year: typical.year,
            transmission: typical.transmission,
            mileage: typical.mileage,
            fuelType: typical.fuelType,
            tax: typical.tax,
            mpg: typical.mpg,
            engineSize: typical.engineSize,
          };
          setEstimatorInput(next);
          return next;
        },
        true
      );
    },
    [selectModelAndHydrate, setEstimatorInput]
  );

  useEffect(() => {
    api.metadata().then(setMeta).catch(() => {});
  }, []);

  useEffect(() => {
    if (initialModel) {
      hydrateModelAndEstimate(initialModel);
    } else {
      setSelectedModel(SAMPLE_ESTIMATOR_INPUT.model);
      runEstimate(SAMPLE_ESTIMATOR_INPUT);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialModel]);

  const peer = result?.peer_segment;
  const band = result?.heuristic_band;

  return (
    <div className="space-y-5">
      <SectionHeader
        eyebrow="Experience C · Scenario Simulation"
        title="Vehicle Price Estimator & Sensitivity Studio"
        description="Compute historical ML asking-price estimates, compare against peer quartile ranges, inspect feature drivers, and simulate what-if mileage & year shifts."
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setForm(SAMPLE_ESTIMATOR_INPUT);
                runEstimate(SAMPLE_ESTIMATOR_INPUT);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3 py-2 text-xs font-medium text-[#0B2135] hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-100"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Load Sample Fiesta
            </button>
            <Link
              href={`/deal-analyzer?model=${encodeURIComponent(form.model)}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3 py-2 text-xs font-medium text-[#0B2135] hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-100"
            >
              Compare Asking Deal
            </Link>
            {canonical && result && precheck.valid && status !== "unsupported" && status !== "error" && !isDirty ? (
              <button
                type="button"
                onClick={async () => {
                  setExportError(null);
                  try {
                    await api.exportPdf({
                      report_type: "vehicle_valuation",
                      valuation: {
                        ...canonical.subject,
                        reference_population: canonical.reference_population,
                        predicted_price: result.predicted_price,
                        comparable_count: canonical.comparable_count,
                        benchmark_median: canonical.benchmark_median,
                        benchmark_p25: canonical.benchmark_p25,
                        benchmark_p75: canonical.benchmark_p75,
                      },
                    });
                  } catch (err) {
                    setExportError(err instanceof Error ? err.message : "Failed to generate valuation PDF.");
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#066873]"
              >
                <Download className="h-3.5 w-3.5" /> Export Valuation PDF
              </button>
            ) : null}
          </div>
        }
      />

      {exportError ? (
        <NoticeBanner tone="red" title="PDF Export Failed">
          {exportError}
        </NoticeBanner>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Compact Specification Inputs */}
        <Card className="p-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0B2135] dark:text-white">
              <Calculator className="h-4 w-4 text-[#087E8B]" /> Vehicle Inputs
            </h2>
            <button
              type="button"
              onClick={() => hydrateModelAndEstimate(form.model)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#087E8B] hover:underline"
            >
              <Sparkles className="h-3 w-3" /> Typical {form.model}
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runEstimate(form);
            }}
            className="mt-3 space-y-3 text-xs"
          >
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-slate-500">Model (auto-hydrates spec)</span>
                <select
                  value={form.model}
                  onChange={(e) => hydrateModelAndEstimate(e.target.value)}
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
                <span className="text-[11px] font-medium text-slate-500">
                  Year ({dependentOptions.years.length ? `${dependentOptions.years[0]}–${dependentOptions.years[dependentOptions.years.length - 1]}` : `${meta?.prediction_ranges.year.min ?? 1996}–${meta?.prediction_ranges.year.max ?? 2020}`})
                </span>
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
                <span className="text-[11px] font-medium text-slate-500">Recorded MPG</span>
                <input
                  type="number"
                  step="0.1"
                  value={form.mpg}
                  onChange={(e) => setForm({ ...form, mpg: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 tabular-nums dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px] font-medium text-slate-500">Road Tax</span>
                <input
                  type="number"
                  value={form.tax}
                  onChange={(e) => setForm({ ...form, tax: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 tabular-nums dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                />
              </label>
            </div>

            <SpecStatusStrip
              status={status}
              model={form.model}
              isDirty={isDirty}
              errorMsg={errMsg}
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
                  }),
                  true
                )
              }
            />

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#087E8B] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#066873] disabled:opacity-50"
            >
              {loading ? "Computing ML Estimate..." : "Estimate Historical Asking Price"}
            </button>
          </form>
        </Card>

        {/* Results, Distribution EChart & Sensitivity Overview */}
        <div className="space-y-4 lg:col-span-7">
          {errMsg || status === "unsupported" || status === "error" || !precheck.valid ? (
            <NoticeBanner tone="red" title="Unsupported Specification — Valuation Cleared">
              <div className="space-y-2">
                <p>
                  {errMsg ??
                    precheck.reason ??
                    "The selected combination does not exist in cleaned historical listings. Previously computed estimates, bands, and exports have been cleared."}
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
                        }),
                        true
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-md bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Restore Valid {form.model} Specification
                  </button>
                ) : null}
              </div>
            </NoticeBanner>
          ) : null}

          {result && precheck.valid && status !== "unsupported" && status !== "error" ? (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <KpiCard
                  label="ML Historical Estimate"
                  value={fmtNum(result.predicted_price, 2)}
                  subvalue={`Selected pipeline: ${result.selected_model}`}
                  badge="Asking Estimate"
                  tone="teal"
                />
                <KpiCard
                  label="Training OOF Error Band"
                  value={band ? `${fmtNum(band.lower, 0)}–${fmtNum(band.upper, 0)}` : "—"}
                  subvalue="±1,738.56 (90th pct training OOF error; holdout coverage checked separately)"
                />
                <KpiCard
                  label={canonical ? "Strict 6-Feature Benchmark IQR" : "Broad 4-Feature Peer IQR"}
                  value={
                    canonical?.eligible && canonical.benchmark_p25 !== null && canonical.benchmark_p75 !== null
                      ? `${fmtNum(canonical.benchmark_p25)}–${fmtNum(canonical.benchmark_p75)}`
                      : canonical
                      ? "Abstained (n < 30)"
                      : peer
                      ? `${fmtNum(peer.price_p25)}–${fmtNum(peer.price_p75)}`
                      : "—"
                  }
                  subvalue={
                    canonical?.eligible
                      ? `Median ${fmtNum(canonical.benchmark_median)} across ${fmtNum(canonical.comparable_count)} strict peers (${canonical.classification})`
                      : peer
                      ? `Strict cohort n=${canonical?.comparable_count ?? 0} (<30); broad 4-feature median ${fmtNum(peer.median_price)} (${fmtNum(peer.listings)} rows)`
                      : ""
                  }
                  tone={canonical?.eligible ? "green" : "amber"}
                />
              </div>

              {/* Replaced Plotly Boxplot with synchronous crisp EChart */}
              {peer ? (
                <Card className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                        ML Estimate vs Broad 4-Feature Descriptive Distribution ({fmtNum(peer.listings)} Rows)
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Descriptive {form.year} {form.model} {form.fuelType} {form.transmission} spread ONLY (pools across engine sizes &amp; mileage bands — distinct from the strict 6-feature benchmark)
                      </p>
                    </div>
                    <Badge tone="neutral">
                      Broad Descriptive ({fmtNum(peer.listings)} rows)
                    </Badge>
                  </div>
                  <EChart
                    height={165}
                    ariaLabel="ML estimate compared to peer IQR"
                    option={{
                      tooltip: { trigger: "axis" },
                      grid: { left: 108, right: 28, top: 12, bottom: 26 },
                      xAxis: { type: "value", name: "Price" },
                      yAxis: {
                        type: "category",
                        data: [
                          "ML Estimate",
                          "Band Upper",
                          "Band Lower",
                          "Peer Q3",
                          "Peer Median",
                          "Peer Q1",
                        ],
                      },
                      series: [
                        {
                          type: "bar",
                          barWidth: 14,
                          data: [
                            { value: Math.round(result.predicted_price), itemStyle: { color: "#087E8B" } },
                            { value: Math.round(band?.upper ?? 0), itemStyle: { color: "#94A3B8" } },
                            { value: Math.round(band?.lower ?? 0), itemStyle: { color: "#94A3B8" } },
                            { value: Math.round(peer.price_p75), itemStyle: { color: "#3478AD" } },
                            { value: Math.round(peer.median_price), itemStyle: { color: "#0B2135" } },
                            { value: Math.round(peer.price_p25), itemStyle: { color: "#CBD5E1" } },
                          ],
                          label: { show: true, position: "right", fontSize: 10 },
                        },
                      ],
                    }}
                  />
                </Card>
              ) : null}

              {result.warnings.length > 0 ? (
                <NoticeBanner tone="amber" title="Methodological Disclosures">
                  <ul className="list-disc space-y-0.5 pl-4">
                    {result.warnings.map((w) => (
                      <li key={w}>
                        <AlertTriangle className="mr-1 inline h-3 w-3" />
                        {w}
                      </li>
                    ))}
                  </ul>
                </NoticeBanner>
              ) : null}
            </>
          ) : null}
        </div>
      </div>

      {/* What-If Sensitivity & Mileage/Year Scenarios */}
      {result && precheck.valid && status !== "unsupported" && status !== "error" ? (
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="p-4 lg:col-span-6">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                  Single-Feature Model Sensitivity (Non-Causal)
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Price shift relative to median {result.model_baseline.year} {form.model}{" "}
                  baseline ({fmtNum(result.model_baseline.predicted_price, 0)}) holding other features fixed
                </p>
              </div>
              <Badge tone="neutral">Explainability</Badge>
            </div>
            <EChart
              height={235}
              ariaLabel="Single-feature sensitivity contribution chart"
              option={{
                tooltip: { trigger: "axis" },
                grid: { left: 95, right: 32, top: 14, bottom: 26 },
                xAxis: { type: "value", name: "Price Δ" },
                yAxis: {
                  type: "category",
                  data: [...result.feature_sensitivities].reverse().map((s) => s.feature),
                },
                series: [
                  {
                    type: "bar",
                    data: [...result.feature_sensitivities].reverse().map((s) => ({
                      value: Number(s.price_delta_vs_baseline.toFixed(2)),
                      itemStyle: {
                        color: s.price_delta_vs_baseline >= 0 ? "#087E8B" : "#D97706",
                      },
                    })),
                  },
                ],
              }}
            />
          </Card>

          <Card className="p-4 lg:col-span-6">
            <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
              Non-Causal Mileage Price Sensitivity Sweep
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Descriptive ML price-sensitivity curve varying recorded odometer units (not causal vehicle depreciation)
            </p>
            <EChart
              height={235}
              ariaLabel="What-if mileage sweep curve"
              option={{
                tooltip: { trigger: "axis" },
                grid: { left: 56, right: 20, top: 18, bottom: 32 },
                xAxis: {
                  type: "category",
                  data: result.mileage_curve.map((p) => `${(p.mileage / 1000).toFixed(0)}k`),
                },
                yAxis: { type: "value", scale: true },
                series: [
                  {
                    name: "ML Forecast",
                    type: "line",
                    smooth: true,
                    lineStyle: { width: 2.5, color: "#3478AD" },
                    itemStyle: { color: "#087E8B" },
                    data: result.mileage_curve.map((p) => Math.round(p.predicted_price)),
                  },
                ],
              }}
            />
          </Card>
        </div>
      ) : null}

      <AnalyticalBrief
        question={`What historical asking price does the HistGradientBoosting model project for this ${form.model} specification, and how sensitive is it to mileage?`}
        evidence={
          result
            ? `Predicted historical asking price ${fmtNum(result.predicted_price, 2)} (90th pct training OOF band ±1,738.56); baseline ${form.year} ${form.model} is ${fmtNum(result.model_baseline.predicted_price, 0)}.`
            : `Select or edit a valid observed dataset combination for ${form.model} to compute ML prediction, peer quartiles, and mileage sweeps.`
        }
        decision="Compare the ML point estimate against matched peer IQR (where n ≥ 30) and review top feature sensitivities before quoting target prices."
        limitation="Unobserved trim grade, damage status, service history, and listing sale dates introduce variance; unsupported combinations clear prior numbers."
        nextAction="Send this specification directly to Deal Analyzer (Compare Asking Deal) to test a live asking price against individual peer listings."
      />
    </div>
  );
}

export default function EstimatorPage() {
  return (
    <Suspense fallback={<Card className="h-96 animate-pulse p-6" />}>
      <EstimatorInner />
    </Suspense>
  );
}
