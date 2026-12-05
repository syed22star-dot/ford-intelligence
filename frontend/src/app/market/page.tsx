"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, FileText, Filter, RotateCcw, X } from "lucide-react";
import { api } from "@/lib/api";
import { EMPTY_FILTERS, type AnalyticsResponse, type DeepAnalyticsResponse, type Filters, type ListingRow, type MetadataResponse } from "@/lib/types";
import { fmtNum, fmtPct } from "@/lib/format";
import { useIntelligence } from "@/context/IntelligenceContext";
import { Badge, Card, KpiCard, NoticeBanner, SectionHeader } from "@/components/ui/Primitives";
import { MarketResearchTabs } from "@/components/market/MarketResearchTabs";

export default function MarketIntelligencePage() {
  const { filters, setFilters, resetFilters, activeFilterCount } = useIntelligence();
  const [meta, setMeta] = useState<MetadataResponse | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [deep, setDeep] = useState<DeepAnalyticsResponse | null>(null);
  const [listings, setListings] = useState<{ total: number; rows: ListingRow[] }>({ total: 0, rows: [] });

  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState<"price" | "year" | "mileage" | "model" | "listing_id">("price");
  const [descending, setDescending] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    api.metadata().then(setMeta).catch(() => {});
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

  // Debounced filter refresh (250ms) and page reset when filters change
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

  const s = analytics?.summary;
  const isFiltered = activeFilterCount > 0;
  const totalPages = Math.max(1, Math.ceil(listings.total / 20));

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Executive Market Intelligence · Source: Kaggle '100,000 UK Used Car Data set' (Aditya Desai)"
        title="Portfolio Segmentation & Interactive Market Command Center"
        description="Filter the synthetic demonstration catalog (1,800 generated profiles sampled from permitted segment distributions derived from Aditya Desai's '100,000 UK Used Car Data set' on Kaggle; NOT original scraped rows) across 23 models, years, fuels, transmissions, engines, prices, and mileage. Verified historical findings (17,811 rows) remain separate in Findings and Lab."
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

      {/* Sticky Global Filter Panel */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-[#087E8B]" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#0B2135] dark:text-white">
              Global Market Filters
            </h2>
            <Badge tone={isFiltered ? "teal" : "neutral"}>
              {isFiltered ? `${activeFilterCount} filter group(s) active` : `Demo Snapshot (${fmtNum(listings.total)} rows)`}
            </Badge>
          </div>
          <button
            type="button"
            onClick={() => {
              setPage(1);
              resetFilters();
            }}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset All Filters
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-4">
          {/* Model multi-select */}
          <div>
            <label className="text-[11px] font-medium text-slate-500">Add / Toggle Model</label>
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) toggleMulti("models", e.target.value);
              }}
              aria-label="Select model filter"
              className="mt-1 w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 text-xs dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
            >
              <option value="">All 23 models (click to toggle)...</option>
              {meta?.filter_options.model.map((m) => (
                <option key={m} value={m}>
                  {filters.models.includes(m) ? `✓ ${m}` : m}
                </option>
              ))}
            </select>
          </div>

          {/* Fuel multi-toggle */}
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

          {/* Transmission multi-toggle */}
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

          {/* Engine Size selector */}
          <div>
            <label className="text-[11px] font-medium text-slate-500">Engine Size (Litres)</label>
            <select
              value=""
              onChange={(e) => {
                if (e.target.value !== "") toggleMulti("engine_sizes", Number(e.target.value));
              }}
              aria-label="Select engine size filter"
              className="mt-1 w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 text-xs dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
            >
              <option value="">All engine sizes...</option>
              {meta?.filter_options.engineSize.map((eng) => (
                <option key={eng} value={eng}>
                  {filters.engine_sizes.includes(eng) ? `✓ ${eng.toFixed(1)}L` : `${eng.toFixed(1)}L`}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Numeric Bounds */}
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Model Year (1996–2020)", minKey: "year_min" as const, maxKey: "year_max" as const, step: 1 },
            { label: "Asking Price Range", minKey: "price_min" as const, maxKey: "price_max" as const, step: 500 },
            { label: "Mileage Range", minKey: "mileage_min" as const, maxKey: "mileage_max" as const, step: 2500 },
            { label: "Recorded MPG Range", minKey: "mpg_min" as const, maxKey: "mpg_max" as const, step: 5 },
          ].map((b) => (
            <div key={b.label} className="rounded-lg border border-slate-100 bg-[#F4F7FA] p-2.5 dark:border-[#1E3A56] dark:bg-[#0A1B2B]">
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

        {/* Active Filter Chips */}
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
        <NoticeBanner tone="red" title="Analytics Query Error" onRetry={() => fetchMarket(filters, page, sortBy, descending)}>
          {error}
        </NoticeBanner>
      ) : null}

      {/* Exact KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Filtered Listings"
          value={s ? fmtNum(s.listings) : "—"}
          subvalue={s ? `${fmtPct(s.share_of_dataset_pct, 2)} of synthetic demo set · ${s.models} model(s)` : "Loading..."}
          tone="teal"
        />
        <KpiCard
          label="Median Asking Price"
          value={s ? fmtNum(s.median_price) : "—"}
          subvalue={s && s.mean_price !== null ? `Mean ${fmtNum(s.mean_price, 2)} · Q1 ${fmtNum(s.price_p25)} / Q3 ${fmtNum(s.price_p75)}` : "No matching rows"}
          tone="blue"
        />
        <KpiCard
          label="Asking Price Min – Max"
          value={s && s.min_price !== null ? `${fmtNum(s.min_price)} – ${fmtNum(s.max_price)}` : "Unavailable"}
          subvalue="Historical listing range (dataset units)"
        />
        <KpiCard
          label="Median Mileage & MPG"
          value={s && s.median_mileage !== null ? `${fmtNum(s.median_mileage)} | ${s.median_mpg?.toFixed(1) ?? "—"} MPG` : "Unavailable"}
          subvalue={loading ? "Updating..." : "Filter-responsive snapshot medians"}
        />
      </div>

      {s && s.listings === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-base font-semibold text-[#0B2135] dark:text-white">
            0 listings match the active filters
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Summary medians and quartiles are shown as Unavailable rather than fabricated values.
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
        />
      ) : null}
    </div>
  );
}
