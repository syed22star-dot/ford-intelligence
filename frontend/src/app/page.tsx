"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Box,
  Calculator,
  Car,
  CheckCircle2,
  FileSpreadsheet,
  PieChart,
  Scale,
  ShieldCheck,
} from "lucide-react";
import { AnalyticalBrief, Badge, Card, KpiCard, NoticeBanner } from "@/components/ui/Primitives";
import { FordBrandEmblem } from "@/components/ui/FordBrandEmblem";
import { AnalystInsightsCard } from "@/components/layout/AnalystInsightsCard";
import { AUTHOR_PROFILE } from "@/lib/authorProfile";
import { useIntelligence } from "@/context/IntelligenceContext";
import { api } from "@/lib/api";
import { fmtNum, fmtPct, modelToSlug } from "@/lib/format";
import { getVehicleMedia } from "@/lib/vehicleMedia";
import type { EvidenceSummaryResponse, VehiclesCatalogResponse } from "@/lib/types";

const LazyShowroomHeroOpening = dynamic(
  () => import("@/components/three/ShowroomHeroOpening").then((m) => m.ShowroomHeroOpening),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[440px] w-full items-center justify-center rounded-2xl border border-[#1E3A56] bg-[#07111D] text-xs font-semibold text-cyan-200 sm:h-[520px]">
        Loading interactive 3D showroom engine...
      </div>
    ),
  }
);

const FEATURED_SHOWCASE = ["Fiesta", "Focus", "Puma", "Kuga", "Mustang", "Edge"];

