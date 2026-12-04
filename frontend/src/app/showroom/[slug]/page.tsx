"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Calculator, GitCompare, Scale } from "lucide-react";
import { api } from "@/lib/api";
import { EMPTY_FILTERS, type ListingRow, type VehicleProfileResponse } from "@/lib/types";
import { fmtNum, fmtPct, slugToModelName } from "@/lib/format";
import { useIntelligence } from "@/context/IntelligenceContext";
import { AnalyticalBrief, Badge, Card, KpiCard, NoticeBanner, SectionHeader } from "@/components/ui/Primitives";
import { EChart } from "@/components/charts/EChart";

const LazyVehicle3DViewport = dynamic(
  () => import("@/components/three/Vehicle3DViewport").then((m) => m.Vehicle3DViewport),
  {
    ssr: false,
    loading: () => <Card className="h-[380px] animate-pulse bg-[#07111D] sm:h-[440px]" />,
  }
);

export default function VehicleDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = Array.isArray(params?.slug) ? params.slug[0] : params?.slug ?? "fiesta";
  const { setSelectedModel, toggleCompareModel, compareModels, setFilters, resetFilters } =
    useIntelligence();

  const [profile, setProfile] = useState<VehicleProfileResponse | null>(null);
  const [sampleListings, setSampleListings] = useState<ListingRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setError(null);
      try {
        const meta = await api.metadata();
        const canonical = slugToModelName(decodeURIComponent(slug), meta.filter_options.model);
        if (!canonical) {
          throw new Error(`Vehicle '${slug}' was not found in the 23-model Ford registry.`);
        }
        setSelectedModel(canonical);
        const [res, listRes] = await Promise.all([
          api.vehicleProfile(canonical),
          api.listings({
            filters: { ...EMPTY_FILTERS, models: [canonical] },
            page: 1,
            page_size: 8,
            sort_by: "price",
            descending: true,
          }),
        ]);
        if (active) {
          setProfile(res);
          setSampleListings(listRes.rows);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Failed to load vehicle profile.");
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [slug, setSelectedModel]);

  if (error) {
    return (
      <div className="space-y-4">
        <Link href="/showroom" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#087E8B] hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to 3D Showroom
        </Link>
        <NoticeBanner tone="red" title="Vehicle profile unavailable">
          {error}
        </NoticeBanner>
      </div>
    );
  }

  if (!profile) {
    return <Card className="h-96 animate-pulse p-6" />;
  }

  const s = profile.summary;
  const inCompare = compareModels.includes(profile.model);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/showroom"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087E8B] hover:underline dark:text-[#22B8C9]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to 23-Model Showroom
        </Link>
        <Badge tone={s.small_sample ? "amber" : "teal"}>
          {s.small_sample ? `Small Sample (n=${s.listings} < 30)` : `${fmtNum(s.listings)} Historical Listings`}
        </Badge>
      </div>

      <SectionHeader
        eyebrow={`Vehicle Intelligence Workspace · Years ${s.year_min}–${s.year_max}`}
        title={`Ford ${profile.model}`}
        description={`Represents ${fmtPct(s.share_of_dataset_pct, 2)} of the 17,811 cleaned historical records (Kaggle "100,000 UK Used Car Data set", Aditya Desai; synthetic demo rows in public cloud). Explore the optional 3D model, price quartiles, model-year cross-section, powertrain breakdown, and holdout error risk.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/showroom/experience?model=${encodeURIComponent(profile.model)}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2135] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#133252]"
            >
              Launch Immersive Stage
            </Link>
            <Link
              href={`/estimator?model=${encodeURIComponent(profile.model)}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066772]"
            >
              <Calculator className="h-3.5 w-3.5" /> Estimate Price
            </Link>
            <button
              type="button"
              onClick={() => toggleCompareModel(profile.model)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B2135] hover:border-[#087E8B] dark:border-[#1E3A56] dark:bg-[#0D2236] dark:text-white"
            >
              <GitCompare className="h-3.5 w-3.5 text-[#3478AD]" />
              {inCompare ? "Added to Comparison" : "Add to Comparison"}
            </button>
            <Link
              href={`/deal-analyzer?model=${encodeURIComponent(profile.model)}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B2135] hover:border-[#087E8B] dark:border-[#1E3A56] dark:bg-[#0D2236] dark:text-white"
            >
              <Scale className="h-3.5 w-3.5 text-[#087E8B]" /> Review Deals
            </Link>
            <Link
              href="/market"
              onClick={() => {
                resetFilters();
                setFilters((prev) => ({ ...prev, models: [profile.model] }));
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B2135] hover:border-[#087E8B] dark:border-[#1E3A56] dark:bg-[#0D2236] dark:text-white"
            >
              Filter in Market Center
            </Link>
          </div>
        }
      />

      {profile.warnings.length > 0 ? (
        <NoticeBanner tone="amber" title="Segment Governance & Sample Warnings">
          <ul className="list-disc space-y-0.5 pl-4">
            {profile.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </NoticeBanner>
      ) : null}

      {/* 3D Viewport + Core Analytical KPIs */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <LazyVehicle3DViewport asset={profile.asset} modelName={profile.model} />
        </div>

        <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:col-span-5 lg:content-start">
          <KpiCard
            label="Median Asking Price"
            value={fmtNum(s.median_price)}
            subvalue={`Mean ${fmtNum(s.mean_price, 2)} · Range ${fmtNum(s.min_price)}–${fmtNum(s.max_price)}`}
            tone="teal"
          />
          <KpiCard
            label="Interquartile Range (Q1–Q3)"
            value={`${fmtNum(s.price_p25)} – ${fmtNum(s.price_p75)}`}
            subvalue="Middle 50% historical asking-price spread"
          />
          <KpiCard
            label="Median Mileage"
            value={fmtNum(s.median_mileage)}
            subvalue="Recorded distance units (unverified)"
          />
          <KpiCard
            label="Median Recorded MPG"
            value={s.median_mpg !== null ? s.median_mpg.toFixed(1) : "Unavailable"}
            subvalue={`Median recorded tax: ${fmtNum(s.median_tax)}`}
          />
          {profile.holdout_risk ? (
            <Card className="p-4 sm:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Holdout Model Risk Profile (n={profile.holdout_risk.n})
                </p>
                <Badge tone={profile.holdout_risk.low_sample ? "amber" : "green"}>
                  {profile.holdout_risk.low_sample ? "Low Test Support" : "Well Supported"}
                </Badge>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="text-slate-400">Holdout MAE</span>
                  <p className="font-semibold tabular-nums">{fmtNum(profile.holdout_risk.mae, 2)}</p>
                </div>
                <div>
                  <span className="text-slate-400">Rel. MAE / Median</span>
                  <p className="font-semibold tabular-nums">
                    {(profile.holdout_risk.mae_relative_to_median * 100).toFixed(1)}%
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Strict Bench Coverage</span>
                  <p className="font-semibold tabular-nums">
                    {(profile.holdout_risk.benchmark_coverage * 100).toFixed(1)}%
                  </p>
                </div>
              </div>
            </Card>
          ) : null}

          {profile.typical_spec && profile.inline_ml_estimate ? (
            <Card className="border-[#087E8B]/30 bg-[#F8FBFC] p-4 sm:col-span-2 dark:border-[#087E8B]/40 dark:bg-[#0A1B2B]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#087E8B] dark:text-[#22B8C9]">
                  Inline Typical Spec Intelligence ({profile.typical_spec.year} {profile.typical_spec.engineSize.toFixed(1)}L{" "}
                  {profile.typical_spec.fuelType} {profile.typical_spec.transmission})
                </p>
                {profile.inline_benchmark ? (
                  <Badge tone={profile.inline_benchmark.eligible ? "teal" : "amber"}>
                    {profile.inline_benchmark.eligible
                      ? `Strict Cohort n=${profile.inline_benchmark.comparable_count}`
                      : `Sparse Cohort (n=${profile.inline_benchmark.comparable_count})`}
                  </Badge>
                ) : null}
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="text-slate-400">ML Estimate</span>
                  <p className="font-semibold tabular-nums text-[#0B2135] dark:text-white">
                    {fmtNum(profile.inline_ml_estimate.predicted_price, 2)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">OOF Band</span>
                  <p className="font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                    {fmtNum(profile.inline_ml_estimate.heuristic_band.lower, 0)}–
                    {fmtNum(profile.inline_ml_estimate.heuristic_band.upper, 0)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Strict Cohort Med</span>
                  <p className="font-semibold tabular-nums text-[#087E8B] dark:text-[#22B8C9]">
                    {profile.inline_benchmark?.benchmark_median
                      ? fmtNum(profile.inline_benchmark.benchmark_median)
                      : "Abstained"}
                  </p>
                </div>
              </div>
            </Card>
          ) : null}
        </div>
      </div>

      {/* Charts: Price Histogram & Model-Year Trajectory */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
            Asking-Price Distribution ({profile.model})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Count of historical listings across fixed asking-price bands
          </p>
          <EChart
            height={280}
            ariaLabel={`Asking-price distribution histogram for Ford ${profile.model}`}
            option={{
              tooltip: { trigger: "axis" },
              xAxis: { type: "category", data: profile.price_histogram.map((b) => b.band) },
              yAxis: { type: "value", name: "Listings" },
              series: [
                {
                  type: "bar",
                  data: profile.price_histogram.map((b) => b.count),
                  itemStyle: { color: "#087E8B", borderRadius: [4, 4, 0, 0] },
                },
              ],
            }}
          />
        </Card>

        <Card className="p-5">
          <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
            Cross-Sectional Median Price by Model Year
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Model year is not sale date; cross-sectional cohorts with Q1–Q3 spread
          </p>
          <EChart
            height={280}
            ariaLabel={`Cross-sectional median asking price by model year for Ford ${profile.model}`}
            option={{
              tooltip: { trigger: "axis" },
              legend: { top: 0, textStyle: { fontSize: 11 } },
              xAxis: { type: "category", data: profile.by_year.map((y) => String(y.segment)) },
              yAxis: { type: "value", name: "Asking Price" },
              series: [
                {
                  name: "Median Price",
                  type: "line",
                  smooth: false,
                  data: profile.by_year.map((y) => y.median_price),
                  itemStyle: { color: "#087E8B" },
                  lineStyle: { width: 2.5 },
                },
                {
                  name: "Q3 (75th pct)",
                  type: "line",
                  lineStyle: { type: "dashed", width: 1.5 },
                  itemStyle: { color: "#3478AD" },
                  data: profile.by_year.map((y) => y.price_p75),
                },
                {
                  name: "Q1 (25th pct)",
                  type: "line",
                  lineStyle: { type: "dashed", width: 1.5 },
                  itemStyle: { color: "#94A3B8" },
                  data: profile.by_year.map((y) => y.price_p25),
                },
              ],
            }}
          />
        </Card>
      </div>

      {/* Breakdown Tables: Fuel, Transmission, Engine Size, Mileage Band */}
      <div className="grid gap-6 lg:grid-cols-2">
        {[
          { title: "Fuel Composition", rows: profile.by_fuel, keyLabel: "Fuel Type" },
          { title: "Transmission Composition", rows: profile.by_transmission, keyLabel: "Transmission" },
          { title: "Engine Size Distribution", rows: profile.by_engine_size, keyLabel: "Engine Size" },
          { title: "Mileage Band Profile", rows: profile.by_mileage_band, keyLabel: "Mileage Band" },
        ].map((section) => (
          <Card key={section.title} className="overflow-hidden">
            <div className="border-b border-[#DBE3EC] px-4 py-3 dark:border-[#1E3A56]">
              <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">{section.title}</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F7FA] text-[11px] uppercase text-slate-500 dark:bg-[#0A1B2B] dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2">{section.keyLabel}</th>
                    <th className="px-4 py-2 text-right">Listings</th>
                    <th className="px-4 py-2 text-right">Share</th>
                    <th className="px-4 py-2 text-right">Median Price</th>
                    <th className="px-4 py-2 text-right">Q1–Q3</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E3A56]">
                  {section.rows.map((r) => (
                    <tr key={String(r.segment)}>
                      <td className="px-4 py-2 font-medium">
                        {String(r.segment)}{" "}
                        {r.small_sample ? <Badge tone="amber">n&lt;30</Badge> : null}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">{fmtNum(r.listings)}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{r.share_pct.toFixed(1)}%</td>
                      <td className="px-4 py-2 text-right font-semibold tabular-nums text-[#087E8B] dark:text-[#22B8C9]">
                        {fmtNum(r.median_price)}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-slate-500">
                        {fmtNum(r.price_p25)}–{fmtNum(r.price_p75)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ))}
      </div>

      {/* Comparable Historical Listings Sample */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DBE3EC] px-4 py-3 dark:border-[#1E3A56]">
          <div>
            <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
              Representative Historical Listings ({profile.model} — Top Asking Price Sample)
            </h2>
            <p className="text-[11px] text-slate-500">
              Individual cleaned records grounding this model profile; click Review Deals for exact 6-feature cohort screening.
            </p>
          </div>
          <Link
            href={`/deal-analyzer?model=${encodeURIComponent(profile.model)}`}
            className="text-xs font-semibold text-[#087E8B] hover:underline dark:text-[#22B8C9]"
          >
            Open Deal Analyzer →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FA] text-[11px] uppercase text-slate-500 dark:bg-[#0A1B2B] dark:text-slate-400">
              <tr>
                <th className="px-4 py-2">ID</th>
                <th className="px-4 py-2">Year</th>
                <th className="px-4 py-2 text-right">Asking Price</th>
                <th className="px-4 py-2 text-right">Mileage</th>
                <th className="px-4 py-2">Transmission</th>
                <th className="px-4 py-2">Fuel</th>
                <th className="px-4 py-2 text-right">Engine</th>
                <th className="px-4 py-2 text-right">MPG</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1E3A56]">
              {sampleListings.map((row) => (
                <tr key={row.listing_id}>
                  <td className="px-4 py-2 font-mono text-[11px] text-slate-500">#{row.listing_id}</td>
                  <td className="px-4 py-2 tabular-nums">{row.year}</td>
                  <td className="px-4 py-2 text-right font-semibold tabular-nums text-[#0B2135] dark:text-white">
                    {fmtNum(row.price)}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">{fmtNum(row.mileage)}</td>
                  <td className="px-4 py-2">{row.transmission}</td>
                  <td className="px-4 py-2">{row.fuelType}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{row.engineSize.toFixed(1)}L</td>
                  <td className="px-4 py-2 text-right tabular-nums">{row.mpg.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="p-4 pt-0">
          <AnalyticalBrief
            question={`What asking-price distribution and typical specification benchmark define Ford ${profile.model}?`}
            evidence={`Observed median ${fmtNum(s.median_price)} (IQR ${fmtNum(s.price_p25)}–${fmtNum(s.price_p75)}) across ${fmtNum(s.listings)} cleaned listings (${s.year_min}–${s.year_max}).`}
            decision="Establishes specification baseline before single-vehicle ML estimation or comparable-cohort deal appraisal."
            limitation="Listings omit physical condition, trim level, service history, and transaction sale prices; model years span cross-sectional cohorts."
            nextAction={`Open Price Estimator or Deal Analyzer pre-filtered to Ford ${profile.model} to stress-test exact target specs.`}
          />
        </div>
      </Card>
    </div>
  );
}
