"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, Info, TrendingDown, TrendingUp } from "lucide-react";
import { api } from "@/lib/api";
import { EMPTY_FILTERS, type DeepAnalyticsResponse, type EvidenceSummaryResponse } from "@/lib/types";
import { buildHistogramBins, fmtNum, fmtPct } from "@/lib/format";
import { AnalyticalBrief, Badge, Card, KpiCard, NoticeBanner, SectionHeader } from "@/components/ui/Primitives";
import { EChart } from "@/components/charts/EChart";

export default function StatisticsPage() {
  const [evidence, setEvidence] = useState<EvidenceSummaryResponse | null>(null);
  const [deep, setDeep] = useState<DeepAnalyticsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"cohorts" | "correlations">("cohorts");

  const loadStatistics = useCallback(() => {
    setError(null);
    Promise.all([api.evidenceSummary(), api.deepAnalytics(EMPTY_FILTERS)])
      .then(([e, d]) => {
        setEvidence(e);
        setDeep(d);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load statistical evidence."));
  }, []);

  useEffect(() => {
    loadStatistics();
  }, [loadStatistics]);

  const yearBins = useMemo(
    () =>
      evidence
        ? buildHistogramBins(
            evidence.matched_year_cohorts.map((c) => Number(c.pct_difference)),
            18
          )
        : [],
    [evidence]
  );

  if (error) {
    return (
      <NoticeBanner tone="red" title="Failed to load statistical intelligence" onRetry={loadStatistics}>
        {error}
      </NoticeBanner>
    );
  }

  if (!evidence || !deep) {
    return <Card className="h-96 animate-pulse p-6" />;
  }

  const w = evidence.summary.within_spec_mileage;
  const my = evidence.summary.matched_year;
  const cols = ["price", "year", "mileage", "tax", "mpg", "engineSize"];

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Executed Econometric & Matched-Cohort Research"
        title="Pricing & Statistical Intelligence"
        description="Fixed whole-snapshot econometric and specification-matched evidence. All estimates below describe cross-sectional associations in historical asking prices, not causal depreciation or future price changes."
      />

      {/* Core Statistical Findings KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Controlled Mileage Effect (+10k)"
          value={`${w.pct_per_10k.toFixed(2)}%`}
          subvalue={`95% cluster CI: [${w.ci95_pct[0].toFixed(2)}%, ${w.ci95_pct[1].toFixed(2)}%] · within R² ${w.within_r2.toFixed(3)}`}
          badge="Fixed Whole-Snapshot"
          tone="teal"
        />
        <KpiCard
          label="Regression Specification Scope"
          value={fmtNum(w.n)}
          subvalue={`${w.groups} exact-spec groups (>=20 rows, engineSize > 0)`}
          badge="Cluster-Robust OLS"
          tone="blue"
        />
        <KpiCard
          label="Matched Adjacent-Year Premium"
          value={`+${my.median_pct.toFixed(2)}%`}
          subvalue={`IQR ${my.p25.toFixed(2)}%–${my.p75.toFixed(2)}% · ${Math.round(my.positive_share * my.cohorts)}/${my.cohorts} positive`}
          badge={`${my.cohorts} Cohorts`}
          tone="green"
        />
        <KpiCard
          label="Matched Mileage Transitions"
          value="100% Negative"
          subvalue={`${evidence.matched_mileage_cohorts.length} paired cohorts across 3 band steps (all < 0)`}
          badge="71 Comparisons"
          tone="teal"
        />
      </div>

      {/* Methodology & Causation Caveat */}
      <NoticeBanner tone="amber" title="Observational Scope: Correlation vs. Causation">
        Within-specification regression demeans log(asking price) and mileage within identical{" "}
        <code>(model, year, fuelType, transmission, engineSize)</code> groups using cluster-robust standard errors.
        Adjacent model-year comparisons match exact specification and mileage band (&gt;=20 listings per cell).
        Because trim grade, physical condition, service history, and listing date are unobserved, these results
        must NOT be interpreted as causal wear-and-tear depreciation rates.
      </NoticeBanner>

      {/* Focused Statistical Research Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#DBE3EC] pb-2 dark:border-[#1E3A56]">
        <button
          type="button"
          onClick={() => setActiveTab("cohorts")}
          className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === "cohorts"
              ? "bg-[#087E8B] text-white shadow-sm"
              : "border border-[#DBE3EC] bg-white text-slate-600 hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-300"
          }`}
        >
          Matched Cohort Effects (Mileage &amp; Model Year)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("correlations")}
          className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
            activeTab === "correlations"
              ? "bg-[#087E8B] text-white shadow-sm"
              : "border border-[#DBE3EC] bg-white text-slate-600 hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-300"
          }`}
        >
          6×6 Pearson Heatmap &amp; Powertrain Efficiency
        </button>
      </div>

      {/* Matched Mileage Transitions & Matched Year Distribution */}
      {activeTab === "cohorts" ? (
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0B2135] dark:text-white">
                <TrendingDown className="h-4 w-4 text-[#087E8B]" />
                Matched Mileage-Band Price Drops (71 Exact-Spec Pairs)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Median % difference moving to next mileage band within identical model/year/fuel/trans/engine
              </p>
            </div>
            <Badge tone="teal">100% Negative</Badge>
          </div>
          <EChart
            height={280}
            ariaLabel="Matched mileage band percentage price difference chart"
            option={{
              tooltip: { trigger: "axis" },
              xAxis: {
                type: "category",
                data: evidence.matched_mileage_summary.map((m) => `${m.from_band} → ${m.to_band}`),
              },
              yAxis: { type: "value", name: "% Median Diff" },
              series: [
                {
                  type: "bar",
                  data: evidence.matched_mileage_summary.map((m) => Number(m.median_pct.toFixed(2))),
                  itemStyle: { color: "#087E8B", borderRadius: [0, 0, 4, 4] },
                  label: { show: true, position: "bottom", formatter: "{c}%" },
                },
              ],
            }}
          />
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F7FA] text-[11px] uppercase text-slate-500 dark:bg-[#0A1B2B]">
                <tr>
                  <th className="px-3 py-1.5">Band Transition</th>
                  <th className="px-3 py-1.5 text-right">Cohorts</th>
                  <th className="px-3 py-1.5 text-right">Median %</th>
                  <th className="px-3 py-1.5 text-right">IQR (P25–P75)</th>
                  <th className="px-3 py-1.5 text-right">Negative Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E3A56]">
                {evidence.matched_mileage_summary.map((m) => (
                  <tr key={`${m.from_band}-${m.to_band}`}>
                    <td className="px-3 py-1.5 font-medium">{m.from_band} → {m.to_band}</td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{m.cohorts}</td>
                    <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-[#087E8B]">
                      {m.median_pct.toFixed(2)}%
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums text-slate-500">
                      {m.p25.toFixed(2)}% to {m.p75.toFixed(2)}%
                    </td>
                    <td className="px-3 py-1.5 text-right tabular-nums">{fmtPct(m.negative_share * 100, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0B2135] dark:text-white">
                <TrendingUp className="h-4 w-4 text-[#3478AD]" />
                Adjacent Model-Year Premiums (92 Matched Cohorts)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Distribution of % asking-price differences between year t and year t+1 within identical specs
              </p>
            </div>
            <Badge tone="blue">Median +{my.median_pct.toFixed(2)}%</Badge>
          </div>
          <EChart
            height={320}
            ariaLabel="Histogram of 92 adjacent model-year percentage premiums"
            option={{
              tooltip: {
                trigger: "axis",
                formatter: (params: unknown) => {
                  const arr = Array.isArray(params) ? params : [params];
                  const first = arr[0] as { data?: [number, number]; dataIndex?: number };
                  const bin = typeof first?.dataIndex === "number" ? yearBins[first.dataIndex] : undefined;
                  if (!bin) return "";
                  return `Premium Band: <strong>${bin.start.toFixed(1)}% to ${bin.end.toFixed(1)}%</strong><br/>Cohorts: <strong>${bin.count}</strong>`;
                },
              },
              grid: { left: 52, right: 24, top: 32, bottom: 48 },
              xAxis: {
                type: "value",
                name: "Adjacent Newer-Year Premium (%)",
                nameLocation: "middle",
                nameGap: 30,
                min: yearBins.length ? Math.floor(yearBins[0].start / 5) * 5 : undefined,
                max: yearBins.length ? Math.ceil(yearBins[yearBins.length - 1].end / 5) * 5 : undefined,
              },
              yAxis: { type: "value", name: "Matched Cohorts" },
              series: [
                {
                  name: "Matched Cohorts",
                  type: "bar",
                  barWidth: "88%",
                  itemStyle: { color: "#3478AD", borderRadius: [3, 3, 0, 0] },
                  data: yearBins.map((b) => [b.center, b.count]),
                  markLine: {
                    symbol: "none",
                    lineStyle: { color: "#087E8B", width: 2.5, type: "dashed" },
                    label: {
                      show: true,
                      position: "end",
                      formatter: `Median +${my.median_pct.toFixed(2)}%`,
                      color: "#087E8B",
                      fontWeight: 600,
                    },
                    data: [{ xAxis: my.median_pct }],
                  },
                },
              ],
            }}
          />
          <p className="mt-2 text-xs text-slate-500">
            Dashed line marks median +{my.median_pct.toFixed(2)}%. Overlapping cohorts across consecutive years are
            equal-weighted and should not be treated as independent hypothesis tests.
          </p>
        </Card>
      </div>
      ) : null}

      {/* 6x6 Correlation Heatmap & Fuel Efficiency */}
      {activeTab === "correlations" ? (
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0B2135] dark:text-white">
            <Activity className="h-4 w-4 text-[#087E8B]" />
            Numeric Feature Correlation Heatmap (Filtered Demo Subset)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Pearson correlation matrix across price, year, mileage, tax, MPG, and engine size
          </p>
          <EChart
            height={330}
            ariaLabel="Numeric feature Pearson correlation heatmap"
            option={{
              tooltip: { position: "top" },
              grid: { top: 14, bottom: 72, left: 78, right: 20 },
              xAxis: { type: "category", data: cols, splitArea: { show: true } },
              yAxis: { type: "category", data: cols, splitArea: { show: true } },
              visualMap: {
                min: -1,
                max: 1,
                calculable: true,
                orient: "horizontal",
                left: "center",
                bottom: 0,
                inRange: { color: ["#DC2626", "#F8FAFC", "#087E8B"] },
              },
              series: [
                {
                  type: "heatmap",
                  data: deep.correlation_matrix.map((cell) => [
                    cols.indexOf(cell.x),
                    cols.indexOf(cell.y),
                    cell.r ?? 0,
                  ]),
                  label: { show: true, fontSize: 10 },
                },
              ],
            }}
          />
        </Card>

        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0B2135] dark:text-white">
            <Info className="h-4 w-4 text-[#3478AD]" />
            Fuel Efficiency &amp; Sparse Segment Warnings
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Recorded MPG and asking price across fuel categories; small segments (&lt;30) flagged
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F7FA] text-[11px] uppercase text-slate-500 dark:bg-[#0A1B2B]">
                <tr>
                  <th className="px-3 py-2">Fuel Type</th>
                  <th className="px-3 py-2 text-right">Listings</th>
                  <th className="px-3 py-2 text-right">Median Price</th>
                  <th className="px-3 py-2 text-right">Median MPG</th>
                  <th className="px-3 py-2">Reliability</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E3A56]">
                {deep.mpg_by_fuel.map((f) => (
                  <tr key={f.fuelType}>
                    <td className="px-3 py-2 font-semibold">{f.fuelType}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{fmtNum(f.listings)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{fmtNum(f.median_price)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{f.median_mpg.toFixed(1)}</td>
                    <td className="px-3 py-2">
                      {f.small_sample ? (
                        <Badge tone="amber">
                          <AlertTriangle className="h-3 w-3" /> Sparse (n&lt;30)
                        </Badge>
                      ) : (
                        <Badge tone="green">Well-Supported</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200">
            <strong>Data Anomalies &amp; Unverified Extremes:</strong> 51 records retain <code>engineSize = 0</code>{" "}
            and rare records reach recorded MPG &gt; 200 (up to 201.8). Do not interpret unadjusted fuel differences
            without controlling for model year and trim mix.
          </div>
          <AnalyticalBrief
            question="Which continuous specification associations hold inside matched vehicle specs vs raw unadjusted correlations?"
            evidence="Controlled fixed-group OLS estimates -5.46% asking price per +10k mileage (n=15,083); matched cohorts confirm +10.04% newer-year shift (92 pairs) and 100% negative mileage steps (71 pairs)."
            decision="Requires analysts to adjust comparisons for model year and mileage band rather than comparing raw model or fuel medians."
            limitation="Observational snapshot omitting trim, condition, and listing timestamps; coefficients reflect cross-sectional association, not causal wear depreciation."
            nextAction="Apply exact 6-feature cohort screening in Deal Analyzer to isolate specification-controlled comps."
          />
        </Card>
      </div>
      ) : null}
    </div>
  );
}