export default function HomePage() {
  const { selectedModel, setSelectedModel, lightweightMode, modeResolved, toggleLightweightMode } = useIntelligence();
  const [catalog, setCatalog] = useState<VehiclesCatalogResponse | null>(null);
  const [evidence, setEvidence] = useState<EvidenceSummaryResponse | null>(null);
  const [activeModel, setActiveModel] = useState<string>("Fiesta");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([api.vehicles(), api.evidenceSummary()])
      .then(([cat, ev]) => {
        if (!active) return;
        setCatalog(cat);
        setEvidence(ev);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load market overview.");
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

  const spotVehicle = showcaseMap[activeModel] ?? showcaseMap["Fiesta"] ?? catalog?.vehicles?.[0] ?? null;
  const spotMedia = getVehicleMedia(spotVehicle?.model ?? activeModel, spotVehicle?.asset?.preview_path);

  const summary = evidence?.summary;
  const overall = summary?.overall;
  const bench = summary?.benchmark;
  const maeReductionPct =
    bench && bench.linear_same_subset.mae > 0
      ? ((bench.linear_same_subset.mae - bench.ml_same_subset.mae) / bench.linear_same_subset.mae) * 100
      : null;

  return (
    <div className="space-y-6">
      {error ? (
        <NoticeBanner tone="red" title="Backend Connection Warning">
          {error}
        </NoticeBanner>
      ) : null}

      {/* Executive Analytical Briefing + Featured Dataset Spotlight (Analytics First) */}
      <section className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
        <div className="flex flex-col justify-between rounded-2xl border border-[#DBE3EC] bg-gradient-to-br from-[#0B2135] via-[#102E4A] to-[#0D3D56] p-6 text-white shadow-sm lg:col-span-6 lg:p-7">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3.5 py-1 text-xs font-semibold tracking-wide text-white">
                <FordBrandEmblem size="xs" />
                <span>Ford Automotive Market Intelligence &amp; Valuation</span>
              </div>
              <span className="inline-flex max-w-full items-center rounded-full border border-cyan-300/60 bg-cyan-400/20 px-3.5 py-1 text-xs font-bold leading-snug text-white shadow-xs">
                {AUTHOR_PROFILE.creditWithRole}
              </span>
            </div>
            <h2 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
              Comparable-Peer Pricing &amp; Predictive Valuation Decision Desk
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-200">
              Built for pricing teams, portfolio reviewers, and fleet appraisers evaluating historical
              Ford listings. Pair strict 6-feature comparable peer ranges (n &ge; 30 matches) with
              machine-learning price benchmarks, anomaly triage queues, and boardroom PDF dossiers.
            </p>
            <p className="mt-2.5 text-xs font-medium text-cyan-200">
              Dataset Source:{" "}
              <strong>Aditya Desai — &ldquo;100,000 UK Used Car Data set&rdquo; (Ford subset, Kaggle)</strong>{" "}
              · 17,811 historical UK records locally verified · Synthetic demo explorer on public cloud.
            </p>
          </div>

          <div className="mt-6 space-y-4">
            <div className="flex flex-wrap gap-2.5">
              <Link
                href="/deal-analyzer"
                className="inline-flex items-center gap-2 rounded-xl bg-[#087E8B] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#066873]"
              >
                <Scale className="h-4 w-4" /> Open Deal &amp; Pricing Desk
              </Link>
              <Link
                href="/market"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#0B2135] transition hover:bg-slate-100"
              >
                <BarChart3 className="h-4 w-4" /> Market Terminal
              </Link>
              <Link
                href="/estimator"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/5 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15"
              >
                <Calculator className="h-4 w-4" /> Price Estimator
              </Link>
            </div>
            <p className="text-[11px] text-slate-300">
              Scope notice: Evidence reflects 17,811 historical UK-style asking-price records across
              1996–2020 vehicle model years (not confirmed listing dates), for informational review only.
            </p>
          </div>
        </div>

        <Card className="flex flex-col overflow-hidden p-0 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DBE3EC] bg-[#F8FAFC] px-4 py-2.5 dark:border-[#1E3A56] dark:bg-[#0A1B2B]">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Featured Vehicle Spotlight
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
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${(spotVehicle?.model ?? activeModel) === m
                    ? "bg-[#087E8B] text-white"
                    : "bg-white text-slate-600 hover:bg-slate-100 dark:bg-[#0F2337] dark:text-slate-300"
                    }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="relative h-60 w-full overflow-hidden bg-slate-900 sm:h-64">
            {spotMedia.photoSrc ? (
              <img
                src={spotMedia.photoSrc}
                alt={`Ford ${spotVehicle?.model ?? activeModel} showcase exterior`}
                className="h-full w-full object-cover"
              />
            ) : null}
            <div className="absolute inset-0 bg-gradient-to-t from-[#061320]/95 via-[#061320]/55 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-3 p-4 text-white">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5EEAD4]">
                  {spotVehicle ? `${fmtNum(spotVehicle.listings)} historical listings` : "Loading segment..."}
                  {spotVehicle ? ` · ${spotVehicle.year_min}–${spotVehicle.year_max}` : ""}
                </p>
                <h2 className="text-xl font-bold">Ford {spotVehicle?.model ?? activeModel}</h2>
                <p className="mt-0.5 text-xs text-slate-200">
                  Median Asking:{" "}
                  <strong className="tabular-nums text-white">
                    {spotVehicle ? fmtNum(spotVehicle.median_price) : "—"}
                  </strong>{" "}
                  · Cohort Q1–Q3:{" "}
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
                  Profile &amp; 3D <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href={`/deal-analyzer?model=${encodeURIComponent(spotVehicle?.model ?? activeModel)}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#087E8B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066873]"
                >
                  Benchmark Deal
                </Link>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-2 text-[11px] text-slate-500 dark:bg-[#0F2337] dark:text-slate-400">
            <span>
              Reference Photo: {spotMedia.attribution ?? "Editorial asset"}{" "}
              {spotMedia.license ? `(${spotMedia.license})` : ""}
            </span>
            <Link href="/showroom" className="font-semibold text-[#087E8B] hover:underline">
              Browse all 23 dataset models &rarr;
            </Link>
          </div>
        </Card>
      </section>

      {/* 4 Core Business Performance Indicators */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Historical Listing Coverage"
          value={overall ? fmtNum(overall.clean) : "17,811"}
          subvalue="23 Ford models · 1996–2020 model years (no listing dates)"
          badge="Verified Snapshot"
          tone="blue"
        />
        <KpiCard
          label="Portfolio Median Asking"
          value="11,289"
          subvalue="Central interquartile band: 8,999 – 15,295"
          badge="Source Units"
          tone="teal"
        />
        <KpiCard
          label="Strict Peer Coverage Rule"
          value={bench ? fmtPct(bench.coverage * 100, 2) : "58.32%"}
          subvalue="Enforces min. 30 exact comparables before quoting"
          badge="Quality Guard"
          tone="green"
        />
        <KpiCard
          label="ML Valuation Error Lift"
          value={maeReductionPct !== null ? `-${fmtPct(maeReductionPct, 1)} Matched` : "-36.3% Matched"}
          subvalue="Full holdout MAE 817.82 (-39.5% vs linear baseline; -36.3% on n=2,078 matched cohort)"
          badge="Decision Support"
          tone="teal"
        />
      </section>

      {/* Three Complementary Product Experiences */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#0B2135] dark:text-white">
              Three Integrated Decision Workspaces
            </h2>
            <p className="text-[13.5px] font-medium text-slate-700 dark:text-slate-200">
              Navigate seamlessly from visual vehicle inspection to market research and deal triage
            </p>
          </div>
          <Link href="/findings" className="text-xs font-bold text-[#066873] hover:underline dark:text-[#4DD4E2]">
            Read 10 Executive Findings &rarr;
          </Link>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="flex flex-col justify-between p-5">
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#087E8B]/10 text-[#087E8B]">
                  <Car className="h-5 w-5" />
                </span>
                <Badge tone="teal">23 Models</Badge>
              </div>
              <h3 className="mt-3 text-base font-bold text-[#0B2135] dark:text-white">
                Luxury Automotive Showroom
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-800 dark:text-slate-100">
                Inspect approved external 3D models and high-resolution reference photography across
                every dataset model, switch camera presets, compare models side-by-side, and launch
                model-specific pricing checks.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-200 pt-3 text-xs font-bold dark:border-[#1E3A56]">
              <Link href="/showroom" className="inline-flex items-center gap-1 text-[#066873] hover:underline dark:text-[#4DD4E2]">
                Open Showroom <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link href="/compare" className="inline-flex items-center gap-1 text-slate-800 hover:underline dark:text-slate-100">
                Compare Studio
              </Link>
            </div>
          </Card>

          <Card className="flex flex-col justify-between p-5">
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#3478AD]/10 text-[#3478AD]">
                  <BarChart3 className="h-5 w-5" />
                </span>
                <Badge tone="blue">Interactive Research</Badge>
              </div>
              <h3 className="mt-3 text-base font-bold text-[#0B2135] dark:text-white">
                Market Intelligence Terminal
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-800 dark:text-slate-100">
                Cross-filter model volume, quartile price spreads, model-year curves, powertrain mix,
                and econometric mileage/year slopes across focused research tabs with live filtered
                CSV, Markdown, and PDF reporting.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-200 pt-3 text-xs font-bold dark:border-[#1E3A56]">
              <Link href="/market" className="inline-flex items-center gap-1 text-[#255C8A] hover:underline dark:text-[#60A5FA]">
                Market Terminal <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link href="/statistics" className="inline-flex items-center gap-1 text-slate-800 hover:underline dark:text-slate-100">
                Statistical Drivers
              </Link>
            </div>
          </Card>

          <Card className="flex flex-col justify-between p-5">
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                  <Scale className="h-5 w-5" />
                </span>
                <Badge tone="green">Triage &amp; Batch</Badge>
              </div>
              <h3 className="mt-3 text-base font-bold text-[#0B2135] dark:text-white">
                Valuation &amp; Fleet Decision Center
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-800 dark:text-slate-100">
                Evaluate single vehicles against ML forecasts and concrete comparable listings, run
                what-if mileage scenarios, upload fleet CSVs for automatic outlier escalation, and
                download board-ready PDF briefs.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-200 pt-3 text-xs font-bold dark:border-[#1E3A56]">
              <Link href="/deal-analyzer" className="inline-flex items-center gap-1 text-emerald-700 hover:underline dark:text-emerald-300">
                Deal Analyzer <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link href="/estimator" className="inline-flex items-center gap-1 text-slate-800 hover:underline dark:text-slate-100">
                <Calculator className="h-3.5 w-3.5" /> Estimator
              </Link>
              <Link href="/fleet" className="inline-flex items-center gap-1 text-slate-800 hover:underline dark:text-slate-100">
                <FileSpreadsheet className="h-3.5 w-3.5" /> Fleet Batch
              </Link>
            </div>
          </Card>
        </div>
      </section>

      {/* Priority Escalation Example & Reporting Strip */}
      <section className="grid gap-4 lg:grid-cols-12">
        <Card className="flex flex-col justify-between p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-amber-600" />
              <h3 className="text-sm font-bold text-[#0B2135] dark:text-white">
                Review Policy in Action: Worked Escalation Benchmark
              </h3>
            </div>
            <Badge tone="amber">+37.47% vs Peer Median</Badge>
          </div>
          <p className="mt-2 text-[13.5px] leading-relaxed text-slate-800 dark:text-slate-100">
            Any vehicle query outside its strict 6-feature cohort IQR (e.g., <strong>&gt;20% above a 271-peer Fiesta cohort median of 11,999</strong>) is flagged by the{" "}
            <strong>HistGradientBoosting</strong> estimator and comparable gate for manual trim, option-pack, and physical-condition verification—never blind automated repricing.
          </p>
          <div className="mt-3">
            <Link
              href="/deal-analyzer"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#066873] hover:underline dark:text-[#4DD4E2]"
            >
              Open Deal &amp; Pricing Desk (Synthetic Demo Queue) <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </Card>

        <Card className="flex flex-col justify-between p-5 lg:col-span-5">
          <h3 className="text-sm font-bold text-[#0B2135] dark:text-white">
            Executive Reporting &amp; Audit Workspaces
          </h3>
          <div className="mt-2 grid gap-2 sm:grid-cols-3 lg:grid-cols-1">
            <Link
              href="/findings"
              className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-[13px] font-semibold text-slate-800 hover:bg-slate-50 dark:border-[#1E3A56] dark:text-slate-100 dark:hover:bg-[#132D46]"
            >
              <span className="flex items-center gap-2">
                <BookOpen className="h-3.5 w-3.5 text-[#087E8B]" /> Ten Evidence Findings (F01–F10)
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />
            </Link>
            <Link
              href="/bi-reports"
              className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-[13px] font-semibold text-slate-800 hover:bg-slate-50 dark:border-[#1E3A56] dark:text-slate-100 dark:hover:bg-[#132D46]"
            >
              <span className="flex items-center gap-2">
                <PieChart className="h-3.5 w-3.5 text-[#3478AD]" /> Power BI Presentation Portal
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />
            </Link>
            <Link
              href="/governance"
              className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-[13px] font-semibold text-slate-800 hover:bg-slate-50 dark:border-[#1E3A56] dark:text-slate-100 dark:hover:bg-[#132D46]"
            >
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Model Risk Lab, Data Audit &amp; 3D Ledger
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />
            </Link>
          </div>
        </Card>
      </section>

      {/* Author Attribution & Analyst Insights by Syed Tahir Ahamed R */}
      <AnalystInsightsCard compact />

      {/* Optional Interactive 3D Visualization Appendix (Lazy-Loaded & Lightweight-Mode Aware) */}
      <section className="space-y-3" aria-label="Optional Interactive 3D Showcase">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#0B2135] dark:text-white">
              Optional 3D Flagship Visualization Appendix
            </h2>
            <p className="text-[13px] font-medium text-slate-700 dark:text-slate-200">
              Visual/media supplement only (non-analytical). Lazy-loaded cleanly and bypassed automatically in Lite 3D mode.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleLightweightMode}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2135] hover:border-[#087E8B] dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-white"
          >
            <Box className="h-3.5 w-3.5 text-[#087E8B]" />
            {lightweightMode ? "Load Interactive 3D (1.7 MB GLB)" : "Switch to Lightweight Poster"}
          </button>
        </div>

        {lightweightMode || !modeResolved ? (
          <div className="relative h-[320px] w-full overflow-hidden rounded-2xl border border-[#DBE3EC] bg-[#07111D] shadow-sm sm:h-[400px] dark:border-[#1E3A56]">
            <img
              src="/assets/photos/ford-mustang.jpg"
              alt="Ford Mustang GT Fastback lightweight reference exterior"
              className="h-full w-full object-cover opacity-85"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#061320]/95 via-[#061320]/45 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-4 p-5 text-white">
              <div>
                <span className="inline-flex items-center rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                  Lightweight Mode Active · Heavy GLB &amp; Audio Skipped
                </span>
                <h3 className="mt-2 text-xl font-bold">Ford Mustang GT Fastback (Reference Presentation)</h3>
                <p className="mt-1 text-xs text-slate-300">
                  Photo: DariuszSankowski (CC0) · 3D Asset: Mustang GT 2018 by Demonic Arts (CC BY 4.0)
                </p>
              </div>
              <button
                type="button"
                onClick={toggleLightweightMode}
                className="rounded-xl bg-[#087E8B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#066873]"
              >
                Enable Interactive 3D Showcase
              </button>
            </div>
          </div>
        ) : (
          <LazyShowroomHeroOpening activePortfolioModel={selectedModel} />
        )}
      </section>

      <AnalyticalBrief
        question="How should stakeholders use Ford Intelligence across executive overview, showroom inspection, pricing, and governance workflows?"
        evidence="Built over 17,811 cleaned historical listings (23 models), 23 validated native GLBs (2 cabin-capable, 21 articulated), and leakage-free 6-feature peer benchmarking."
        decision="Connects visual 3D inspection directly into auditable comparable-peer deal triage, scenario simulation, and boardroom PDF packs."
        limitation="Historical asking-price dataset without sale dates or VIN/trim grades; tail segments with n < 30 abstain cleanly from strict benchmarks."
        nextAction="Click Open Module Guide in the top header for a complete field walkthrough, or launch Deal Analyzer / Showroom Experience directly."
      />
    </div>
  );
}
