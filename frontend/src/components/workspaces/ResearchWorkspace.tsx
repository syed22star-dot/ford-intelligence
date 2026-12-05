"use client";

import React, { useState } from "react";
import { useSearchParams } from "next/navigation";
import { BookOpen, Database, Download, FileText, ShieldCheck } from "lucide-react";
import { Card, NoticeBanner, SectionHeader, TabBar } from "@/components/ui/Primitives";
import { FindingsSection } from "@/components/research/FindingsSection";
import { GovernanceSection } from "@/components/research/GovernanceSection";
import { api } from "@/lib/api";
import { EMPTY_FILTERS } from "@/lib/types";

export type ResearchTab = "findings" | "methodology" | "governance" | "downloads";

export function ResearchWorkspace({
  defaultTab = "findings",
}: {
  defaultTab?: ResearchTab;
}) {
  const searchParams = useSearchParams();
  const qTab = searchParams.get("tab") as ResearchTab | null;
  const resolved: ResearchTab =
    qTab && ["findings", "methodology", "governance", "downloads"].includes(qTab)
      ? qTab
      : defaultTab;

  const [activeTab, setActiveTab] = useState<ResearchTab>(resolved);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [dlError, setDlError] = useState<string | null>(null);

  const runDownload = async (key: string, fn: () => Promise<unknown>) => {
    setDownloading(key);
    setDlError(null);
    try {
      await fn();
    } catch (err) {
      setDlError(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Reference & Governance"
        title="Research & Methodology"
        description="Source dataset documentation, cleaning pipeline, statistical assumptions, governance boundaries, asset credits, and PDF/CSV downloads."
      />

      <TabBar
        ariaLabel="Research and Methodology sections"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: "findings", label: "Research Findings (F01–F10)", icon: BookOpen },
          { id: "methodology", label: "Data & Methodology", icon: Database },
          { id: "governance", label: "Governance & Attribution", icon: ShieldCheck },
          { id: "downloads", label: "Report Downloads", icon: Download },
        ]}
      />

      {activeTab === "findings" ? <FindingsSection embedded /> : null}

      {activeTab === "methodology" ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="space-y-3 p-5">
            <h2 className="text-base font-bold text-[#0B2135] dark:text-white">
              Data Source &amp; Cleaning Pipeline
            </h2>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              Historical research benchmarks derive from the cleaned Ford subset of{" "}
              <strong>Aditya Desai — &ldquo;100,000 UK Used Car Data set&rdquo; (Kaggle)</strong>.
            </p>
            <ul className="list-disc space-y-1.5 pl-5 text-[13.5px] text-slate-700 dark:text-slate-200">
              <li>Raw source records: <strong>17,966</strong></li>
              <li>Exact duplicates removed: <strong>154</strong></li>
              <li>Invalid future/typo model years removed (&gt; 2020): <strong>1</strong></li>
              <li>Final cleaned snapshot: <strong>17,811</strong> records across <strong>23</strong> models</li>
              <li>
                Missing cells: <strong>0</strong> (51 records with <code>engineSize = 0</code> retained cleanly and
                excluded from strict cohorts)
              </li>
            </ul>
          </Card>

          <Card className="space-y-3 p-5">
            <h2 className="text-base font-bold text-[#0B2135] dark:text-white">
              Statistical &amp; ML Methodology
            </h2>
            <ul className="list-disc space-y-1.5 pl-5 text-[13.5px] text-slate-700 dark:text-slate-200">
              <li>
                <strong>Train/Holdout Split:</strong> 80/20 deduplicated split (14,248 train / 3,563 holdout, random
                state 42) with inside-fold preprocessing to prevent leakage.
              </li>
              <li>
                <strong>Strict Peer Benchmarking:</strong> Enforces exact 6-feature cohort matches (model, year,
                fuelType, transmission, engineSize, mileage band) with <code>n &ge; 30</code> floor (58.32% holdout
                coverage; 41.68% abstain safely).
              </li>
              <li>
                <strong>Within-Spec Econometrics:</strong> Cluster-robust fixed-group OLS (15,083 rows, 307 exact
                groups) isolates a <code>-5.46%</code> asking-price shift per +10k odometer units.
              </li>
            </ul>
          </Card>

          <Card className="space-y-2 p-5 lg:col-span-2">
            <h2 className="text-base font-bold text-[#0B2135] dark:text-white">
              Analytical Limitations &amp; Separation Policy
            </h2>
            <p className="text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-200">
              Dataset fields omit trim package, accident/damage status, service history, VIN, and listing transaction
              dates (years 1996–2020 denote model year). Accordingly, ML predictions and regression slopes describe
              cross-sectional historical asking associations—not causal depreciation or live dealer transaction
              guarantees. Public interactive explorer tables operate on synthetic demonstration records sampled from
              aggregate distributions, keeping raw scraped records separated.
            </p>
          </Card>
        </div>
      ) : null}

      {activeTab === "governance" ? <GovernanceSection embedded /> : null}

      {activeTab === "downloads" ? (
        <div className="space-y-4">
          {dlError ? (
            <NoticeBanner tone="red" title="Download Failed">
              {dlError}
            </NoticeBanner>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Card className="flex flex-col justify-between p-5">
              <div>
                <h3 className="text-sm font-bold text-[#0B2135] dark:text-white">Executive Findings PDF</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Boardroom summary covering findings F01–F10, matched-cohort insights, and Ford India strategic context.
                </p>
              </div>
              <button
                type="button"
                disabled={downloading !== null}
                onClick={() => runDownload("findings", () => api.exportPdf({ report_type: "executive_findings" }))}
                className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#087E8B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066873] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                {downloading === "findings" ? "Generating..." : "Download Findings PDF"}
              </button>
            </Card>

            <Card className="flex flex-col justify-between p-5">
              <div>
                <h3 className="text-sm font-bold text-[#0B2135] dark:text-white">Model Evaluation Card PDF</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Four-pipeline CV/holdout metrics (R² 0.9430, MAE 817.82), error bands, and strict peer comparison.
                </p>
              </div>
              <button
                type="button"
                disabled={downloading !== null}
                onClick={() => runDownload("model_eval", () => api.exportPdf({ report_type: "model_evaluation" }))}
                className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#087E8B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066873] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                {downloading === "model_eval" ? "Generating..." : "Download Model Card PDF"}
              </button>
            </Card>

            <Card className="flex flex-col justify-between p-5">
              <div>
                <h3 className="text-sm font-bold text-[#0B2135] dark:text-white">Portfolio Summary Exports</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Download aggregate segment tables across the synthetic public demo catalog in PDF, Markdown, or CSV.
                </p>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={downloading !== null}
                  onClick={() =>
                    runDownload("market_pdf", () =>
                      api.exportPdf({ report_type: "market_overview", filters: EMPTY_FILTERS })
                    )
                  }
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#0B2135] px-3 py-2 text-xs font-semibold text-white hover:bg-[#132D46] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" /> PDF
                </button>
                <button
                  type="button"
                  disabled={downloading !== null}
                  onClick={() => runDownload("market_csv", () => api.exportCsv(EMPTY_FILTERS))}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#DBE3EC] px-3 py-2 text-xs font-semibold text-[#0B2135] hover:bg-slate-50 dark:border-[#1E3A56] dark:text-white"
                >
                  CSV
                </button>
                <button
                  type="button"
                  disabled={downloading !== null}
                  onClick={() => runDownload("market_md", () => api.exportMarkdown(EMPTY_FILTERS))}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#DBE3EC] px-3 py-2 text-xs font-semibold text-[#0B2135] hover:bg-slate-50 dark:border-[#1E3A56] dark:text-white"
                >
                  <FileText className="h-3.5 w-3.5" /> MD
                </button>
              </div>
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  );
}
