"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  BarChart3,
  Download,
  FileText,
  Filter,
  Layers,
  LineChart,
  RotateCcw,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import {
  EMPTY_FILTERS,
  type AnalyticsResponse,
  type DeepAnalyticsResponse,
  type EvidenceSummaryResponse,
  type Filters,
  type ListingRow,
  type MetadataResponse,
} from "@/lib/types";
import { buildHistogramBins, fmtNum, fmtPct } from "@/lib/format";
import { useIntelligence } from "@/context/IntelligenceContext";
import {
  Badge,
  Card,
  ExpandablePanel,
  KpiCard,
  NoticeBanner,
  SectionHeader,
  TabBar,
} from "@/components/ui/Primitives";
import { MarketResearchTabs } from "@/components/market/MarketResearchTabs";
import { EChart } from "@/components/charts/EChart";

export type MarketTab = "overview" | "trends" | "segments" | "statistical";

const TAB_TO_CHILD: Record<Exclude<MarketTab, "statistical">, "overview" | "drivers" | "segments"> = {
  overview: "overview",
  trends: "drivers",
  segments: "segments",
};

export function MarketAnalyticsWorkspace({ defaultTab = "overview" }: { defaultTab?: MarketTab }) {
  const searchParams = useSearchParams();
  const paramTab = searchParams.get("tab") as MarketTab | null;
  const resolvedDefault: MarketTab =
    paramTab && ["overview", "trends", "segments", "statistical"].includes(paramTab)
      ? paramTab
      : defaultTab;

  const [activeTab, setActiveTab] = useState<MarketTab>(resolvedDefault);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [statView, setStatView] = useState<"cohorts" | "correlations">("cohorts");

  const { filters, setFilters, resetFilters, activeFilterCount } = useIntelligence();
  const [meta, setMeta] = useState<MetadataResponse | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [deep, setDeep] = useState<DeepAnalyticsResponse | null>(null);
  const [evidence, setEvidence] = useState<EvidenceSummaryResponse | null>(null);
  const [listings, setListings] = useState<{ total: number; rows: ListingRow[] }>({
    total: 0,
    rows: [],
  });

  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState<"price" | "year" | "mileage" | "model" | "listing_id">("price");
  const [descending, setDescending] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    api.metadata().then(setMeta).catch(() => {});
    api.evidenceSummary().then(setEvidence).catch(() => {});
  }, []);

  const fetchMarket = useCallback(
    async (activeFilters: Filters, pageNum: number, sortCol: typeof sortBy, desc: boolean) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);
      setError(null);
      try {
        const [a, d, l] = await Promise.all([
          api.analytics(activeFilters, ctrl.signal),
          api.deepAnalytics(activeFilters, ctrl.signal),
          api.listings(
            { filters: activeFilters, page: pageNum, page_size: 20, sort_by: sortCol, descending: desc },
            ctrl.signal
          ),
        ]);
        setAnalytics(a);
        setDeep(d);
        setListings({ total: l.total, rows: l.rows });
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Failed to load market analytics.");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchMarket(filters, page, sortBy, descending);
    }, 250);
    return () => clearTimeout(timer);
  }, [filters, page, sortBy, descending, fetchMarket]);

  const updateFilters = (updater: (prev: Filters) => Filters) => {
    setPage(1);
    setFilters(updater);
  };

  const toggleMulti = <K extends "models" | "fuel_types" | "transmissions" | "engine_sizes">(
    key: K,
    val: Filters[K][number]
  ) => {
    updateFilters((prev) => {
      const current = prev[key] as Array<Filters[K][number]>;
      const next = current.includes(val) ? current.filter((x) => x !== val) : [...current, val];
      return { ...prev, [key]: next };
    });
  };

  const handleExport = async (kind: "csv" | "md" | "pdf") => {
    setDownloading(kind);
    setError(null);
    try {
      if (kind === "csv") await api.exportCsv(filters);
      else if (kind === "md") await api.exportMarkdown(filters);
      else await api.exportPdf({ report_type: "market_overview", filters });
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to export ${kind.toUpperCase()} report.`);
    } finally {
      setDownloading(null);
    }
  };

  const donutData = useMemo(() => {
    if (!analytics?.by_model.length) return [];
    const top3 = analytics.by_model.slice(0, 3);
    const restCount = analytics.by_model.slice(3).reduce((acc, r) => acc + r.listings, 0);
    const items = top3.map((r) => ({ name: r.segment as string, value: r.listings }));
    if (restCount > 0) items.push({ name: "Other Models", value: restCount });
    return items;
  }, [analytics]);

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

  const s = analytics?.summary;
  const isFiltered = activeFilterCount > 0;
  const totalPages = Math.max(1, Math.ceil(listings.total / 20));
  const w = evidence?.summary.within_spec_mileage;
  const my = evidence?.summary.matched_year;
  const cols = ["price", "year", "mileage", "tax", "mpg", "engineSize"];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Market Analytics"
        description="Explore synthetic market distributions, model-year pricing trends, powertrain segments, and within-specification econometric relationships."
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleExport("csv")}
              disabled={downloading !== null}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2135] hover:border-[#087E8B] dark:border-[#1E3A56] dark:bg-[#0D2236] dark:text-white"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={() => handleExport("md")}
              disabled={downloading !== null}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2135] hover:border-[#087E8B] dark:border-[#1E3A56] dark:bg-[#0D2236] dark:text-white"
            >
              <FileText className="h-3.5 w-3.5" /> Markdown
            </button>
            <button
              type="button"
              onClick={() => handleExport("pdf")}
              disabled={downloading !== null}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066772]"
            >
              <Download className="h-3.5 w-3.5" /> {downloading === "pdf" ? "Building PDF..." : "PDF Report"}
            </button>
          </div>
        }
      />

      <TabBar
        ariaLabel="Market Analytics sections"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: "overview", label: "Market Overview", icon: BarChart3 },
          { id: "trends", label: "Pricing Trends", icon: LineChart },
          { id: "segments", label: "Segment Analysis", icon: Layers },
          { id: "statistical", label: "Statistical Insights", icon: Activity },
        ]}
      />

      {activeTab !== "statistical" ? (
        <>
          {/* Compact Filter Bar */}
          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-[#087E8B]" />
                <span className="text-xs font-bold uppercase tracking-wider text-[#0B2135] dark:text-white">
                  Filters
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-300">
                  {isFiltered
                    ? `${activeFilterCount} filter group(s) active`
                    : `Public demo sample (${fmtNum(listings.total)} rows)`}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdvancedFilters((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#DBE3EC] px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#1E3A56] dark:text-slate-200 dark:hover:bg-[#132D46]"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  {showAdvancedFilters ? "Hide Range Filters" : "More Filters"}
                </button>
                {isFiltered ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPage(1);
                      resetFilters();
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Reset
                  </button>
                ) : null}
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div>
                <label className="text-[11px] font-medium text-slate-500">Model</label>
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) toggleMulti("models", e.target.value);
                  }}
                  aria-label="Select model filter"
                  className="mt-1 w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 text-xs dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                >
                  <option value="">All 23 models...</option>
                  {meta?.filter_options.model.map((m) => (
                    <option key={m} value={m}>
                      {filters.models.includes(m) ? `✓ ${m}` : m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="text-[11px] font-medium text-slate-500">Fuel Type</span>
                <div className="mt-1 flex flex-wrap gap-1">
                  {(meta?.filter_options.fuelType ?? ["Petrol", "Diesel", "Hybrid", "Electric", "Other"]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => toggleMulti("fuel_types", f)}
                      className={`rounded border px-2 py-1 text-[11px] font-medium ${
                        filters.fuel_types.includes(f)
                          ? "border-[#087E8B] bg-[#087E8B] text-white"
                          : "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-[#0B1D2E] dark:text-slate-300"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[11px] font-medium text-slate-500">Transmission</span>
                <div className="mt-1 flex flex-wrap gap-1">
                  {(meta?.filter_options.transmission ?? ["Manual", "Automatic", "Semi-Auto"]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleMulti("transmissions", t)}
                      className={`rounded border px-2 py-1 text-[11px] font-medium ${
                        filters.transmissions.includes(t)
                          ? "border-[#3478AD] bg-[#3478AD] text-white"
                          : "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-[#0B1D2E] dark:text-slate-300"
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {showAdvancedFilters ? (
              <div className="mt-3 grid gap-3 border-t border-slate-100 pt-3 dark:border-[#1E3A56] sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Engine Size (L)
                  </label>
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value !== "") toggleMulti("engine_sizes", Number(e.target.value));
                    }}
                    aria-label="Select engine size filter"
                    className="mt-1.5 w-full rounded border border-[#DBE3EC] bg-white px-2 py-1.5 text-xs dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
                  >
                    <option value="">All engine sizes...</option>
                    {meta?.filter_options.engineSize.map((eng) => (
                      <option key={eng} value={eng}>
                        {filters.engine_sizes.includes(eng) ? `✓ ${eng.toFixed(1)}L` : `${eng.toFixed(1)}L`}
                      </option>
                    ))}
                  </select>
                </div>
                {[
                  { label: "Year (1996–2020)", minKey: "year_min" as const, maxKey: "year_max" as const, step: 1 },
                  { label: "Asking Price", minKey: "price_min" as const, maxKey: "price_max" as const, step: 500 },
                  { label: "Mileage", minKey: "mileage_min" as const, maxKey: "mileage_max" as const, step: 2500 },
                  { label: "MPG", minKey: "mpg_min" as const, maxKey: "mpg_max" as const, step: 5 },
                ].map((b) => (
                  <div key={b.label}>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{b.label}</p>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        step={b.step}
                        placeholder="Min"
                        aria-label={`${b.label} minimum`}
                        value={filters[b.minKey] ?? ""}
                        onChange={(e) =>
                          updateFilters((prev) => ({
                            ...prev,
                            [b.minKey]: e.target.value === "" ? null : Number(e.target.value),
                          }))
                        }
                        className="w-full rounded border border-[#DBE3EC] bg-white px-2 py-1 text-xs tabular-nums dark:border-[#1E3A56] dark:bg-[#0D2236]"
                      />
                      <input
                        type="number"
                        step={b.step}
                        placeholder="Max"
                        aria-label={`${b.label} maximum`}
                        value={filters[b.maxKey] ?? ""}
                        onChange={(e) =>
                          updateFilters((prev) => ({
                            ...prev,
                            [b.maxKey]: e.target.value === "" ? null : Number(e.target.value),
                          }))
                        }
                        className="w-full rounded border border-[#DBE3EC] bg-white px-2 py-1 text-xs tabular-nums dark:border-[#1E3A56] dark:bg-[#0D2236]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {isFiltered ? (
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 dark:border-[#1E3A56]">
                {filters.models.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleMulti("models", m)}
                    className="inline-flex items-center gap-1 rounded-md bg-[#087E8B]/10 px-2 py-0.5 text-[11px] font-medium text-[#087E8B]"
                  >
                    Model: {m} <X className="h-3 w-3" />
                  </button>
                ))}
                {filters.engine_sizes.map((eng) => (
                  <button
                    key={eng}
                    type="button"
                    onClick={() => toggleMulti("engine_sizes", eng)}
                    className="inline-flex items-center gap-1 rounded-md bg-[#3478AD]/10 px-2 py-0.5 text-[11px] font-medium text-[#3478AD]"
                  >
                    Engine: {eng.toFixed(1)}L <X className="h-3 w-3" />
                  </button>
                ))}
              </div>
            ) : null}
          </Card>

          {error ? (
            <NoticeBanner
              tone="red"
              title="Analytics Query Error"
              onRetry={() => fetchMarket(filters, page, sortBy, descending)}
            >
              {error}
            </NoticeBanner>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Filtered Listings"
              value={s ? fmtNum(s.listings) : "—"}
              subvalue={s ? `${fmtPct(s.share_of_dataset_pct, 2)} of demo sample · ${s.models} model(s)` : "Loading..."}
              tone="teal"
            />
            <KpiCard
              label="Median Asking Price"
              value={s ? fmtNum(s.median_price) : "—"}
              subvalue={
                s && s.mean_price !== null
                  ? `Mean ${fmtNum(s.mean_price, 2)} · IQR ${fmtNum(s.price_p25)}–${fmtNum(s.price_p75)}`
                  : "No matching rows"
              }
              tone="blue"
            />
            <KpiCard
              label="Price Range"
              value={s && s.min_price !== null ? `${fmtNum(s.min_price)}–${fmtNum(s.max_price)}` : "Unavailable"}
              subvalue="Observed asking bounds (dataset units)"
            />
            <KpiCard
              label="Median Mileage & MPG"
              value={
                s && s.median_mileage !== null
                  ? `${fmtNum(s.median_mileage)} | ${s.median_mpg?.toFixed(1) ?? "—"} MPG`
                  : "Unavailable"
              }
              subvalue={loading ? "Updating..." : "Filter-responsive snapshot medians"}
            />
          </div>

          {s && s.listings === 0 ? (
            <Card className="p-8 text-center">
              <p className="text-base font-semibold text-[#0B2135] dark:text-white">
                0 listings match the active filters
              </p>
              <button
                type="button"
                onClick={() => {
                  setPage(1);
                  setFilters(EMPTY_FILTERS);
                }}
                className="mt-4 rounded-lg bg-[#087E8B] px-4 py-2 text-xs font-semibold text-white"
              >
                Clear Filters
              </button>
            </Card>
          ) : analytics && deep ? (
            <MarketResearchTabs
              analytics={analytics}
              deep={deep}
              listings={listings}
              meta={meta}
              donutData={donutData}
              sortBy={sortBy}
              setSortBy={setSortBy}
              setDescending={setDescending}
              page={page}
              setPage={setPage}
              totalPages={totalPages}
              toggleMulti={toggleMulti}
              updateFilters={updateFilters}
              controlledTab={TAB_TO_CHILD[activeTab]}
            />
          ) : (
            <Card className="h-80 animate-pulse p-6" />
          )}
        </>
      ) : !evidence || !deep || !w || !my ? (
        <Card className="h-96 animate-pulse p-6" />
      ) : (
        /* Tab 4: Statistical Insights (Econometric Findings First, Technical Specs Second) */
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Mileage Effect (+10k)"
              value={`${w.pct_per_10k.toFixed(2)}%`}
              subvalue={`95% CI: [${w.ci95_pct[0].toFixed(2)}%, ${w.ci95_pct[1].toFixed(2)}%] · within R² ${w.within_r2.toFixed(3)}`}
              tone="teal"
            />
            <KpiCard
              label="Regression Scope"
              value={fmtNum(w.n)}
              subvalue={`${w.groups} exact-spec groups (n ≥ 20)`}
              tone="blue"
            />
            <KpiCard
              label="Adjacent-Year Premium"
              value={`+${my.median_pct.toFixed(2)}%`}
              subvalue={`IQR ${my.p25.toFixed(2)}%–${my.p75.toFixed(2)}% across ${my.cohorts} cohorts`}
              tone="green"
            />
            <KpiCard
              label="Mileage Step Consistency"
              value="100% Negative"
              subvalue={`${evidence.matched_mileage_cohorts.length} paired transitions across 3 band steps`}
              tone="teal"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setStatView("cohorts")}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                statView === "cohorts"
                  ? "bg-[#0B2135] text-white dark:bg-[#087E8B]"
                  : "border border-[#DBE3EC] bg-white text-slate-700 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-200"
              }`}
            >
              Matched Cohort Effects (Mileage &amp; Year)
            </button>
            <button
              type="button"
              onClick={() => setStatView("correlations")}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                statView === "correlations"
                  ? "bg-[#0B2135] text-white dark:bg-[#087E8B]"
                  : "border border-[#DBE3EC] bg-white text-slate-700 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-200"
              }`}
            >
              6×6 Pearson Correlations &amp; Fuel MPG
            </button>
          </div>

          {statView === "cohorts" ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0B2135] dark:text-white">
                      <TrendingDown className="h-4 w-4 text-[#087E8B]" />
                      Matched Mileage-Band Price Drops (71 Pairs)
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Median % difference moving to higher mileage within identical specifications
                    </p>
                  </div>
                  <Badge tone="teal">100% Negative</Badge>
                </div>
                <EChart
                  height={260}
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
                        <th className="px-3 py-1.5">Transition</th>
                        <th className="px-3 py-1.5 text-right">Cohorts</th>
                        <th className="px-3 py-1.5 text-right">Median %</th>
                        <th className="px-3 py-1.5 text-right">IQR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#1E3A56]">
                      {evidence.matched_mileage_summary.map((m) => (
                        <tr key={`${m.from_band}-${m.to_band}`}>
                          <td className="px-3 py-1.5 font-medium">
                            {m.from_band} → {m.to_band}
                          </td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{m.cohorts}</td>
                          <td className="px-3 py-1.5 text-right font-semibold tabular-nums text-[#087E8B]">
                            {m.median_pct.toFixed(2)}%
                          </td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-slate-500">
                            {m.p25.toFixed(2)}% to {m.p75.toFixed(2)}%
                          </td>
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
                      Adjacent Model-Year Premiums (92 Cohorts)
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Asking-price difference between year t and year t+1 within identical specs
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
                        const first = arr[0] as { dataIndex?: number };
                        const bin = typeof first?.dataIndex === "number" ? yearBins[first.dataIndex] : undefined;
                        if (!bin) return "";
                        return `Premium: <strong>${bin.start.toFixed(1)}% to ${bin.end.toFixed(1)}%</strong><br/>Cohorts: <strong>${bin.count}</strong>`;
                      },
                    },
                    grid: { left: 52, right: 24, top: 32, bottom: 48 },
                    xAxis: {
                      type: "value",
                      name: "Newer-Year Premium (%)",
                      nameLocation: "middle",
                      nameGap: 30,
                      min: yearBins.length ? Math.floor(yearBins[0].start / 5) * 5 : undefined,
                      max: yearBins.length ? Math.ceil(yearBins[yearBins.length - 1].end / 5) * 5 : undefined,
                    },
                    yAxis: { type: "value", name: "Cohorts" },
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
              </Card>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="p-5">
                <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                  6×6 Numeric Pearson Correlation Heatmap
                </h2>
                <EChart
                  height={320}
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
                <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                  Powertrain Efficiency &amp; Sample Support
                </h2>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F4F7FA] text-[11px] uppercase text-slate-500 dark:bg-[#0A1B2B]">
                      <tr>
                        <th className="px-3 py-2">Fuel Type</th>
                        <th className="px-3 py-2 text-right">Listings</th>
                        <th className="px-3 py-2 text-right">Median Price</th>
                        <th className="px-3 py-2 text-right">Median MPG</th>
                        <th className="px-3 py-2">Sample Support</th>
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
                              <Badge tone="amber">Sparse (n&lt;30)</Badge>
                            ) : (
                              <Badge tone="green">Supported</Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          <ExpandablePanel
            title="Statistical Methodology & Observational Limitations"
            summaryHint="Within-spec OLS specification & causation boundaries"
          >
            <p>
              Within-specification regression demeans <code>log(asking price)</code> and mileage inside identical{" "}
              <code>(model, year, fuelType, transmission, engineSize)</code> groups using cluster-robust standard errors
              (n = {fmtNum(w.n)} across {w.groups} groups, within R² = {w.within_r2.toFixed(3)}). Adjacent-year
              comparisons require exact specification and mileage band matches with ≥20 rows per cell.
            </p>
            <p className="mt-2">
              <strong>Causation limit:</strong> Trim level, vehicle condition, accident/service history, and transaction
              dates are absent from the source data; results represent cross-sectional pricing associations rather than
              causal wear-and-tear depreciation.
            </p>
          </ExpandablePanel>
        </div>
      )}
    </div>
  );
}
