"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Download, Plus, X } from "lucide-react";
import { api } from "@/lib/api";
import type { CompareResponse, MetadataResponse } from "@/lib/types";
import { fmtNum, modelToSlug } from "@/lib/format";
import { getProvenanceDisplayLabel, getVehicleMedia } from "@/lib/vehicleMedia";
import { useIntelligence } from "@/context/IntelligenceContext";
import { AnalyticalBrief, Badge, Card, NoticeBanner, SectionHeader } from "@/components/ui/Primitives";
import { EChart } from "@/components/charts/EChart";
import { Vehicle3DViewport } from "@/components/three/Vehicle3DViewport";

const PALETTE = ["#087E8B", "#3478AD", "#0B2135", "#D97706"];

export function CompareSection({ embedded = false }: { embedded?: boolean }) {
  const { compareModels, setCompareModels } = useIntelligence();
  const [meta, setMeta] = useState<MetadataResponse | null>(null);
  const [data, setData] = useState<CompareResponse | null>(null);
  const [active3dModel, setActive3dModel] = useState<string>(compareModels[0] ?? "Fiesta");
  const [error, setError] = useState<string | null>(null);
  const [addCandidate, setAddCandidate] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    api.metadata().then(setMeta).catch(() => { });
  }, []);

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (compareModels.length < 2) return;
      setError(null);
      try {
        const res = await api.compare(compareModels);
        if (active) {
          setData(res);
          if (!compareModels.includes(active3dModel)) {
            setActive3dModel(compareModels[0]);
          }
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Comparison failed.");
      }
    };
    run();
    return () => {
      active = false;
    };
  }, [compareModels, active3dModel]);

  const handleAdd = () => {
    if (!addCandidate || compareModels.includes(addCandidate) || compareModels.length >= 4) return;
    setCompareModels([...compareModels, addCandidate]);
    setAddCandidate("");
  };

  const handleRemove = (m: string) => {
    if (compareModels.length <= 2) return;
    setCompareModels(compareModels.filter((x) => x !== m));
  };

  const handleExportPdf = async () => {
    setExporting(true);
    setError(null);
    try {
      await api.exportPdf({ report_type: "vehicle_comparison", models: compareModels });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate comparison PDF report.");
    } finally {
      setExporting(false);
    }
  };

  const availableToAdd = useMemo(
    () => (meta?.filter_options.model ?? []).filter((m) => !compareModels.includes(m)),
    [meta, compareModels]
  );

  const active3dProfile = data?.profiles.find((p) => p.model === active3dModel) ?? data?.profiles[0];

  return (
    <div className="space-y-6">
      {!embedded ? (
      <SectionHeader
        eyebrow="Multi-Model Commercial Benchmarking"
        title="Vehicle Comparison Studio"
        description="Compare 2 to 4 Ford models side-by-side across pricing quartiles, model-year trajectories, fuel/transmission mix, mileage, MPG, and holdout prediction reliability."
        actions={
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exporting || !data}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066772] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? "Generating PDF..." : "Download Comparison PDF"}
          </button>
        }
      />
      ) : (<div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-[13.5px] text-slate-600 dark:text-slate-300">Compare 2 to 4 Ford models side-by-side across pricing quartiles, trajectories, powertrains, and model reliability.</p>
      <button
            type="button"
            onClick={handleExportPdf}
            disabled={exporting || !data}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066772] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? "Generating PDF..." : "Download Comparison PDF"}
          </button>
    </div>)}

      {/* Model Selector Bar */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Selected ({compareModels.length}/4):
            </span>
            {compareModels.map((m, idx) => (
              <span
                key={m}
                className="inline-flex items-center gap-2 rounded-lg border border-[#DBE3EC] bg-[#F4F7FA] px-3 py-1.5 text-xs font-semibold text-[#0B2135] dark:border-[#1E3A56] dark:bg-[#0B1D2E] dark:text-white"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
                />
                {m}
                {compareModels.length > 2 ? (
                  <button
                    type="button"
                    onClick={() => handleRemove(m)}
                    aria-label={`Remove ${m} from comparison`}
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </span>
            ))}
          </div>

          {compareModels.length < 4 ? (
            <div className="flex items-center gap-2">
              <select
                value={addCandidate}
                onChange={(e) => setAddCandidate(e.target.value)}
                aria-label="Select model to add to comparison"
                className="rounded-lg border border-[#DBE3EC] bg-white px-3 py-1.5 text-xs dark:border-[#1E3A56] dark:bg-[#0B1D2E] dark:text-white"
              >
                <option value="">Add vehicle model...</option>
                {availableToAdd.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAdd}
                disabled={!addCandidate}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0B2135] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 dark:bg-[#087E8B]"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </div>
          ) : null}
        </div>
      </Card>

      {error ? (
        <NoticeBanner tone="red" title="Comparison Error">
          {error}
        </NoticeBanner>
      ) : null}

      {data?.warnings?.length ? (
        <NoticeBanner tone="amber" title="Sample Coverage & Comparability Notice">
          <ul className="list-disc space-y-0.5 pl-4">
            {data.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </NoticeBanner>
      ) : null}

      {data ? (
        <>
          {/* Side-by-Side Vehicle Preview Cards + Interactive 3D Inspector */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {data.profiles.map((p, idx) => {
              const media = getVehicleMedia(p.model, p.asset?.preview_path);
              const prov = getProvenanceDisplayLabel(p.asset?.provenance_tier);
              return (
                <Card
                  key={p.model}
                  className={`overflow-hidden transition ${active3dModel === p.model ? "ring-2 ring-[#087E8B]" : ""
                    }`}
                >
                  <div className="relative h-32 bg-[#0B2135]">
                    {media.photoSrc ? (
                      <img
                        src={media.photoSrc}
                        alt={`Ford ${p.model} visual preview`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-slate-300">
                        Pending Verified Photo / 3D Asset
                      </div>
                    )}
                    <span
                      className="absolute left-2.5 top-2.5 h-2.5 w-2.5 rounded-full ring-2 ring-white"
                      style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
                    />
                    <span className="absolute bottom-1.5 right-2 rounded bg-[#061320]/80 px-1.5 py-0.5 text-[9px] font-medium text-slate-100 backdrop-blur-sm">
                      {prov.label}
                    </span>
                  </div>
                  <div className="p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/showroom/${modelToSlug(p.model)}`}
                        className="text-sm font-semibold text-[#0B2135] hover:text-[#087E8B] dark:text-white"
                      >
                        Ford {p.model}
                      </Link>
                      {p.small_sample ? (
                        <Badge tone="amber">
                          <AlertTriangle className="h-3 w-3" /> n&lt;30
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {fmtNum(p.listings)} listings · {p.year_min}–{p.year_max}
                    </p>
                    <button
                      type="button"
                      onClick={() => setActive3dModel(p.model)}
                      className="mt-2.5 w-full rounded-md border border-[#DBE3EC] py-1 text-[11px] font-medium text-[#0B2135] hover:border-[#087E8B] dark:border-[#1E3A56] dark:text-slate-200"
                    >
                      {active3dModel === p.model ? "Inspecting in 3D Below" : "Inspect in 3D Stage"}
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>

          {active3dProfile ? (
            <Vehicle3DViewport
              asset={active3dProfile.asset}
              modelName={active3dProfile.model}
              compact
              lazyEmbed
            />
          ) : null}

          {/* Side-by-Side Quantitative Matrix */}
          <Card className="overflow-hidden">
            <div className="border-b border-[#DBE3EC] px-4 py-3 dark:border-[#1E3A56]">
              <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                Side-by-Side Specification &amp; Pricing Matrix
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F7FA] text-[11px] uppercase text-slate-500 dark:bg-[#0A1B2B] dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">Metric</th>
                    {data.profiles.map((p) => (
                      <th key={p.model} className="px-4 py-2.5 text-right">
                        Ford {p.model}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E3A56]">
                  {[
                    { label: "Listing Count (Sample)", fn: (p: CompareResponse["profiles"][number]) => fmtNum(p.listings) },
                    { label: "Model-Year Range", fn: (p: CompareResponse["profiles"][number]) => `${p.year_min}–${p.year_max}` },
                    { label: "Median Asking Price", fn: (p: CompareResponse["profiles"][number]) => fmtNum(p.median_price) },
                    { label: "Mean Asking Price", fn: (p: CompareResponse["profiles"][number]) => fmtNum(p.mean_price, 2) },
                    { label: "Price IQR (Q1–Q3)", fn: (p: CompareResponse["profiles"][number]) => `${fmtNum(p.price_p25)}–${fmtNum(p.price_p75)}` },
                    { label: "Min – Max Price", fn: (p: CompareResponse["profiles"][number]) => `${fmtNum(p.min_price)}–${fmtNum(p.max_price)}` },
                    { label: "Median Mileage", fn: (p: CompareResponse["profiles"][number]) => fmtNum(p.median_mileage) },
                    { label: "Median Recorded MPG", fn: (p: CompareResponse["profiles"][number]) => p.median_mpg.toFixed(1) },
                    { label: "Median Recorded Tax", fn: (p: CompareResponse["profiles"][number]) => fmtNum(p.median_tax) },
                    {
                      label: "Holdout ML MAE (n)",
                      fn: (p: CompareResponse["profiles"][number]) =>
                        p.holdout_risk ? `${fmtNum(p.holdout_risk.mae, 2)} (n=${p.holdout_risk.n})` : "No holdout rows",
                    },
                  ].map((row) => (
                    <tr key={row.label}>
                      <td className="px-4 py-2.5 font-medium text-slate-600 dark:text-slate-300">
                        {row.label}
                      </td>
                      {data.profiles.map((p) => (
                        <td key={p.model} className="px-4 py-2.5 text-right font-semibold tabular-nums">
                          {row.fn(p)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Charts: Price Quartiles + Model-Year Curves */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                Asking-Price Distribution &amp; Quartile Comparison
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                IQR box summary showing median, Q1–Q3 box, and observed min–max whiskers
              </p>
              <EChart
                height={320}
                ariaLabel="Side-by-side price range box comparison"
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
                  grid: { left: 60, right: 20, top: 32, bottom: 42 },
                  xAxis: { type: "category", data: data.profiles.map((p) => p.model) },
                  yAxis: { type: "value", name: "Asking Price" },
                  series: [
                    {
                      name: "Price IQR",
                      type: "boxplot",
                      data: data.profiles.map((p, idx) => ({
                        value: [p.min_price, p.price_p25, p.median_price, p.price_p75, p.max_price],
                        itemStyle: {
                          color: `${PALETTE[idx % PALETTE.length]}33`,
                          borderColor: PALETTE[idx % PALETTE.length],
                          borderWidth: 2,
                        },
                      })),
                    },
                  ],
                }}
              />
            </Card>

            <Card className="p-5">
              <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                Cross-Sectional Model-Year Median Price Curves
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Overlapping historical model years across compared vehicles
              </p>
              <EChart
                height={320}
                ariaLabel="Model-year median price comparison lines"
                option={{
                  tooltip: { trigger: "axis" },
                  legend: { top: 0 },
                  xAxis: { type: "category", data: data.year_matrix.map((r) => String(r.year)) },
                  yAxis: { type: "value", name: "Median Price" },
                  series: data.profiles.map((p, idx) => ({
                    name: p.model,
                    type: "line",
                    connectNulls: false,
                    data: data.year_matrix.map((r) => r[p.model] ?? null),
                    itemStyle: { color: PALETTE[idx % PALETTE.length] },
                    lineStyle: { width: 2.5 },
                  })),
                }}
              />
            </Card>
          </div>

          {/* Powertrain Mix & Normalized Telemetry Comparison */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                Head-to-Head Difference Summary ({data.profiles[0]?.model} Baseline vs Peers)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Directional specification &amp; pricing gaps relative to {data.profiles[0]?.model} (unadjusted cross-sectional medians)
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {data.profiles.slice(1).map((peer, idx) => {
                  const base = data.profiles[0];
                  const pricePct = base.median_price ? ((peer.median_price / base.median_price - 1) * 100) : 0;
                  const mpgDelta = peer.median_mpg - base.median_mpg;
                  const mileageDelta = peer.median_mileage - base.median_mileage;
                  return (
                    <div
                      key={peer.model}
                      className="rounded-xl border border-[#DBE3EC] bg-[#F8FAFC] p-3.5 text-xs dark:border-[#1E3A56] dark:bg-[#0A1B2B]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#0B2135] dark:text-white">
                          {peer.model} vs {base.model}
                        </span>
                        <Badge tone={idx % 2 === 0 ? "teal" : "blue"}>
                          {pricePct >= 0 ? `+${pricePct.toFixed(1)}%` : `${pricePct.toFixed(1)}%`} Price
                        </Badge>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                        <div>
                          <span className="text-slate-400">Median MPG Gap:</span>{" "}
                          <strong className="tabular-nums">
                            {mpgDelta >= 0 ? `+${mpgDelta.toFixed(1)}` : mpgDelta.toFixed(1)}
                          </strong>
                        </div>
                        <div>
                          <span className="text-slate-400">Mileage Gap:</span>{" "}
                          <strong className="tabular-nums">
                            {mileageDelta >= 0 ? `+${fmtNum(mileageDelta)}` : fmtNum(mileageDelta)}
                          </strong>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card className="p-5">
              <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                Powertrain Fuel Mix Comparison (Share %)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Fuel-type composition explaining part of unadjusted price &amp; MPG differences
              </p>
              <EChart
                height={240}
                ariaLabel="Powertrain fuel share stacked bar comparison"
                option={{
                  tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
                  legend: { top: 0 },
                  grid: { left: 48, right: 16, top: 32, bottom: 26 },
                  xAxis: { type: "category", data: data.profiles.map((p) => p.model) },
                  yAxis: { type: "value", name: "%", max: 100 },
                  series: ["Petrol", "Diesel", "Hybrid", "Electric"].map((fuel, fi) => ({
                    name: fuel,
                    type: "bar",
                    stack: "fuel",
                    itemStyle: { color: PALETTE[fi % PALETTE.length] },
                    data: data.profiles.map((p) => {
                      const row = p.fuel_breakdown.find((f) => String(f.segment) === fuel);
                      return row ? Number(row.share_pct.toFixed(1)) : 0;
                    }),
                  })),
                }}
              />
            </Card>
          </div>
          <AnalyticalBrief
            question="How do the selected models diverge across asking-price spreads, year cohorts, fuel mix, and holdout ML reliability?"
            evidence={`Compares ${data.profiles.map((p) => `${p.model} (n=${fmtNum(p.listings)}, median ${fmtNum(p.median_price)})`).join(" vs ")} across overlapping cohorts.`}
            decision="Prevents skewed cross-model comparisons by aligning quantile distributions, fuel share differences, and model-year alignment."
            limitation="Unadjusted cross-sectional profiles reflect sample-size and model-year composition differences; trim/condition are unrecorded."
            nextAction="Drill into single-vehicle profiles or switch to Deal Analyzer to normalize by exact 6-feature cohort."
          />
        </>
      ) : null}
    </div>
  );
}
