"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, Calculator, Download, RefreshCw, Sparkles } from "lucide-react";
import { EChart } from "@/components/charts/EChart";
import {
  AnalyticalBrief,
  Badge,
  Card,
  ExpandablePanel,
  KpiCard,
  NoticeBanner,
  SectionHeader,
} from "@/components/ui/Primitives";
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

export function EstimatorSection({
  embedded = false,
  mode = "estimator",
  onSwitchToDealAnalyzer,
}: {
  embedded?: boolean;
  mode?: "estimator" | "sensitivity";
  onSwitchToDealAnalyzer?: () => void;
}) {
  const searchParams = useSearchParams();
  const initialModel = searchParams.get("model");
  const { estimatorInput, setEstimatorInput, setSelectedModel } = useIntelligence();

  const [meta, setMeta] = useState<MetadataResponse | null>(null);
  const [form, setForm] = useState<VehiclePredictionInput>(estimatorInput ?? SAMPLE_ESTIMATOR_INPUT);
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
      const seed = estimatorInput ?? SAMPLE_ESTIMATOR_INPUT;
      setSelectedModel(seed.model);
      runEstimate(seed);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialModel]);

  const peer = result?.peer_segment;
  const band = result?.heuristic_band;

  const actionToolbar = (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => {
          setForm(SAMPLE_ESTIMATOR_INPUT);
          runEstimate(SAMPLE_ESTIMATOR_INPUT);
        }}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3 py-1.5 text-xs font-medium text-[#0B2135] hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-100"
      >
        <RefreshCw className="h-3.5 w-3.5" /> Reset to Sample Fiesta
      </button>
      {onSwitchToDealAnalyzer ? (
        <button
          type="button"
          onClick={onSwitchToDealAnalyzer}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3 py-1.5 text-xs font-medium text-[#0B2135] hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-100"
        >
          Analyze Asking Deal
        </button>
      ) : (
        <Link
          href={`/price-intelligence?tab=deal-analyzer&model=${encodeURIComponent(form.model)}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3 py-1.5 text-xs font-medium text-[#0B2135] hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-100"
        >
          Analyze Asking Deal
        </Link>
      )}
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
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066873]"
        >
          <Download className="h-3.5 w-3.5" /> Valuation PDF
        </button>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-5">
      {!embedded ? (
        <SectionHeader
          title="Vehicle Price Estimator"
          description="Estimate historical ML asking price, compare against strict comparable peer benchmarks, and inspect pricing sensitivity."
          actions={actionToolbar}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13.5px] text-slate-600 dark:text-slate-300">
            {mode === "estimator"
              ? "Configure a vehicle specification to compute its ML historical asking estimate and comparable peer benchmark."
              : "Inspect how each specification factor and odometer reading shifts the ML historical asking forecast (non-causal)."}
          </p>
          {actionToolbar}
        </div>
      )}

      {exportError ? (
        <NoticeBanner tone="red" title="PDF Export Failed">
          {exportError}
        </NoticeBanner>
      ) : null}

      {mode === "estimator" ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Primary Vehicle Form */}
          <Card className="p-5 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0B2135] dark:text-white">
                <Calculator className="h-4 w-4 text-[#087E8B]" /> Vehicle Specification
              </h2>
              <button
                type="button"
                onClick={() => hydrateModelAndEstimate(form.model)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#066873] hover:underline dark:text-[#4DD4E2]"
              >
                <Sparkles className="h-3 w-3" /> Load Typical {form.model}
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runEstimate(form);
              }}
              className="mt-4 space-y-3.5 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Model</span>
                  <select
                    value={form.model}
                    onChange={(e) => hydrateModelAndEstimate(e.target.value)}
                    className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-2 dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                  >
                    {(meta?.prediction_options.model ?? [form.model]).map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Model Year ({dependentOptions.years.length ? `${dependentOptions.years[0]}–${dependentOptions.years[dependentOptions.years.length - 1]}` : "1996–2020"})
                  </span>
                  <input
                    type="number"
                    value={form.year}
                    onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
                    className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-2 tabular-nums dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Mileage</span>
                  <input
                    type="number"
                    value={form.mileage}
                    onChange={(e) => setForm({ ...form, mileage: Number(e.target.value) })}
                    className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-2 tabular-nums dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Transmission</span>
                  <select
                    value={form.transmission}
                    onChange={(e) => setForm({ ...form, transmission: e.target.value })}
                    className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-2 dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                  >
                    {(meta?.prediction_options.transmission ?? ["Manual", "Automatic", "Semi-Auto"]).map((t) => {
                      const supported = dependentOptions.transmissionsForYearFuel.includes(t);
                      return (
                        <option key={t} value={t}>
                          {supported ? t : `${t} (Not in ${form.year} ${form.model})`}
                        </option>
                      );
                    })}
                  </select>
                </label>

                <label className="col-span-2 space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Fuel Type</span>
                  <select
                    value={form.fuelType}
                    onChange={(e) => setForm({ ...form, fuelType: e.target.value })}
                    className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-2 dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                  >
                    {(meta?.prediction_options.fuelType ?? ["Petrol", "Diesel", "Hybrid", "Electric"]).map((f) => {
                      const supported = dependentOptions.fuelsForYear.includes(f);
                      return (
                        <option key={f} value={f}>
                          {supported ? f : `${f} (Not in ${form.year} ${form.model})`}
                        </option>
                      );
                    })}
                  </select>
                </label>
              </div>

              <ExpandablePanel
                title="Advanced Technical Inputs (Engine, MPG, Tax)"
                summaryHint={`${form.engineSize.toFixed(1)}L · ${form.mpg} MPG`}
              >
                <div className="grid grid-cols-3 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-slate-500">Engine (L)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={form.engineSize}
                      onChange={(e) => setForm({ ...form, engineSize: Number(e.target.value) })}
                      className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2 py-1.5 tabular-nums dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-slate-500">MPG</span>
                    <input
                      type="number"
                      step="0.1"
                      value={form.mpg}
                      onChange={(e) => setForm({ ...form, mpg: Number(e.target.value) })}
                      className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2 py-1.5 tabular-nums dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-slate-500">Road Tax</span>
                    <input
                      type="number"
                      value={form.tax}
                      onChange={(e) => setForm({ ...form, tax: Number(e.target.value) })}
                      className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2 py-1.5 tabular-nums dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                    />
                  </label>
                </div>
              </ExpandablePanel>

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
                className="w-full rounded-lg bg-[#087E8B] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#066873] disabled:opacity-50"
              >
                {loading ? "Computing ML Estimate..." : "Estimate Historical Asking Price"}
              </button>
            </form>
          </Card>

          {/* Valuation Output Column */}
          <div className="space-y-4 lg:col-span-7">
            {errMsg || status === "unsupported" || status === "error" || !precheck.valid ? (
              <NoticeBanner tone="red" title="Unsupported Specification — Valuation Cleared">
                <div className="space-y-2">
                  <p>
                    {errMsg ??
                      precheck.reason ??
                      "The selected combination does not exist in cleaned historical listings."}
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
                      <RefreshCw className="h-3.5 w-3.5" /> Restore Valid {form.model} Spec
                    </button>
                  ) : null}
                </div>
              </NoticeBanner>
            ) : null}

            {result && precheck.valid && status !== "unsupported" && status !== "error" ? (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <KpiCard
                    label="ML Asking Estimate"
                    value={fmtNum(result.predicted_price, 2)}
                    subvalue={`Model: ${result.selected_model}`}
                    tone="teal"
                  />
                  <KpiCard
                    label="OOF Error Band (90th)"
                    value={band ? `${fmtNum(band.lower, 0)}–${fmtNum(band.upper, 0)}` : "—"}
                    subvalue="±1,738.56 training OOF spread"
                  />
                  <KpiCard
                    label={canonical ? "Strict 6-Key Peer IQR" : "Broad Peer IQR"}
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
                        ? `Median ${fmtNum(canonical.benchmark_median)} (${fmtNum(canonical.comparable_count)} peers)`
                        : peer
                        ? `Strict n=${canonical?.comparable_count ?? 0} (<30); broad median ${fmtNum(peer.median_price)}`
                        : ""
                    }
                    tone={canonical?.eligible ? "green" : "amber"}
                  />
                </div>

                {peer ? (
                  <Card className="p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                          Estimate vs. Broad Segment Quartiles ({fmtNum(peer.listings)} Rows)
                        </h3>
                        <p className="text-xs text-slate-500">
                          Compares ML estimate and band against {form.year} {form.model} {form.fuelType} {form.transmission} distribution
                        </p>
                      </div>
                      <Badge tone="neutral">Descriptive Range</Badge>
                    </div>
                    <EChart
                      height={185}
                      ariaLabel="ML estimate compared to peer IQR"
                      option={{
                        tooltip: { trigger: "axis" },
                        grid: { left: 108, right: 32, top: 12, bottom: 26 },
                        xAxis: { type: "value", name: "Price" },
                        yAxis: {
                          type: "category",
                          data: ["ML Estimate", "Band Upper", "Band Lower", "Peer Q3", "Peer Median", "Peer Q1"],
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
                  <ExpandablePanel title="Methodological Notes & Unobserved Factor Warnings" summaryHint={`${result.warnings.length} disclosures`}>
                    <ul className="list-disc space-y-1 pl-4 text-xs">
                      {result.warnings.map((w) => (
                        <li key={w}>
                          <AlertTriangle className="mr-1 inline h-3 w-3 text-amber-600" />
                          {w}
                        </li>
                      ))}
                    </ul>
                  </ExpandablePanel>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      ) : (
        /* Sensitivity Mode: Quick spec selector + 2 full-width Sensitivity Charts */
        <div className="space-y-5">
          <Card className="p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runEstimate(form);
              }}
              className="flex flex-wrap items-end gap-3 text-xs"
            >
              <label className="min-w-[140px] flex-1 space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Model</span>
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
              <label className="w-28 space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Year</span>
                <input
                  type="number"
                  value={form.year}
                  onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 tabular-nums dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                />
              </label>
              <label className="w-32 space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Mileage</span>
                <input
                  type="number"
                  value={form.mileage}
                  onChange={(e) => setForm({ ...form, mileage: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 tabular-nums dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                />
              </label>
              <button
                type="submit"
                disabled={loading}
                className="rounded-lg bg-[#087E8B] px-4 py-1.5 font-semibold text-white hover:bg-[#066873] disabled:opacity-50"
              >
                {loading ? "Updating..." : "Update Curves"}
              </button>
            </form>
          </Card>

          {result && precheck.valid && status !== "unsupported" && status !== "error" ? (
            <div className="grid gap-5 lg:grid-cols-12">
              <Card className="p-5 lg:col-span-6">
                <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                  Single-Feature Price Drivers (Non-Causal)
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Estimated shift vs. typical {result.model_baseline.year} {form.model} (
                  {fmtNum(result.model_baseline.predicted_price, 0)}) holding other inputs fixed
                </p>
                <EChart
                  height={265}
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

              <Card className="p-5 lg:col-span-6">
                <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                  Mileage Sensitivity Curve (Non-Causal)
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Forecast trajectory across odometer levels for this {form.year} {form.model}
                </p>
                <EChart
                  height={265}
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
          ) : (
            <NoticeBanner tone="amber" title="Valid Specification Needed">
              Select a valid vehicle configuration on the Price Estimator tab (or click Reset to Sample Fiesta) to inspect sensitivity curves.
            </NoticeBanner>
          )}
        </div>
      )}

      <AnalyticalBrief
        question={`How reliable is the HistGradientBoosting estimate for ${form.model}?`}
        evidence={
          result
            ? `Estimated historical asking price ${fmtNum(result.predicted_price, 2)} (90th pct OOF band ±1,738.56).`
            : "Requires a valid dataset specification combination."
        }
        decision="Cross-check ML estimates against matched peer IQR (where n ≥ 30) before quoting target prices."
        limitation="Trim package, physical condition, and sale timestamps are unobserved; predictions describe historical asking behavior only."
        nextAction="Switch to Deal Analyzer to evaluate a live asking price against comparable listings."
      />
    </div>
  );
}
