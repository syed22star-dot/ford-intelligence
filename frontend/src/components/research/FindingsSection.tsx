"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Award, Download, ExternalLink, FileSpreadsheet, Layers } from "lucide-react";
import { api } from "@/lib/api";
import type { EvidenceSummaryResponse } from "@/lib/types";
import { fmtNum } from "@/lib/format";
import { AnalyticalBrief, Badge, Card, KpiCard, NoticeBanner, SectionHeader } from "@/components/ui/Primitives";
import { FordBrandEmblem } from "@/components/ui/FordBrandEmblem";
import { AUTHOR_PROFILE } from "@/lib/authorProfile";

type FindingsTab = "summary" | "portfolio" | "slopes" | "ml_india";

const TAB_GROUPS: Record<Exclude<FindingsTab, "summary">, Set<string>> = {
  portfolio: new Set(["F01", "F02", "F03"]),
  slopes: new Set(["F04", "F05", "F06", "F07"]),
  ml_india: new Set(["F08", "F09", "F10"]),
};

export function FindingsSection({ embedded = false }: { embedded?: boolean }) {
  const [bundle, setBundle] = useState<EvidenceSummaryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<FindingsTab>("summary");
  const [downloading, setDownloading] = useState(false);

  const loadFindings = useCallback(() => {
    setError(null);
    api
      .evidenceSummary()
      .then(setBundle)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load research findings."));
  }, []);

  useEffect(() => {
    loadFindings();
  }, [loadFindings]);

  const filteredFindings = useMemo(() => {
    if (!bundle) return [];
    if (activeTab === "summary") return bundle.findings;
    const ids = TAB_GROUPS[activeTab];
    return bundle.findings.filter((f) => ids.has(f.id));
  }, [bundle, activeTab]);

  if (error && !bundle) {
    return (
      <NoticeBanner tone="red" title="Research Findings Unavailable" onRetry={loadFindings}>
        {error}
      </NoticeBanner>
    );
  }

  if (!bundle) {
    return <Card className="h-96 animate-pulse p-6" />;
  }

  const { findings, ford_india_strategy: india, summary } = bundle;
  const ov = summary.overall;
  const bm = summary.benchmark;
  const allMaeRed = ((1.0 - bm.ml_all.mae / 1351.2944341503523) * 100).toFixed(1);
  const matchedMaeRed = ((1.0 - bm.ml_same_subset.mae / bm.linear_same_subset.mae) * 100).toFixed(1);

  return (
    <div className="space-y-5">
      {!embedded ? (
      <SectionHeader
        eyebrow="Executed Analytical Evidence & Strategic Context · Source: Aditya Desai (Kaggle)"
        title="Ten Key Research Findings (F01–F10)"
        description="Structured statistical, benchmarking, and predictive evidence audited against the cleaned Ford subset of Aditya Desai's '100,000 UK Used Car Data set' (Kaggle; 17,811 clean records) and held-out benchmark split."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="blue" className="gap-1.5 px-3 py-1.5 text-xs font-bold">
              <FordBrandEmblem size="xs" />
              <Award className="h-3.5 w-3.5" /> {AUTHOR_PROFILE.creditWithRole}
            </Badge>
            <Link
              href="/bi-reports"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3 py-2 text-xs font-medium text-[#0B2135] hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-100"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Open Power BI Reports
            </Link>
            <button
              type="button"
              disabled={downloading}
              onClick={async () => {
                setDownloading(true);
                setError(null);
                try {
                  await api.exportPdf({ report_type: "executive_findings" });
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Failed to generate executive findings PDF.");
                } finally {
                  setDownloading(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#066873] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> {downloading ? "Generating..." : "Download Executive Findings PDF"}
            </button>
          </div>
        }
      />
      ) : (<div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-[13.5px] text-slate-600 dark:text-slate-300">Ten historical analytical findings audited across the cleaned 17,811-row dataset and held-out benchmark split.</p>
      <button
        type="button"
        disabled={downloading}
        onClick={async () => {
          setDownloading(true);
          setError(null);
          try {
            await api.exportPdf({ report_type: "executive_findings" });
          } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to generate executive findings PDF.");
          } finally {
            setDownloading(false);
          }
        }}
        className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066873] disabled:opacity-50"
      >
        <Download className="h-3.5 w-3.5" /> {downloading ? "Generating..." : "Download Executive Findings PDF"}
      </button>
    </div>)}

      {error ? (
        <NoticeBanner tone="red" title="PDF Export Failed">
          {error}
        </NoticeBanner>
      ) : null}

      {/* Executive Summary KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Cleaned Snapshot"
          value={fmtNum(ov.clean)}
          subvalue={`Top 3 models: ${((ov.top3_share ?? 0.7452) * 100).toFixed(2)}% (13,272 rows)`}
          badge="F01–F02"
          tone="blue"
        />
        <KpiCard
          label="Strict Cohort Coverage"
          value={`${(bm.coverage * 100).toFixed(2)}%`}
          subvalue={`${fmtNum(bm.covered_n)} of ${fmtNum(bm.test_n)} holdout rows eligible`}
          badge="n ≥ 30 Rule"
          tone="teal"
        />
        <KpiCard
          label="Controlled Mileage Slope"
          value={`${summary.within_spec_mileage.pct_per_10k.toFixed(2)}%`}
          subvalue={`Per +10k odo units (n = ${fmtNum(summary.within_spec_mileage.n)})`}
          badge="F04"
          tone="green"
        />
        <KpiCard
          label="ML Holdout Error Lift"
          value={`-${allMaeRed}% All`}
          subvalue={`-${matchedMaeRed}% matched MAE vs linear · R² 0.9430`}
          badge="F09"
          tone="teal"
        />
      </div>

      {/* Consolidated into overview/research; hidden when embedded */}

      {/* Focused View Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#DBE3EC] pb-3 dark:border-[#1E3A56]">
        {(
          [
            { id: "summary", label: "Executive Matrix (F01–F10)" },
            { id: "portfolio", label: "Portfolio & Dispersion (F01–F03)" },
            { id: "slopes", label: "Mileage & Year Slopes (F04–F07)" },
            { id: "ml_india", label: "ML Risk & India Strategy (F08–F10)" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === tab.id
                ? "bg-[#087E8B] text-white shadow-sm"
                : "border border-[#DBE3EC] bg-white text-slate-600 hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-300"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "summary" ? (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DBE3EC] px-4 py-3 dark:border-[#1E3A56]">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0B2135] dark:text-white">
                  <Layers className="h-4 w-4 text-[#087E8B]" />
                  Verified Decision Support Register (Click any theme tab for deep-dive methodology &amp; limitations)
                </h2>
              </div>
              <Badge tone="teal">10 Audited Findings</Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F7FA] text-[10px] uppercase text-slate-500 dark:bg-[#0A1B2B]">
                  <tr>
                    <th className="px-3.5 py-2">ID</th>
                    <th className="px-3.5 py-2">Decision Theme</th>
                    <th className="px-3.5 py-2">Verified Quantitative Evidence</th>
                    <th className="px-3.5 py-2 text-right">Sample</th>
                    <th className="px-3.5 py-2">Recommended Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E3A56]">
                  {findings.map((f) => {
                    const targetTab: FindingsTab = TAB_GROUPS.portfolio.has(f.id)
                      ? "portfolio"
                      : TAB_GROUPS.slopes.has(f.id)
                      ? "slopes"
                      : "ml_india";
                    return (
                      <tr
                        key={f.id}
                        onClick={() => setActiveTab(targetTab)}
                        className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-[#132D46]"
                      >
                        <td className="px-3.5 py-2.5 font-mono font-bold text-[#087E8B]">{f.id}</td>
                        <td className="px-3.5 py-2.5 font-semibold text-[#0B2135] dark:text-white">{f.theme}</td>
                        <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">{f.evidence}</td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">{fmtNum(f.sample_size)}</td>
                        <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">{f.action}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Compact External Strategic Context Banner */}
          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Isolated Corporate Context
                </span>
                <h2 className="text-sm font-bold text-[#0B2135] dark:text-white">{india.title}</h2>
                <p className="text-xs text-slate-500">{india.subtitle}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab("ml_india")}
                  className="rounded-lg border border-[#DBE3EC] px-3 py-1.5 text-xs font-semibold text-[#087E8B] hover:bg-slate-50 dark:border-[#1E3A56] dark:hover:bg-[#132D46]"
                >
                  Read Full Case Study &rarr;
                </button>
                <a
                  href={india.source.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DBE3EC] px-3 py-1.5 text-xs font-medium text-[#087E8B] hover:bg-slate-50 dark:border-[#1E3A56]"
                >
                  Official Release <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
            <p className="mt-2 rounded-lg bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              <strong>Dataset Isolation Rule:</strong> {india.isolation_notice}
            </p>
          </Card>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            {filteredFindings.map((f) => (
              <Card key={f.id} className="flex flex-col justify-between p-5">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-bold text-[#087E8B]">{f.id}</span>
                      <h2 className="text-base font-semibold text-[#0B2135] dark:text-white">{f.theme}</h2>
                    </div>
                    <Badge tone="neutral">n = {fmtNum(f.sample_size)}</Badge>
                  </div>
                  <p className="text-xs font-medium text-slate-500">{f.question}</p>
                  <div className="rounded-lg border border-[#DBE3EC] bg-[#F7F9FC] p-3 text-xs font-medium text-[#0B2135] dark:border-[#1E3A56] dark:bg-[#0A1B2B] dark:text-slate-100">
                    {f.evidence}
                  </div>
                  <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <p>
                      <strong className="text-[#0B2135] dark:text-white">Population:</strong> {f.population}
                    </p>
                    <p>
                      <strong className="text-[#0B2135] dark:text-white">Interpretation:</strong> {f.interpretation}
                    </p>
                    <p>
                      <strong className="text-[#087E8B]">Recommended Action:</strong> {f.action}
                    </p>
                  </div>
                </div>
                <p className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-400 dark:border-[#1E3A56]">
                  Limitation: {f.limitation}
                </p>
              </Card>
            ))}
          </div>

          {activeTab === "ml_india" ? (
            <Card className="border-t-4 border-t-[#D97706] p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    Strategic Context Appendix
                  </span>
                  <h2 className="mt-0.5 text-lg font-bold text-[#0B2135] dark:text-white">{india.title}</h2>
                  <p className="text-xs text-slate-500">{india.subtitle}</p>
                </div>
                <a
                  href={india.source.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DBE3EC] px-3 py-1.5 text-xs font-medium text-[#087E8B] hover:bg-slate-50 dark:border-[#1E3A56]"
                >
                  Ford India Release ({india.source.date}) <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              <div className="mt-4">
                <NoticeBanner tone="amber" title="Strict Separation from Historical Dataset & ML">
                  {india.isolation_notice}
                </NoticeBanner>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {india.sections.map((sec) => (
                  <div
                    key={sec.heading}
                    className="rounded-xl border border-[#DBE3EC] bg-[#FAFBFD] p-4 dark:border-[#1E3A56] dark:bg-[#0A1B2B]"
                  >
                    <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">{sec.heading}</h3>
                    <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs text-slate-600 dark:text-slate-300">
                      {sec.points.map((pt) => (
                        <li key={pt}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </div>
      )}

      <NoticeBanner tone="amber" title="External Review & Field Validation Status (Pending)">
        Model benchmarks (`0.9430` holdout R², `817.82` MAE) come from internal held-out testing (`n = 3,563`). Independent field review with 3–5 pricing practitioners and external end-users has not been logged yet (`0 external reviews recorded`); placeholder praise has intentionally not been added.
      </NoticeBanner>

      <AnalyticalBrief
        question="What are the verified core empirical findings (F01–F10) and boundary conditions governing Ford Intelligence valuations?"
        evidence="Covers 17,811 clean listings, 58.32% strict holdout peer coverage, -5.46% controlled mileage slope, +10.04% matched-year difference, and -36.3% ML matched MAE reduction."
        decision="Establishes organizational guardrails for pricing analysts, model risk reviewers, and leadership reporting."
        limitation="Ford India corporate newsroom strategy context (Sept 2021) is strictly unjoined from historical UK pricing models."
        nextAction="Download the Executive Findings PDF or jump to Model Risk Lab to audit price-band error dispersion."
      />
    </div>
  );
}
