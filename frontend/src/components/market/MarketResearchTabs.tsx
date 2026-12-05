"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowDownUp, BarChart3, Layers, LineChart, Sparkles, Table as TableIcon } from "lucide-react";
import { EChart } from "@/components/charts/EChart";
import { AnalyticalBrief, Badge, Card, NoticeBanner } from "@/components/ui/Primitives";
import { fmtNum, fmtPct, modelToSlug } from "@/lib/format";
import type { AnalyticsResponse, DeepAnalyticsResponse, Filters, ListingRow, MetadataResponse } from "@/lib/types";

interface MarketResearchTabsProps {
  analytics: AnalyticsResponse;
  deep: DeepAnalyticsResponse;
  listings: { total: number; rows: ListingRow[] };
  meta: MetadataResponse | null;
  donutData: Array<{ name: string; value: number }>;
  sortBy: "price" | "year" | "mileage" | "model" | "listing_id";
  setSortBy: React.Dispatch<React.SetStateAction<"price" | "year" | "mileage" | "model" | "listing_id">>;
  setDescending: React.Dispatch<React.SetStateAction<boolean>>;
  page: number;
  setPage: React.Dispatch<React.SetStateAction<number>>;
  totalPages: number;
  toggleMulti: (key: "models" | "fuel_types" | "transmissions", value: string) => void;
  updateFilters: (fn: (prev: Filters) => Filters) => void;
}

