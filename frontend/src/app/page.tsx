"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { preload } from "react-dom";
import {
  ArrowDown,
  ArrowRight,
  BarChart3,
  BookOpen,
  Box,
  Calculator,
  Car,
  Layers,
  PieChart,
  Play,
  Scale,
} from "lucide-react";
import { Card, ExpandablePanel, KpiCard } from "@/components/ui/Primitives";
import { EChart } from "@/components/charts/EChart";
import { AUTHOR_PROFILE } from "@/lib/authorProfile";
import { useIntelligence } from "@/context/IntelligenceContext";
import { api } from "@/lib/api";
import { fmtNum, fmtPct, modelToSlug } from "@/lib/format";
import { getVersionedGlbUrl } from "@/lib/vehicleAssetVersions";
import { getVehicleMedia } from "@/lib/vehicleMedia";
import type { EvidenceSummaryResponse, VehiclesCatalogResponse } from "@/lib/types";

const LazyShowroomHeroOpening = dynamic(
  () => import("@/components/three/ShowroomHeroOpening").then((m) => m.ShowroomHeroOpening),
  {
    ssr: false,
    loading: () => (
      <div className="relative h-[440px] w-full overflow-hidden rounded-2xl border border-[#1E3A56] bg-[#050B12] sm:h-[520px]">
        <img
          src="/assets/photos/ford-mustang.jpg"
          alt="Ford Mustang GT initializing 3D Atelier"
          className="h-full w-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#050B12] via-[#050B12]/40 to-transparent" />
        <div className="absolute bottom-6 left-6 text-xs font-semibold text-cyan-200">
          Preparing Live Ford Mustang 3D Atelier...
        </div>
      </div>
    ),
  }
);

const FEATURED_SHOWCASE = ["Fiesta", "Focus", "Puma", "Kuga", "Mustang", "Edge"];

const FALLBACK_TOP_MODELS = [
  { model: "Fiesta", listings: 6508, median_price: 9995 },
  { model: "Focus", listings: 4556, median_price: 12725 },
  { model: "Kuga", listings: 2208, median_price: 15972 },
  { model: "EcoSport", listings: 1143, median_price: 11495 },
  { model: "C-MAX", listings: 543, median_price: 9495 },
  { model: "Mondeo", listings: 526, median_price: 11000 },
];

