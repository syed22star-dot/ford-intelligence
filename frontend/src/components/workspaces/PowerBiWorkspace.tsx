"use client";

import React, { useState } from "react";
import { ExternalLink, Maximize2, PieChart } from "lucide-react";
import { Card, ExpandablePanel, KpiCard, SectionHeader } from "@/components/ui/Primitives";
import { POWERBI_SNAPSHOT_PAGES } from "@/lib/powerBiSnapshots";

const SHOWCASE_URL = "https://ford-bi-showcase.vercel.app";
const DIRECT_PBI_URL =
  process.env.NEXT_PUBLIC_POWERBI_REPORT_URL?.trim() ||
  "https://app.powerbi.com/view?r=eyJrIjoiMDE3M2RjMWItMmY4Yi00ZGFjLTk1MGItYTM5MDE2ZTI1ZWViIiwidCI6ImQ1ZmVkNzZjLTU2MGMtNDY5MS04Y2NlLWFiZjk5OTM1ODA2OCJ9";

export function PowerBiWorkspace() {
  const [embedOpen, setEmbedOpen] = useState(true);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Power BI Interactive Report"
        description="Explore the 10-page native Microsoft Power BI report with working slicers, cross-filtering, tooltips, and model diagnostics."
        actions={
          <div className="flex flex-wrap gap-2">
            <a
              href={SHOWCASE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#066873]"
            >
              <PieChart className="h-3.5 w-3.5" /> Open Interactive Power BI Showcase{" "}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href={DIRECT_PBI_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B2135] hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0D2236] dark:text-white"
            >
              Direct Power BI Link <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Report Pages"
          value="10 Pages"
          subvalue="Command Center + 8 analytics views + Strategy"
          tone="teal"
        />
        <KpiCard
          label="Semantic Model"
          value="14 Tables"
          subvalue="20 relationships · 102 DAX measures"
          tone="blue"
        />
        <KpiCard
          label="Public Demo Scope"
          value="1,800 / 369"
          subvalue="Synthetic listings & holdout rows (research preserved)"
          tone="green"
        />
        <KpiCard
          label="Access Mode"
          value="Interactive"
          subvalue="Slicers, cross-filtering & tooltips active"
          tone="teal"
        />
      </div>

      {/* Interactive Native Power BI Frame */}
      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DBE3EC] px-4 py-3 dark:border-[#1E3A56]">
          <div>
            <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
              Live 10-Page Power BI Canvas
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-300">
              Use the bottom navigation bar inside the report to switch across all 10 pages, or launch full view on{" "}
              <a
                href={SHOWCASE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#066873] hover:underline dark:text-[#4DD4E2]"
              >
                ford-bi-showcase.vercel.app
              </a>
              .
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEmbedOpen((v) => !v)}
              className="rounded-lg border border-[#DBE3EC] px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#1E3A56] dark:text-slate-200"
            >
              {embedOpen ? "Hide Inline Embed" : "Load Inline Embed"}
            </button>
            <a
              href={DIRECT_PBI_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-[#0B2135] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#132D46] dark:bg-[#087E8B]"
            >
              <Maximize2 className="h-3.5 w-3.5" /> Fullscreen Report
            </a>
          </div>
        </div>

        {embedOpen ? (
          <div className="bg-slate-100 dark:bg-[#071421]">
            <iframe
              title="Ford Market Intelligence Interactive Power BI"
              src={DIRECT_PBI_URL}
              className="h-[580px] w-full border-0 md:h-[680px]"
              allowFullScreen
              loading="lazy"
            />
          </div>
        ) : null}
      </Card>

      <ExpandablePanel
        title="10-Page Report Index & Frozen Archive Provenance"
        summaryHint={`${POWERBI_SNAPSHOT_PAGES.length} pages documented`}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {POWERBI_SNAPSHOT_PAGES.slice(0, 9).map((p) => (
            <div
              key={p.id}
              className="rounded-lg border border-[#DBE3EC] bg-[#F8FAFC] p-3 text-xs dark:border-[#1E3A56] dark:bg-[#0A1B2B]"
            >
              <p className="font-bold text-[#0B2135] dark:text-white">
                {p.id}. {p.title}
              </p>
              <p className="mt-1 text-slate-600 dark:text-slate-300">{p.objective}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Independent PBIX archive preserved untouched (SHA-256: 8DF81F5E...). Public embed renders synthetic demo
          records (1,800 listings / 369 holdout rows) while displaying preserved historical benchmark KPIs (17,811
          cleaned rows, 0.9430 Holdout R²).
        </p>
      </ExpandablePanel>
    </div>
  );
}