export function MarketResearchTabs({
  analytics,
  deep,
  listings,
  meta,
  donutData,
  sortBy,
  setSortBy,
  setDescending,
  page,
  setPage,
  totalPages,
  toggleMulti,
  updateFilters,
}: MarketResearchTabsProps) {
  const [activeTab, setActiveTab] = useState<"overview" | "drivers" | "powertrain" | "ledger">("overview");
  const s = analytics.summary;
  const topSegment = analytics.by_model[0];

  const dynamicTakeaway =
    s.listings < 30
      ? `Sparse slice alert: Only ${fmtNum(s.listings)} listings match active filters (below the 30-record cohort floor). Treat medians (${fmtNum(s.median_price)}) and quartiles strictly as illustrative descriptive observations.`
      : `${topSegment ? `${topSegment.segment} leads this filtered cohort (${fmtPct(topSegment.share_pct, 1)} of ${fmtNum(s.listings)} listings, median asking ${fmtNum(topSegment.median_price)}).` : ""} Interquartile asking spread spans ${fmtNum(s.price_p25)}–${fmtNum(s.price_p75)} at median mileage ${fmtNum(s.median_mileage)}${analytics.correlations.mileage !== null && analytics.correlations.mileage !== undefined ? ` (observational mileage Pearson r = ${analytics.correlations.mileage.toFixed(2)}).` : "."}`;

  return (
    <div className="space-y-4">
      {/* Dynamic Live Filtered Decision Narrative */}
      <NoticeBanner tone={s.listings < 30 ? "amber" : "info"} title="Dynamic Slice Narrative (Live Cross-Filter Summary)">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-start gap-2">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087E8B]" />
            <span>{dynamicTakeaway}</span>
          </span>
          {topSegment ? (
            <Link
              href={`/deal-analyzer?model=${encodeURIComponent(String(topSegment.segment))}`}
              className="shrink-0 font-semibold text-[#087E8B] hover:underline"
            >
              Benchmark {String(topSegment.segment)} &rarr;
            </Link>
          ) : null}
        </div>
      </NoticeBanner>

      {/* Focused Research Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#DBE3EC] pb-2 dark:border-[#1E3A56]">
        {(
          [
            { id: "overview", label: "Overview & Portfolio Share", icon: BarChart3 },
            { id: "drivers", label: "Price Curves & Mileage Scatter", icon: LineChart },
            { id: "powertrain", label: "Powertrain, MPG & Dispersion", icon: Layers },
            { id: "ledger", label: `Benchmark Matrix & Listings (${fmtNum(listings.total)})`, icon: TableIcon },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-[#087E8B] text-white shadow-sm"
                  : "border border-[#DBE3EC] bg-white text-slate-600 hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-300"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "overview" ? (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-12">
            <Card className="p-4 lg:col-span-7">
              <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                Vehicle Portfolio Treemap (Click model tile to filter)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Tile area reflects listing share; hover for segment median asking price
              </p>
              <EChart
                height={300}
                ariaLabel="Vehicle portfolio treemap"
                onChartClick={(params: unknown) => {
                  const name = (params as { name?: string })?.name;
                  if (name && meta?.filter_options.model.includes(name)) {
                    toggleMulti("models", name);
                  }
                }}
                option={{
                  tooltip: {
                    formatter: (raw: unknown) => {
                      const p = raw as { name?: string; value?: number; data?: { median?: number; share?: number } };
                      return `<b>${p.name ?? ""}</b><br/>Listings: ${fmtNum(p.value)}<br/>Share: ${p.data?.share?.toFixed(2) ?? ""}%<br/>Median price: ${fmtNum(p.data?.median)}`;
                    },
                  },
                  series: [
                    {
                      type: "treemap",
                      roam: false,
                      breadcrumb: { show: false },
                      label: { show: true, formatter: "{b}\n{c}" },
                      data: analytics.by_model.map((m, i) => ({
                        name: String(m.segment),
                        value: m.listings,
                        median: m.median_price,
                        share: m.share_pct,
                        itemStyle: {
                          color: ["#087E8B", "#3478AD", "#0B2135", "#2A9D8F", "#577590", "#6B9080"][i % 6],
                        },
                      })),
                    },
                  ],
                }}
              />
            </Card>

            <Card className="p-4 lg:col-span-5">
              <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                Model Concentration (Top 3 vs Rest)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Denominator: {fmtNum(analytics.summary.listings)} filtered listings
              </p>
              <EChart
                height={300}
                ariaLabel="Model concentration donut chart"
                onChartClick={(params: unknown) => {
                  const name = (params as { name?: string })?.name;
                  if (name && name !== "Other Models") toggleMulti("models", name);
                }}
                option={{
                  tooltip: { trigger: "item", formatter: "{b}: {c} ({d}%)" },
                  legend: { bottom: 0 },
                  series: [
                    {
                      type: "pie",
                      radius: ["46%", "72%"],
                      center: ["50%", "44%"],
                      data: donutData,
                      color: ["#087E8B", "#3478AD", "#0B2135", "#94A3B8"],
                      label: { formatter: "{b}\n{d}%", fontSize: 11 },
                    },
                  ],
                }}
              />
            </Card>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="p-4">
              <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                Asking-Price Distribution Histogram
              </h3>
              <EChart
                height={270}
                ariaLabel="Price distribution histogram"
                option={{
                  tooltip: { trigger: "axis" },
                  xAxis: { type: "category", data: analytics.price_histogram.map((b) => b.band) },
                  yAxis: { type: "value", name: "Listings" },
                  series: [
                    {
                      type: "bar",
                      data: analytics.price_histogram.map((b) => b.count),
                      itemStyle: { color: "#087E8B", borderRadius: [4, 4, 0, 0] },
                    },
                  ],
                }}
              />
            </Card>

            <Card className="p-4">
              <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                Model-Level Asking-Price Box Plots (Top 12 Filtered Models)
              </h3>
              <EChart
                height={270}
                ariaLabel="Model-level price distribution box plots"
                option={{
                  tooltip: {
                    trigger: "item",
                    formatter: (params: unknown) => {
                      const p = params as { name?: string; value?: number[] };
                      const v = Array.isArray(p.value) ? p.value.slice(1) : [];
                      if (v.length < 5) return p.name ?? "";
                      return `<strong>Ford ${p.name}</strong><br/>Max: ${fmtNum(v[4])}<br/>Q3: ${fmtNum(v[3])}<br/>Median: ${fmtNum(v[2])}<br/>Q1: ${fmtNum(v[1])}<br/>Min: ${fmtNum(v[0])}`;
                    },
                  },
                  grid: { left: 56, right: 16, top: 18, bottom: 64 },
                  xAxis: {
                    type: "category",
                    data: deep.model_boxplots.slice(0, 12).map((b) => b.model),
                    axisLabel: { rotate: 30, interval: 0, fontSize: 10 },
                  },
                  yAxis: { type: "value", name: "Price" },
                  series: [
                    {
                      name: "Model Boxplot",
                      type: "boxplot",
                      data: deep.model_boxplots.slice(0, 12).map((b) => ({
                        value: [b.min, b.p25, b.median, b.p75, b.max],
                        itemStyle: {
                          color: b.small_sample ? "rgba(217,119,6,0.22)" : "rgba(52,120,173,0.22)",
                          borderColor: b.small_sample ? "#D97706" : "#3478AD",
                          borderWidth: 2,
                        },
                      })),
                    },
                  ],
                }}
              />
            </Card>
          </div>
        </div>
      ) : null}

      {activeTab === "drivers" ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="p-4">
            <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
              Model-Year Asking-Price Curve (Click point to filter year)
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Cross-sectional cohort medians; model year is not transaction date
            </p>
            <EChart
              height={320}
              ariaLabel="Model-year pricing curve"
              onChartClick={(params: unknown) => {
                const yr = Number((params as { name?: string })?.name);
                if (!Number.isNaN(yr)) {
                  updateFilters((prev) => ({
                    ...prev,
                    year_min: prev.year_min === yr && prev.year_max === yr ? null : yr,
                    year_max: prev.year_min === yr && prev.year_max === yr ? null : yr,
                  }));
                }
              }}
              option={{
                tooltip: { trigger: "axis" },
                legend: { top: 0 },
                xAxis: { type: "category", data: analytics.by_year.map((y) => String(y.segment)) },
                yAxis: { type: "value", name: "Price" },
                series: [
                  {
                    name: "Median",
                    type: "line",
                    data: analytics.by_year.map((y) => y.median_price),
                    itemStyle: { color: "#087E8B" },
                    lineStyle: { width: 2.5 },
                  },
                  {
                    name: "Q3",
                    type: "line",
                    lineStyle: { type: "dashed", width: 1.5 },
                    itemStyle: { color: "#3478AD" },
                    data: analytics.by_year.map((y) => y.price_p75),
                  },
                  {
                    name: "Q1",
                    type: "line",
                    lineStyle: { type: "dashed", width: 1.5 },
                    itemStyle: { color: "#94A3B8" },
                    data: analytics.by_year.map((y) => y.price_p25),
                  },
                ],
              }}
            />
          </Card>

          <Card className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                  Mileage vs Asking Price Scatterplot
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Deterministic sample n={fmtNum(analytics.scatter_sample_size)} · Pearson r ={" "}
                  {analytics.correlations.mileage?.toFixed(3) ?? "N/A"} (observational only)
                </p>
              </div>
              <Badge tone="neutral">Max 1,200 pts</Badge>
            </div>
            <EChart
              height={320}
              ariaLabel="Mileage vs asking price scatter plot"
              option={{
                tooltip: {
                  trigger: "item",
                  formatter: (raw: unknown) => {
                    const p = raw as { data?: [number, number, string, number, string] };
                    const d = p.data;
                    if (!d) return "";
                    return `<b>${d[2]} (${d[3]})</b><br/>Price: ${fmtNum(d[1])}<br/>Mileage: ${fmtNum(d[0])}<br/>Fuel: ${d[4]}`;
                  },
                },
                xAxis: { type: "value", name: "Mileage" },
                yAxis: { type: "value", name: "Asking Price" },
                series: [
                  {
                    type: "scatter",
                    symbolSize: 5,
                    itemStyle: { color: "#3478AD", opacity: 0.65 },
                    data: analytics.scatter.map((pt) => [pt.mileage, pt.price, pt.model, pt.year, pt.fuelType]),
                  },
                ],
              }}
            />
          </Card>
        </div>
      ) : null}

      {activeTab === "powertrain" ? (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="p-4">
            <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
              Fuel Composition (Click to filter)
            </h3>
            <EChart
              height={280}
              ariaLabel="Fuel composition bar chart"
              onChartClick={(params: unknown) => {
                const f = (params as { name?: string })?.name;
                if (f) toggleMulti("fuel_types", f);
              }}
              option={{
                tooltip: { trigger: "axis" },
                xAxis: { type: "category", data: analytics.by_fuel.map((f) => String(f.segment)) },
                yAxis: { type: "value" },
                series: [
                  {
                    type: "bar",
                    data: analytics.by_fuel.map((f) => f.listings),
                    itemStyle: { color: "#087E8B", borderRadius: [4, 4, 0, 0] },
                  },
                ],
              }}
            />
          </Card>

          <Card className="p-4">
            <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
              Transmission Mix (Click to filter)
            </h3>
            <EChart
              height={280}
              ariaLabel="Transmission composition bar chart"
              onChartClick={(params: unknown) => {
                const t = (params as { name?: string })?.name;
                if (t) toggleMulti("transmissions", t);
              }}
              option={{
                tooltip: { trigger: "axis" },
                xAxis: { type: "category", data: analytics.by_transmission.map((t) => String(t.segment)) },
                yAxis: { type: "value" },
                series: [
                  {
                    type: "bar",
                    data: analytics.by_transmission.map((t) => t.listings),
                    itemStyle: { color: "#3478AD", borderRadius: [4, 4, 0, 0] },
                  },
                ],
              }}
            />
          </Card>

          <Card className="p-4">
            <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
              Recorded Fuel Efficiency (Top 10 Models MPG)
            </h3>
            <EChart
              height={280}
              ariaLabel="Recorded MPG comparison across models"
              option={{
                tooltip: { trigger: "axis" },
                grid: { left: 100, right: 42, top: 14, bottom: 24 },
                xAxis: { type: "value", name: "MPG" },
                yAxis: {
                  type: "category",
                  data: deep.mpg_by_model.slice(0, 10).map((m) => m.model).reverse(),
                },
                series: [
                  {
                    type: "bar",
                    data: deep.mpg_by_model.slice(0, 10).map((m) => Number(m.median_mpg.toFixed(1))).reverse(),
                    itemStyle: { color: "#0B2135", borderRadius: [0, 4, 4, 0] },
                  },
                ],
              }}
            />
          </Card>
        </div>
      ) : null}

      {activeTab === "ledger" ? (
        <div className="space-y-5">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#DBE3EC] px-4 py-3 dark:border-[#1E3A56]">
              <div>
                <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                  Interactive Model Benchmarking Matrix
                </h3>
                <p className="text-xs text-slate-500">Click any model row to cross-filter</p>
              </div>
              <Badge tone="neutral">{analytics.by_model.length} model(s)</Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F7FA] text-[11px] uppercase text-slate-500 dark:bg-[#0A1B2B]">
                  <tr>
                    <th className="px-4 py-2.5">Model</th>
                    <th className="px-4 py-2.5 text-right">Listings</th>
                    <th className="px-4 py-2.5 text-right">Share</th>
                    <th className="px-4 py-2.5 text-right">Median Price</th>
                    <th className="px-4 py-2.5 text-right">Q1 – Q3</th>
                    <th className="px-4 py-2.5 text-right">Median Mileage</th>
                    <th className="px-4 py-2.5 text-right">Median MPG</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E3A56]">
                  {analytics.by_model.map((r) => {
                    const maxMed = Math.max(...analytics.by_model.map((x) => x.median_price), 1);
                    const pctWidth = Math.round((r.median_price / maxMed) * 100);
                    return (
                      <tr
                        key={String(r.segment)}
                        onClick={() => toggleMulti("models", String(r.segment))}
                        className="cursor-pointer hover:bg-slate-50 dark:hover:bg-[#132D46]"
                      >
                        <td className="px-4 py-2 font-semibold">
                          {String(r.segment)}{" "}
                          {r.small_sample ? <Badge tone="amber">n&lt;30</Badge> : null}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">{fmtNum(r.listings)}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{r.share_pct.toFixed(2)}%</td>
                        <td className="px-4 py-2 text-right font-semibold tabular-nums">
                          <div className="inline-flex w-28 flex-col items-end gap-1">
                            <span>{fmtNum(r.median_price)}</span>
                            <span className="h-1 w-full rounded bg-slate-200 dark:bg-slate-700">
                              <span className="block h-1 rounded bg-[#087E8B]" style={{ width: `${pctWidth}%` }} />
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums text-slate-500">
                          {fmtNum(r.price_p25)}–{fmtNum(r.price_p75)}
                        </td>
                        <td className="px-4 py-2 text-right tabular-nums">{fmtNum(r.median_mileage)}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{r.median_mpg.toFixed(1)}</td>
                        <td className="px-4 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                          <Link
                            href={`/showroom/${modelToSlug(String(r.segment))}`}
                            className="text-[11px] font-semibold text-[#087E8B] hover:underline"
                          >
                            3D Studio
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DBE3EC] px-4 py-3 dark:border-[#1E3A56]">
              <div>
                <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                  Paginated Historical Listings Explorer
                </h3>
                <p className="text-xs text-slate-500">
                  Server-side sorting &amp; pagination ({fmtNum(listings.total)} matching listings)
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span>Page {page} of {totalPages}</span>
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-slate-200 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded border border-slate-200 px-2.5 py-1 disabled:opacity-40 dark:border-slate-700"
                >
                  Next
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F7FA] text-[11px] uppercase text-slate-500 dark:bg-[#0A1B2B]">
                  <tr>
                    {(
                      [
                        { id: "listing_id", label: "ID" },
                        { id: "model", label: "Model" },
                        { id: "year", label: "Year" },
                        { id: "price", label: "Asking Price" },
                        { id: "mileage", label: "Mileage" },
                      ] as const
                    ).map((col) => (
                      <th key={col.id} className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (sortBy === col.id) setDescending((d) => !d);
                            else {
                              setSortBy(col.id);
                              setDescending(true);
                            }
                          }}
                          className="inline-flex items-center gap-1 font-semibold hover:text-[#087E8B]"
                        >
                          {col.label} <ArrowDownUp className="h-3 w-3" />
                        </button>
                      </th>
                    ))}
                    <th className="px-4 py-2.5">Transmission</th>
                    <th className="px-4 py-2.5">Fuel</th>
                    <th className="px-4 py-2.5 text-right">Engine</th>
                    <th className="px-4 py-2.5 text-right">MPG</th>
                    <th className="px-4 py-2.5 text-right">Tax</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E3A56]">
                  {listings.rows.map((r) => (
                    <tr key={r.listing_id} className="hover:bg-slate-50 dark:hover:bg-[#132D46]">
                      <td className="px-4 py-2 font-mono text-[11px] text-slate-500">#{r.listing_id}</td>
                      <td className="px-4 py-2 font-semibold">{r.model}</td>
                      <td className="px-4 py-2 tabular-nums">{r.year}</td>
                      <td className="px-4 py-2 font-semibold tabular-nums text-[#087E8B] dark:text-[#22B8C9]">
                        {fmtNum(r.price)}
                      </td>
                      <td className="px-4 py-2 tabular-nums">{fmtNum(r.mileage)}</td>
                      <td className="px-4 py-2">{r.transmission}</td>
                      <td className="px-4 py-2">{r.fuelType}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{r.engineSize.toFixed(1)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{r.mpg.toFixed(1)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{fmtNum(r.tax)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : null}

      <AnalyticalBrief
        question="How are supply concentration, model-year cohorts, mileage spread, and powertrain mix distributed inside the active filter slice?"
        evidence={`Summarizes ${fmtNum(s?.listings ?? 0)} filtered historical listings (median asking ${fmtNum(s?.median_price ?? 0)}, IQR ${fmtNum(s?.price_p25 ?? 0)}–${fmtNum(s?.price_p75 ?? 0)}).`}
        decision="Identifies high-density comparable segments vs sparse n<30 tail models before launching vehicle-level pricing checks."
        limitation="Listing volume is sample composition, not dealer inventory age, customer demand, or realized sales; source units require confirmation."
        nextAction="Export filtered CSV/Markdown/PDF summaries or hand off anomalous records to Deal Analyzer for strict 6-key peer screening."
      />
    </div>
  );
}