export default function HomePage() {
  preload(getVersionedGlbUrl("ford-mustang"), { as: "fetch", crossOrigin: "anonymous" });

  const { selectedModel, setSelectedModel, lightweightMode, modeResolved, toggleLightweightMode } =
    useIntelligence();
  const [catalog, setCatalog] = useState<VehiclesCatalogResponse | null>(null);
  const [evidence, setEvidence] = useState<EvidenceSummaryResponse | null>(null);
  const [activeModel, setActiveModel] = useState<string>("Fiesta");

  useEffect(() => {
    let active = true;
    Promise.all([api.vehicles(), api.evidenceSummary()])
      .then(([cat, ev]) => {
        if (!active) return;
        setCatalog(cat);
        setEvidence(ev);
      })
      .catch(() => {
        // Static research benchmarks remain displayed during free-tier wake-up
      });
    return () => {
      active = false;
    };
  }, []);

  const showcaseMap = useMemo(() => {
    const map: Record<string, VehiclesCatalogResponse["vehicles"][number]> = {};
    for (const v of catalog?.vehicles ?? []) {
      map[v.model] = v;
    }
    return map;
  }, [catalog]);

  const topModelsChartData = useMemo(() => {
    if (catalog?.vehicles?.length) {
      return [...catalog.vehicles]
        .sort((a, b) => b.listings - a.listings)
        .slice(0, 6)
        .reverse();
    }
    return [...FALLBACK_TOP_MODELS].reverse();
  }, [catalog]);

  const spotVehicle = showcaseMap[activeModel] ?? showcaseMap["Fiesta"] ?? catalog?.vehicles?.[0] ?? null;
  const spotMedia = getVehicleMedia(spotVehicle?.model ?? activeModel, spotVehicle?.asset?.preview_path);

  const summary = evidence?.summary;
  const overall = summary?.overall;
  const bench = summary?.benchmark;
  const maeReductionPct =
    bench && bench.ml_all.mae > 0 ? ((1 - bench.ml_all.mae / 1351.2944341503523) * 100).toFixed(1) : "39.5";

  return (
    <div className="space-y-10 pb-8">
      {/* =====================================================================
          LEVEL 1 — IMPRESS: Memorable Automotive Identity & Cinematic Entry
          ===================================================================== */}
      <section aria-label="Cinematic Automotive Introduction" className="space-y-3">
        {lightweightMode || !modeResolved ? (
          <div className="relative h-[380px] w-full overflow-hidden rounded-2xl border border-[#DBE3EC] bg-[#050B12] shadow-sm sm:h-[460px] dark:border-[#1E3A56]">
            <img
              src="/assets/photos/ford-mustang.jpg"
              alt="Ford Mustang GT Fastback flagship showcase"
              className="h-full w-full object-cover opacity-85"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#050B12] via-[#050B12]/55 to-[#050B12]/30" />
            <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-4 p-6 text-white sm:p-8">
              <div className="max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#4DD4E2]">
                  Ford Intelligence · Digital Automotive Showcase
                </p>
                <h1 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
                  Used-Car Pricing Decisions Grounded in Evidence
                </h1>
                <p className="mt-2 text-sm text-slate-200">
                  Cinematic 3D vehicle inspection paired with 17,811 historical Ford pricing benchmarks.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={toggleLightweightMode}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#087E8B] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#066873]"
                >
                  <Play className="h-3.5 w-3.5" /> Play Cinematic 3D Intro
                </button>
                <a
                  href="#understand"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/20"
                >
                  Understand the Research <ArrowDown className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>
        ) : (
          <LazyShowroomHeroOpening activePortfolioModel={selectedModel} />
        )}
      </section>

      {/* =====================================================================
          LEVEL 2 — UNDERSTAND: Business Problem, Key Results & Clear Insights
          ===================================================================== */}
      <section id="understand" aria-label="Business Context and Key Findings" className="space-y-6">
        <div className="flex flex-col gap-4 border-b border-[#DBE3EC] pb-6 dark:border-[#1E3A56] lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-widest text-[#066873] dark:text-[#4DD4E2]">
              The Business Problem &amp; Solution
            </p>
            <h2 className="text-2xl font-bold tracking-tight text-[#0B2135] dark:text-white sm:text-3xl">
              Auditable Valuation Across 17,811 Historical Listings
            </h2>
            <p className="text-[15px] leading-relaxed text-slate-700 dark:text-slate-200">
              Pricers misquote used vehicles when rare configurations or unrecorded trim differences are judged against
              broad market averages. Ford Intelligence pairs specification-controlled regressions with a
              HistGradientBoosting model—and <strong>abstains cleanly</strong> whenever fewer than 30 exact peers exist.
            </p>
          </div>
          <div className="shrink-0 text-xs text-slate-600 dark:text-slate-300 lg:text-right">
            <p className="font-semibold text-[#0B2135] dark:text-white">
              {AUTHOR_PROFILE.fullName} · {AUTHOR_PROFILE.roleShort}
            </p>
            <p>Dataset: Aditya Desai &ldquo;100,000 UK Used Car Data set&rdquo; (Kaggle)</p>
          </div>
        </div>

        {/* 4 Core KPI Indicators */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Analyzed Listings"
            value={overall ? fmtNum(overall.clean) : "17,811"}
            subvalue="23 Ford models · 1996–2020 model years"
            tone="blue"
          />
          <KpiCard
            label="Holdout Model Fit (R²)"
            value="0.9430"
            subvalue="Out-of-sample HistGradientBoosting (n = 3,563)"
            tone="green"
          />
          <KpiCard
            label="Error Reduction vs Linear"
            value={`${maeReductionPct}%`}
            subvalue={`Holdout MAE ${bench ? bench.ml_all.mae.toFixed(2) : "817.82"} vs 1,351.29`}
            tone="teal"
          />
          <KpiCard
            label="Strict Peer Coverage"
            value={bench ? fmtPct(bench.coverage * 100, 2) : "58.32%"}
            subvalue="Enforces min. 30 exact comparables before quoting"
            tone="teal"
          />
        </div>

        {/* Meaningful Visualization + Featured Vehicle Spotlight */}
        <div className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
          <Card className="flex flex-col justify-between p-5 lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[#0B2135] dark:text-white">
                    Where Volume &amp; Pricing Leverage Concentrate
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    Top 6 Ford models by sample volume (synthetic explorer mirror of 23-model UK distribution)
                  </p>
                </div>
                <Link
                  href="/findings"
                  className="text-xs font-semibold text-[#066873] hover:underline dark:text-[#4DD4E2]"
                >
                  All 10 findings &rarr;
                </Link>
              </div>

              <EChart
                height={220}
                ariaLabel="Top 6 Ford models listing volume comparison"
                option={{
                  tooltip: { trigger: "axis" },
                  grid: { left: 78, right: 36, top: 12, bottom: 24 },
                  xAxis: { type: "value" },
                  yAxis: {
                    type: "category",
                    data: topModelsChartData.map((d) => d.model),
                  },
                  series: [
                    {
                      name: "Listings",
                      type: "bar",
                      barWidth: 16,
                      data: topModelsChartData.map((d) => d.listings),
                      itemStyle: { color: "#087E8B", borderRadius: [0, 4, 4, 0] },
                    },
                  ],
                }}
              />
            </div>

            <div className="mt-3 grid gap-3 border-t border-[#DBE3EC] pt-3.5 text-xs dark:border-[#1E3A56] sm:grid-cols-3">
              <div>
                <p className="font-bold text-[#0B2135] dark:text-white">74.5% Top-3 Concentration</p>
                <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                  Fiesta, Focus, and Kuga provide dense comps; tail models abstain safely.
                </p>
              </div>
              <div>
                <p className="font-bold text-[#0B2135] dark:text-white">-5.46% per +10k Miles</p>
                <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                  Controlled within-spec mileage slope (descriptive association, not causal).
                </p>
              </div>
              <div>
                <p className="font-bold text-[#0B2135] dark:text-white">+10.04% Model-Year Step</p>
                <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                  Median asking gap across 92 exact-spec adjacent-year cohorts.
                </p>
              </div>
            </div>
          </Card>

          {/* Featured Vehicle Spotlight (Bridging Automotive Craft -> Analytics) */}
          <Card className="flex flex-col overflow-hidden p-0 lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DBE3EC] bg-[#F8FAFC] px-4 py-2.5 dark:border-[#1E3A56] dark:bg-[#0A1B2B]">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Inspect a Vehicle Lineup
              </span>
              <div className="flex flex-wrap gap-1">
                {FEATURED_SHOWCASE.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setActiveModel(m);
                      setSelectedModel(m);
                    }}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                      (spotVehicle?.model ?? activeModel) === m
                        ? "bg-[#087E8B] text-white"
                        : "bg-white text-slate-600 hover:bg-slate-100 dark:bg-[#0F2337] dark:text-slate-300"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative h-56 w-full flex-1 overflow-hidden bg-slate-900">
              {spotMedia.photoSrc ? (
                <img
                  src={spotMedia.photoSrc}
                  alt={`Ford ${spotVehicle?.model ?? activeModel} showcase`}
                  className="h-full w-full object-cover"
                />
              ) : null}
              <div className="absolute inset-0 bg-gradient-to-t from-[#061320]/95 via-[#061320]/45 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-3 p-4 text-white">
                <div>
                  <p className="text-[11px] font-semibold text-[#5EEAD4]">
                    {spotVehicle ? `${fmtNum(spotVehicle.listings)} listings · ${spotVehicle.year_min}–${spotVehicle.year_max}` : "Historical Benchmark Segment"}
                  </p>
                  <h3 className="text-xl font-bold">Ford {spotVehicle?.model ?? activeModel}</h3>
                  <p className="mt-0.5 text-xs text-slate-200">
                    Median Asking:{" "}
                    <strong className="tabular-nums text-white">
                      {spotVehicle ? fmtNum(spotVehicle.median_price) : "—"}
                    </strong>{" "}
                    · IQR{" "}
                    <span className="tabular-nums">
                      {spotVehicle ? `${fmtNum(spotVehicle.price_p25)}–${fmtNum(spotVehicle.price_p75)}` : "—"}
                    </span>
                  </p>
                </div>
                <div className="flex gap-2">
                  <Link
                    href={`/showroom/${modelToSlug(spotVehicle?.model ?? activeModel)}`}
                    onClick={() => setSelectedModel(spotVehicle?.model ?? activeModel)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/25"
                  >
                    3D Profile <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    href={`/deal-analyzer?model=${encodeURIComponent(spotVehicle?.model ?? activeModel)}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#087E8B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066873]"
                  >
                    Audit Deal
                  </Link>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-2 text-[11px] text-slate-500 dark:bg-[#0F2337] dark:text-slate-400">
              <span>Photo: {spotMedia.attribution ?? "Editorial"}</span>
              <Link href="/showroom" className="font-semibold text-[#087E8B] hover:underline">
                All 23 dataset models &rarr;
              </Link>
            </div>
          </Card>
        </div>

        <ExpandablePanel
          title="Methodology & Data Separation Boundaries"
          summaryHint="Original research vs synthetic cloud explorer vs ML estimates"
        >
          Historical KPIs (17,811 clean rows, 0.9430 Holdout R²) come from the frozen local research snapshot.
          Interactive market tables and holdout triage queues in this public showcase use synthetic demonstration
          profiles sampled from aggregate distributions, while live calculators query the trained HistGradientBoosting
          model. Dataset entries reflect asking prices (no realized sale outcomes, trim grades, or VINs).
        </ExpandablePanel>
      </section>

      {/* =====================================================================
          LEVEL 3 — EXPLORE: Guided Audience Pathways Across Original Modules
          ===================================================================== */}
      <section id="explore" aria-label="Guided Exploration Pathways" className="space-y-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#066873] dark:text-[#4DD4E2]">
            Explore at Your Depth
          </p>
          <h2 className="mt-1 text-xl font-bold text-[#0B2135] dark:text-white">
            Choose a Workspace by Goal
          </h2>
        </div>

        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="flex flex-col justify-between p-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#066873] dark:text-[#4DD4E2]">
                For Business &amp; Pricing Teams
              </p>
              <h3 className="mt-1.5 text-base font-bold text-[#0B2135] dark:text-white">
                Price a Vehicle or Screen a Fleet
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                Compute ML asking estimates, test asking prices against 6-feature peer comparables, inspect mileage
                sensitivity, or upload a fleet CSV.
              </p>
            </div>
            <div className="mt-5 space-y-2 border-t border-[#DBE3EC] pt-3.5 dark:border-[#1E3A56]">
              <Link
                href="/estimator"
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#087E8B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066873]"
              >
                <Calculator className="h-3.5 w-3.5" /> Open Price Estimator
              </Link>
              <div className="flex flex-wrap justify-between gap-2 text-xs font-semibold text-[#066873] dark:text-[#4DD4E2]">
                <Link href="/deal-analyzer" className="inline-flex items-center gap-1 hover:underline">
                  <Scale className="h-3.5 w-3.5" /> Deal Analyzer
                </Link>
                <Link href="/fleet" className="hover:underline">
                  Fleet Batch Studio &rarr;
                </Link>
              </div>
            </div>
          </Card>

          <Card className="flex flex-col justify-between p-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#255C8A] dark:text-[#60A5FA]">
                For Recruiters &amp; Stakeholders
              </p>
              <h3 className="mt-1.5 text-base font-bold text-[#0B2135] dark:text-white">
                Market Dynamics &amp; Interactive Power BI
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                Cross-filter pricing segments, explore the 10-page native Power BI report, or review the 10 audited
                executive findings with PDF exports.
              </p>
            </div>
            <div className="mt-5 space-y-2 border-t border-[#DBE3EC] pt-3.5 dark:border-[#1E3A56]">
              <Link
                href="/bi-reports"
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B2135] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#132D46] dark:bg-[#3478AD]"
              >
                <PieChart className="h-3.5 w-3.5" /> Open Power BI Live Report
              </Link>
              <div className="flex flex-wrap justify-between gap-2 text-xs font-semibold text-[#255C8A] dark:text-[#60A5FA]">
                <Link href="/market" className="inline-flex items-center gap-1 hover:underline">
                  <BarChart3 className="h-3.5 w-3.5" /> Market Terminal
                </Link>
                <Link href="/findings" className="inline-flex items-center gap-1 hover:underline">
                  <BookOpen className="h-3.5 w-3.5" /> 10 Findings
                </Link>
              </div>
            </div>
          </Card>

          <Card className="flex flex-col justify-between p-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                For Data Scientists &amp; Interviewers
              </p>
              <h3 className="mt-1.5 text-base font-bold text-[#0B2135] dark:text-white">
                ML Validation, Econometrics &amp; 3D Studio
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                Audit 4-pipeline CV/holdout metrics and residual segments, fixed-effects regressions, governance
                provenance, or the 23-model WebGL showcase.
              </p>
            </div>
            <div className="mt-5 space-y-2 border-t border-[#DBE3EC] pt-3.5 dark:border-[#1E3A56]">
              <Link
                href="/lab"
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#DBE3EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B2135] hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#132D46] dark:text-white"
              >
                <Layers className="h-3.5 w-3.5 text-[#087E8B]" /> Open Model Risk Lab
              </Link>
              <div className="flex flex-wrap justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Link href="/statistics" className="hover:underline">
                  Econometrics
                </Link>
                <Link href="/showroom" className="inline-flex items-center gap-1 hover:underline">
                  <Car className="h-3.5 w-3.5" /> 3D Catalog
                </Link>
                <Link href="/governance" className="inline-flex items-center gap-1 hover:underline">
                  <Box className="h-3.5 w-3.5" /> Governance
                </Link>
              </div>
            </div>
          </Card>
        </div>
      </section>
    </div>
  );
}
