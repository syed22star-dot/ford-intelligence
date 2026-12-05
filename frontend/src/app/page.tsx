"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BarChart3, Calculator, PieChart } from "lucide-react";
import { Card, KpiCard, NoticeBanner } from "@/components/ui/Primitives";
import { AUTHOR_PROFILE } from "@/lib/authorProfile";
import { api } from "@/lib/api";
import { fmtNum } from "@/lib/format";
import type { EvidenceSummaryResponse } from "@/lib/types";

export default function OverviewPage() {
  const [evidence, setEvidence] = useState<EvidenceSummaryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .evidenceSummary()
      .then((ev) => {
        if (active) setEvidence(ev);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : null);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const overall = evidence?.summary.overall;
  const bench = evidence?.summary.benchmark;
  const mlMae = bench?.ml_all.mae ?? 817.82;
  const maeReductionPct = ((1 - mlMae / 1351.2944341503523) * 100).toFixed(1);

  return (
    <div className="space-y-8">
      {/* Focused Hero: Business Problem, Primary CTAs, Author Attribution */}
      <section className="rounded-xl border border-[#DBE3EC] bg-white p-6 shadow-[0_1px_2px_rgba(11,33,53,0.04)] dark:border-[#1E3A56] dark:bg-[#0D2236] sm:p-8">
        <div className="max-w-3xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-widest text-[#066873] dark:text-[#4DD4E2]">
              Automotive Market &amp; Valuation Intelligence
            </span>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {AUTHOR_PROFILE.fullName} · {AUTHOR_PROFILE.roleShort}
            </span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-[#0B2135] dark:text-white sm:text-3xl">
            Auditable Used-Car Pricing &amp; Market Benchmarking
          </h1>

          <p className="text-[15px] leading-relaxed text-slate-700 dark:text-slate-200">
            Pricing used vehicles relies on consistent comparisons across model, age, mileage, and powertrain.
            Ford Intelligence pairs econometric cohort benchmarks against a HistGradientBoosting pricing model
            across <strong>17,811</strong> cleaned historical Ford listings—flagging low-sample segments cleanly
            rather than extrapolating blind estimates.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/price-intelligence"
              className="inline-flex items-center gap-2 rounded-lg bg-[#087E8B] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#066873]"
            >
              <Calculator className="h-4 w-4" /> Open Price Estimator
            </Link>
            <Link
              href="/market"
              className="inline-flex items-center gap-2 rounded-lg border border-[#DBE3EC] bg-white px-4 py-2.5 text-sm font-semibold text-[#0B2135] transition-colors hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#132D46] dark:text-white dark:hover:bg-[#183857]"
            >
              <BarChart3 className="h-4 w-4 text-[#087E8B] dark:text-[#4DD4E2]" /> Explore Market Analytics
            </Link>
            <Link
              href="/power-bi"
              className="inline-flex items-center gap-2 rounded-lg border border-[#DBE3EC] bg-white px-4 py-2.5 text-sm font-semibold text-[#0B2135] transition-colors hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#132D46] dark:text-white dark:hover:bg-[#183857]"
            >
              <PieChart className="h-4 w-4 text-[#3478AD] dark:text-[#60A5FA]" /> Power BI Dashboard
            </Link>
          </div>
        </div>
      </section>

      {error ? (
        <NoticeBanner tone="amber" title="Showing Validated Research Snapshot">
          Live ML backend is still warming up; static historical benchmarks below remain accurate while interactive pricing initializes.
        </NoticeBanner>
      ) : null}

      {/* Four Primary Historical Research KPIs */}
      <section aria-label="Primary Historical Research Indicators">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Analyzed Listings"
            value={overall ? fmtNum(overall.clean) : "17,811"}
            subvalue="Cleaned historical UK listings (1996–2020 model years)"
            tone="blue"
          />
          <KpiCard
            label="Vehicle Models"
            value="23"
            subvalue="Fiesta, Focus, Kuga & 20 Ford sibling segments"
            tone="teal"
          />
          <KpiCard
            label="Holdout R²"
            value="0.9430"
            subvalue="Out-of-sample HistGradientBoosting fit (n = 3,563)"
            tone="green"
          />
          <KpiCard
            label="MAE Reduction"
            value={`${maeReductionPct}%`}
            subvalue={`MAE ${mlMae.toFixed(2)} vs 1,351.29 linear baseline`}
            tone="teal"
          />
        </div>
      </section>

      {/* Three Meaningful Analytical Findings */}
      <section className="space-y-4" aria-label="Key Analytical Findings">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-bold text-[#0B2135] dark:text-white">
            Key Analytical Findings
          </h2>
          <Link
            href="/research"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#066873] hover:underline dark:text-[#4DD4E2]"
          >
            All 10 findings &amp; methodology <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#066873] dark:text-[#4DD4E2]">
              Portfolio Concentration
            </p>
            <h3 className="mt-1.5 text-base font-bold text-[#0B2135] dark:text-white">
              73.9% of Volume Sits in Three Models
            </h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-200">
              Fiesta, Focus, and Kuga provide dense comparable pools, while low-volume models require
              explicit minimum-sample guardrails instead of forced peer quotes.
            </p>
          </Card>

          <Card className="p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#066873] dark:text-[#4DD4E2]">
              Within-Specification Pricing
            </p>
            <h3 className="mt-1.5 text-base font-bold text-[#0B2135] dark:text-white">
              -5.46% Price Shift per +10k Miles
            </h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-200">
              Holding model, year, fuel, transmission, and engine size fixed across{" "}
              <span className="tabular-nums">15,083</span> listings isolates observed mileage and year
              associations without claiming causal depreciation.
            </p>
          </Card>

          <Card className="p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#066873] dark:text-[#4DD4E2]">
              Governance &amp; Abstention
            </p>
            <h3 className="mt-1.5 text-base font-bold text-[#0B2135] dark:text-white">
              58.32% Strict Peer Coverage Floor
            </h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-200">
              Valuation tools require at least 30 exact-specification comparables before issuing a peer
              interquartile range—cleanly flagging the remaining 41.68% for manual review.
            </p>
          </Card>
        </div>
      </section>

      {/* Concise Methodology Summary */}
      <section aria-label="Methodology Summary">
        <Card className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="max-w-3xl space-y-1.5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#0B2135] dark:text-white">
                Methodology &amp; Evidence Separation
              </h2>
              <p className="text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-200">
                Historical KPIs come from a frozen 17,811-row research snapshot (14,248 train / 3,563 holdout).
                Public cloud exploration tables use synthetic demonstration records sampled from aggregate
                distributions, while interactive calculators query the trained HistGradientBoosting model directly.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Link
                href="/model-performance"
                className="rounded-lg border border-[#DBE3EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B2135] hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#132D46] dark:text-white"
              >
                Model Performance
              </Link>
              <Link
                href="/research"
                className="rounded-lg bg-[#0B2135] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#132D46] dark:bg-[#087E8B] dark:hover:bg-[#066873]"
              >
                Research &amp; Methodology
              </Link>
            </div>
          </div>
        </Card>
      </section>
    </div>
  );
}
