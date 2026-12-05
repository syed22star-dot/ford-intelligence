"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Download, Layers } from "lucide-react";
import { api } from "@/lib/api";
import type { EvaluationResponse, EvidenceSummaryResponse, ResidualsResponse } from "@/lib/types";
import { buildHistogramBins, fmtNum } from "@/lib/format";
import { AnalyticalBrief, Badge, Card, KpiCard, NoticeBanner, SectionHeader } from "@/components/ui/Primitives";
import { EChart } from "@/components/charts/EChart";

const MODEL_LABELS: Record<string, string> = {
  linear_onehot: "Linear (One-Hot)",
  linear_ordinal: "Linear (Ordinal)",
  ridge_onehot: "Ridge (One-Hot, CV-Only)",
  hist_gradient_boosting: "Hist Gradient Boosting",
};

export function ModelPerformanceSection({ embedded = false }: { embedded?: boolean }) {
  const [ev, setEv] = useState<EvaluationResponse | null>(null);
  const [res, setRes] = useState<ResidualsResponse | null>(null);
  const [evidence, setEvidence] = useState<EvidenceSummaryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [segmentDim, setSegmentDim] = useState<"model" | "price_band" | "fuelType" | "transmission" | "year">("price_band");
  const [exporting, setExporting] = useState(false);
  const [labTab, setLabTab] = useState<"validation" | "risk">("validation");

  const loadLab = useCallback(() => {
    setError(null);
    Promise.all([api.evaluation(), api.residuals(), api.evidenceSummary()])
      .then(([e, r, b]) => {
        setEv(e);
        setRes(r);
        setEvidence(b);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load ML evaluation artifacts."));
  }, []);

  useEffect(() => {
    loadLab();
  }, [loadLab]);

  const segRows = useMemo(
    () =>
      (evidence?.model_risk_by_segment ?? []).filter((r) => r.dimension === segmentDim),
    [evidence, segmentDim]
  );

  const residualBins = useMemo(
    () =>
      res
        ? buildHistogramBins(
            res.rows.map((r) => r.residual_actual_minus_predicted),
            45,
            [-8000, 8000]
          )
        : [],
    [res]
  );

  if (error && (!ev || !res || !evidence)) {
    return (
      <NoticeBanner tone="red" title="Predictive Analytics Lab Unavailable" onRetry={loadLab}>
        {error}
      </NoticeBanner>
    );
  }

  if (!ev || !res || !evidence) {
    return <Card className="h-96 animate-pulse p-6" />;
  }

  const sel = ev.holdout[ev.selected_model];
  const lin = ev.holdout["linear_onehot"];
  const maeReduction = (1 - sel.mae / lin.mae) * 100;
  const bench = evidence.summary.benchmark;

  const scatterRows = res.rows;

  return (
    <div className="space-y-6">
      {!embedded ? (
      <SectionHeader
        eyebrow="Machine Learning Evaluation & Risk Diagnostics"
        title="Predictive Analytics Laboratory"
        description="Transparent comparison of four candidate pipelines on identical 5-fold training CV (n=14,248) and fixed historical holdout (n=3,563), plus ML vs. strict comparable-cohort benchmarking on n=2,078 eligible listings."
        actions={
          <button
            type="button"
            disabled={exporting}
            onClick={async () => {
              setExporting(true);
              setError(null);
              try {
                await api.exportPdf({ report_type: "model_evaluation" });
              } catch (err) {
                setError(err instanceof Error ? err.message : "Failed to generate model card PDF.");
              } finally {
                setExporting(false);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066772]"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? "Generating..." : "Download Model Card PDF"}
          </button>
        }
      />
      ) : (<div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-[13.5px] text-slate-600 dark:text-slate-300">Compare candidate ML pipelines, 5-fold cross-validation metrics, holdout R²/MAE/RMSE, and segment risk limits.</p>
      <button
            type="button"
            disabled={exporting}
            onClick={async () => {
              setExporting(true);
              setError(null);
              try {
                await api.exportPdf({ report_type: "model_evaluation" });
              } catch (err) {
                setError(err instanceof Error ? err.message : "Failed to generate model card PDF.");
              } finally {
                setExporting(false);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066772]"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? "Generating..." : "Download Model Card PDF"}
          </button>
    </div>)}

      {error ? (
        <NoticeBanner tone="red" title="Export Error">
          {error}
        </NoticeBanner>
      ) : null}

      {/* Top Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Selected Pipeline Holdout R²"
          value={sel.r2.toFixed(4)}
          subvalue={`Mean 5-fold CV R²: ${ev.cv_results.find((c) => c.model === ev.selected_model)?.cv_r2.toFixed(4)} (NOT % accuracy)`}
          badge={ev.selected_model}
          tone="teal"
        />
        <KpiCard
          label="Holdout MAE vs Linear"
          value={fmtNum(sel.mae, 2)}
          subvalue={`Baseline One-Hot MAE ${fmtNum(lin.mae, 2)} (-${maeReduction.toFixed(1)}% error)`}
          badge={`RMSE ${fmtNum(sel.rmse, 2)}`}
          tone="green"
        />
        <KpiCard
          label="Covered Cohort Comparison (n=2,078)"
          value={`ML ${fmtNum(bench.ml_same_subset.mae, 2)}`}
          subvalue={`Cohort median MAE ${fmtNum(bench.cohort.mae, 2)} · Linear MAE ${fmtNum(bench.linear_same_subset.mae, 2)}`}
          badge="Same 2,078 Rows"
          tone="blue"
        />
        <KpiCard
          label="90th Pct OOF Heuristic Half-Width"
          value={`±${fmtNum(ev.approximate_error_band.half_width, 2)}`}
          subvalue={`Observed holdout coverage: ${(ev.approximate_error_band.observed_holdout_coverage * 100).toFixed(2)}%`}
          badge="Global Heuristic"
          tone="amber"
        />
      </div>

      <NoticeBanner tone="info" title="Validation Protocol & Leakage Safeguards">
        Dataset was deduplicated prior to the 80/20 split (14,248 train / 3,563 holdout, seed 42). Preprocessing
        (StandardScaler, OneHotEncoder / OrdinalEncoder) is fit inside each training CV fold. Winner{" "}
        <code>hist_gradient_boosting</code> was selected strictly on 5-fold CV mean R²; Ridge is reported for CV only
        (no fabricated holdout score). This random historical split is internal validation, not temporal or external proof.
      </NoticeBanner>

      {/* Focused Lab Research Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#DBE3EC] pb-2 dark:border-[#1E3A56]">
        <button
          type="button"
          onClick={() => setLabTab("validation")}
          className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
            labTab === "validation"
              ? "bg-[#087E8B] text-white shadow-sm"
              : "border border-[#DBE3EC] bg-white text-slate-600 hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-300"
          }`}
        >
          CV Benchmarks, Actual-vs-Predicted &amp; Residuals
        </button>
        <button
          type="button"
          onClick={() => setLabTab("risk")}
          className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
            labTab === "risk"
              ? "bg-[#087E8B] text-white shadow-sm"
              : "border border-[#DBE3EC] bg-white text-slate-600 hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-300"
          }`}
        >
          Permutation Feature Importance &amp; Segment Risk Explorer
        </button>
      </div>

      {/* Candidate Comparison Table + ML vs Cohort Benchmark Chart */}
      {labTab === "validation" ? (
      <>
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="overflow-hidden lg:col-span-7">
          <div className="border-b border-[#DBE3EC] px-4 py-3 dark:border-[#1E3A56]">
            <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
              Four-Pipeline CV &amp; Holdout Comparison
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F7FA] text-[11px] uppercase text-slate-500 dark:bg-[#0A1B2B]">
                <tr>
                  <th className="px-4 py-2.5">Pipeline</th>
                  <th className="px-4 py-2.5 text-right">CV R² (±SD)</th>
                  <th className="px-4 py-2.5 text-right">CV MAE</th>
                  <th className="px-4 py-2.5 text-right">Holdout R²</th>
                  <th className="px-4 py-2.5 text-right">Holdout MAE</th>
                  <th className="px-4 py-2.5 text-right">Holdout RMSE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E3A56]">
                {ev.cv_results.map((cv) => {
                  const h = ev.holdout[cv.model];
                  return (
                    <tr key={cv.model} className={cv.model === ev.selected_model ? "bg-[#087E8B]/5" : ""}>
                      <td className="px-4 py-2.5 font-semibold">
                        {MODEL_LABELS[cv.model] ?? cv.model}{" "}
                        {cv.model === ev.selected_model ? <Badge tone="teal">Winner</Badge> : null}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {cv.cv_r2.toFixed(4)} (±{cv.cv_r2_sd.toFixed(4)})
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{fmtNum(cv.cv_mae, 2)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {h ? h.r2.toFixed(4) : "CV-only"}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                        {h ? fmtNum(h.mae, 2) : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {h ? fmtNum(h.rmse, 2) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="px-4 py-2.5 text-[11px] text-slate-500">
            One-hot baseline adjusted R²: {lin.adjusted_r2?.toFixed(6)} ({lin.encoded_features} transformed features).
            Adjusted R² is intentionally omitted for Histogram Gradient Boosting.
          </p>
        </Card>

        <Card className="p-5 lg:col-span-5">
          <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
            ML vs. Conventional Benchmarking (Identical n = 2,078 Rows)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Lower MAE is better; compares only benchmark-eligible held-out records
          </p>
          <EChart
            height={250}
            ariaLabel="MAE comparison on identical 2078 benchmark-eligible rows"
            option={{
              tooltip: { trigger: "axis" },
              xAxis: {
                type: "category",
                data: ["Linear Baseline", "Comparable Median", "Hist Gradient Boosting"],
              },
              yAxis: { type: "value", name: "MAE (Price Units)" },
              series: [
                {
                  type: "bar",
                  barWidth: "48%",
                  data: [
                    { value: Number(bench.linear_same_subset.mae.toFixed(2)), itemStyle: { color: "#94A3B8" } },
                    { value: Number(bench.cohort.mae.toFixed(2)), itemStyle: { color: "#3478AD" } },
                    { value: Number(bench.ml_same_subset.mae.toFixed(2)), itemStyle: { color: "#087E8B" } },
                  ],
                  label: { show: true, position: "top" },
                },
              ],
            }}
          />
        </Card>
      </div>

      {/* Actual vs Predicted & Residuals */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
            {res.data_mode === "synthetic_demo"
              ? `Actual vs. Predicted Asking Price (${fmtNum(scatterRows.length)} Synthetic Demo Samples)`
              : "Actual vs. Predicted Asking Price (n = 3,563 Held-Out Rows)"}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {res.data_mode === "synthetic_demo"
              ? "Synthetic demonstration residuals scored with trained HistGradientBoosting; dashed line shows y = x"
              : "Dashed line shows ideal y = x agreement"}
          </p>
          <EChart
            height={330}
            ariaLabel="Actual versus predicted asking price scatter plot"
            option={{
              tooltip: {
                trigger: "item",
                formatter: (params: unknown) => {
                  const p = params as { seriesName?: string; value?: [number, number, number?, string?] };
                  if (!Array.isArray(p.value)) return "";
                  if (p.seriesName === "y = x") return "Ideal prediction line (y = x)";
                  const [act, pred, yr, mdl] = p.value;
                  return `<strong>${yr ?? ""} ${mdl ?? "Holdout Row"}</strong><br/>Actual: ${fmtNum(act)}<br/>Predicted: ${fmtNum(pred, 2)}`;
                },
              },
              legend: { right: 16, top: 0 },
              grid: { left: 60, right: 20, top: 44, bottom: 48 },
              xAxis: { type: "value", name: "Actual Asking Price", nameLocation: "middle", nameGap: 30, min: 0, max: 60000 },
              yAxis: { type: "value", name: "Predicted Price", min: 0, max: 60000 },
              series: [
                {
                  name: "Holdout Listings",
                  type: "scatter",
                  large: true,
                  largeThreshold: 1000,
                  symbolSize: 4.5,
                  itemStyle: { color: "rgba(8, 126, 139, 0.48)" },
                  data: scatterRows.map((r) => [r.actual_price, r.predicted_price, r.year, r.model]),
                },
                {
                  name: "y = x",
                  type: "line",
                  showSymbol: false,
                  lineStyle: { color: "#DC2626", width: 2, type: "dashed" },
                  data: [
                    [0, 0],
                    [55000, 55000],
                  ],
                },
              ],
            }}
          />
        </Card>

        <Card className="p-5">
          <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
            {res.data_mode === "synthetic_demo"
              ? "Synthetic Demo Residual Distribution (Model Calibration Sample)"
              : "Holdout Residual Distribution (Actual − Predicted)"}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Preserved research MAE {fmtNum(sel.mae, 2)} · Mean bias (pred − actual): +{sel.bias_pred_minus_actual.toFixed(2)} · Median AE: {fmtNum(sel.median_ae, 2)}
          </p>
          <EChart
            height={330}
            ariaLabel="Holdout prediction residual histogram"
            option={{
              tooltip: {
                trigger: "axis",
                formatter: (params: unknown) => {
                  const arr = Array.isArray(params) ? params : [params];
                  const first = arr[0] as { dataIndex?: number };
                  const bin = typeof first?.dataIndex === "number" ? residualBins[first.dataIndex] : undefined;
                  if (!bin) return "";
                  return `Residual Band: <strong>${fmtNum(bin.start)} to ${fmtNum(bin.end)}</strong><br/>Holdout Listings: <strong>${fmtNum(bin.count)}</strong>`;
                },
              },
              grid: { left: 56, right: 20, top: 36, bottom: 48 },
              xAxis: {
                type: "value",
                name: "Residual (Actual − Predicted)",
                nameLocation: "middle",
                nameGap: 30,
                min: -8000,
                max: 8000,
              },
              yAxis: { type: "value", name: "Holdout Listings" },
              series: [
                {
                  name: "Residual Count",
                  type: "bar",
                  barWidth: "88%",
                  itemStyle: { color: "#3478AD", borderRadius: [2, 2, 0, 0] },
                  data: residualBins.map((b) => [b.center, b.count]),
                  markLine: {
                    symbol: "none",
                    lineStyle: { color: "#087E8B", width: 2, type: "dashed" },
                    label: { show: true, formatter: "0 Error", color: "#087E8B" },
                    data: [{ xAxis: 0 }],
                  },
                },
              ],
            }}
          />
        </Card>
      </div>
      </>
      ) : null}

      {/* Permutation Importance + Segment Risk Explorer */}
      {labTab === "risk" ? (
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="p-5 lg:col-span-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0B2135] dark:text-white">
            <Layers className="h-4 w-4 text-[#087E8B]" />
            Permutation Feature Importance (Decrease in Holdout R²)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Predictive contribution only — correlated features share importance; not causal effect
          </p>
          <EChart
            height={320}
            ariaLabel="Permutation feature importance bar chart"
            option={{
              tooltip: { trigger: "axis" },
              grid: { left: 95, right: 44, top: 15, bottom: 30 },
              xAxis: { type: "value", name: "Δ R²" },
              yAxis: {
                type: "category",
                data: [...ev.permutation_importance].reverse().map((p) => p.feature),
              },
              series: [
                {
                  type: "bar",
                  data: [...ev.permutation_importance].reverse().map((p) => Number(p.mean_r2_drop.toFixed(4))),
                  itemStyle: { color: "#087E8B", borderRadius: [0, 4, 4, 0] },
                },
              ],
            }}
          />
        </Card>

        <Card className="overflow-hidden lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DBE3EC] px-4 py-3 dark:border-[#1E3A56]">
            <div>
              <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                Segment-Level Holdout Error &amp; Risk Analysis
              </h2>
              <p className="text-xs text-slate-500">
                Identifies high-error price tiers, sparse segments, and benchmark coverage gaps
              </p>
            </div>
            <select
              value={segmentDim}
              onChange={(e) => setSegmentDim(e.target.value as typeof segmentDim)}
              aria-label="Select segment risk dimension"
              className="rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 text-xs dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
            >
              <option value="price_band">Actual Price Band</option>
              <option value="model">Vehicle Model</option>
              <option value="year">Model Year</option>
              <option value="fuelType">Fuel Type</option>
              <option value="transmission">Transmission</option>
            </select>
          </div>
          <div className="max-h-[340px] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#F4F7FA] text-[11px] uppercase text-slate-500 dark:bg-[#0A1B2B]">
                <tr>
                  <th className="px-4 py-2">Segment</th>
                  <th className="px-4 py-2 text-right">n</th>
                  <th className="px-4 py-2 text-right">MAE</th>
                  <th className="px-4 py-2 text-right">Bias (Pred−Act)</th>
                  <th className="px-4 py-2 text-right">Rel. MAE</th>
                  <th className="px-4 py-2 text-right">Bench Cov.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E3A56]">
                {segRows.map((s) => (
                  <tr key={s.segment}>
                    <td className="px-4 py-2 font-medium">
                      {s.segment}{" "}
                      {s.low_sample ? (
                        <Badge tone="amber">
                          <AlertTriangle className="h-3 w-3" /> n&lt;30
                        </Badge>
                      ) : null}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{s.n}</td>
                    <td className="px-4 py-2 text-right font-semibold tabular-nums">{fmtNum(s.mae, 2)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {s.bias > 0 ? `+${fmtNum(s.bias, 2)}` : fmtNum(s.bias, 2)}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {(s.mae_relative_to_median * 100).toFixed(1)}%
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {(s.benchmark_coverage * 100).toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
      ) : null}
      <AnalyticalBrief
        question="Where does Histogram Gradient Boosting beat conventional methods, and which segments require human escalation?"
        evidence={`On n=2,078 strict-benchmark-eligible holdout listings, ML achieves MAE ${fmtNum(bench.ml_same_subset.mae, 2)} vs Cohort Median ${fmtNum(bench.cohort.mae, 2)} and Linear ${fmtNum(bench.linear_same_subset.mae, 2)}; upper-price segments (20–30K) rise to MAE 1,799.73.`}
        decision="Deploy ML forecasts as fast decision support alongside transparent cohorts, while mandatory human review gates sparse (n<30) and high-ticket vehicles."
        limitation="Evaluated on an internal 80/20 split without temporal out-of-time validation; OOF heuristic interval (±1,738.56) is non-adaptive."
        nextAction="Verify high-residual vehicle specs in Deal Analyzer and export the Model Card PDF for audit sign-off."
      />
    </div>
  );
}
