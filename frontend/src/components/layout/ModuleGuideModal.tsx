"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, FileDown, HelpCircle, Search, Sparkles, X } from "lucide-react";

interface ModuleGuideEntry {
  id: string;
  title: string;
  route: string;
  category: "Showroom & 3D" | "Pricing & Valuation" | "Research & Governance" | "Exports & BI";
  purpose: string;
  whatToDo: string;
  howToRead: string;
  limitations: string;
}

const GUIDE_ENTRIES: ModuleGuideEntry[] = [
  {
    id: "overview",
    title: "1. Homepage Overview & 5-Act Flagship Opening",
    route: "/",
    category: "Showroom & 3D",
    purpose: "Executive entry summarizing portfolio coverage (17,811 clean rows), strict benchmarking coverage (58.32%), and Mustang flagship showcase.",
    whatToDo: "Watch or replay the 5-act opening (ignition, cabin cockpit tour, exhaust rev, arena drift, settle), toggle engine audio, or jump to Spotlight vehicles.",
    howToRead: "Focus KPIs report clean snapshot counts and ML error lift (-36.3% MAE on matched cohorts) strictly within 1996–2020 historical asking prices.",
    limitations: "Asking prices only (not completed sale prices); low-sample tail models like Mustang (n=57) often abstain in strict peer checks.",
  },
  {
    id: "showroom-catalog",
    title: "2. 23-Model Showroom Catalog",
    route: "/showroom",
    category: "Showroom & 3D",
    purpose: "Browse all 23 Ford vehicle models grouped by body style, asset verification status, median asking price, and Q1–Q3 spread.",
    whatToDo: "Filter by body style or verified 3D tier, click the speaker button on any card to preview its synthesized powertrain sound, or launch Inspect 3D / Evaluate.",
    howToRead: "Top 3 models (Fiesta, Focus, Kuga) supply 74.5% of listings; n<30 models carry a small-sample caution badge.",
    limitations: "Audio cues are labeled illustrative synthesized profiles matched to engine family; no external OEM recordings claimed.",
  },
  {
    id: "showroom-experience",
    title: "3. Full-Screen Immersive 3D Showroom & Cockpit",
    route: "/showroom/experience",
    category: "Showroom & 3D",
    purpose: "Inspect all 23 native GLB models across 4 architectural rooms with interior/exterior cameras, driving circuit, drift VFX, lighting, and live Cockpit telemetry.",
    whatToDo: "Switch rooms, test Drive Circuit (all 23 models return cleanly to origin) / Accelerate / Brake / Drift Demo, inspect the genuine Sculpted CC BY Driver Cockpit on Ford Focus or Representative S550 Cockpit on Ford Mustang, and explore Grille / Headlights / Rear 3/4 Exterior Detail views across the 21 exterior-focused models.",
    howToRead: "Ford Focus exposes a multi-part CC BY cabin and Ford Mustang showcases a clean-room Representative S550 CC0 cockpit retrofit; the remaining 21 models (16 CC0 builds and 5 exterior assets) focus honestly on Exterior Detail views while all 23 support closed-loop Drive Circuits.",
    limitations: "Interior & engine-family sound are illustrative exploration tools; live valuation cards inside Cockpit rely strictly on backend dataset combinations.",
  },
  {
    id: "vehicle-profile",
    title: "4. Vehicle Profile Detail Pages (All 23 Models)",
    route: "/showroom/fiesta",
    category: "Showroom & 3D",
    purpose: "Deep dive into one Ford model's year trajectory, powertrain breakdown, mileage bands, typical spec benchmark, and 3D inspection.",
    whatToDo: "Inspect year/fuel/transmission sample distributions before pricing rare derivatives, then send pre-hydrated specs straight to Estimator or Deal Analyzer.",
    howToRead: "Each model's typical specification matches an actual observed dataset combination with n>=30 cohort eligibility noted explicitly.",
    limitations: "Historical years span 1996–2020 unevenly across models (e.g., Ranger only has 2013; Escort only has 1996).",
  },
  {
    id: "compare",
    title: "5. Vehicle Comparison Studio",
    route: "/compare",
    category: "Showroom & 3D",
    purpose: "Compare 2 to 4 Ford models side by side across price quartiles, mileage, MPG, tax, sample size balance, and 3D stage previews.",
    whatToDo: "Select up to 4 models, read sample-imbalance alerts, switch 3D stage previews, and export comparison PDF dossiers.",
    howToRead: "Compare median and Q1–Q3 bands rather than raw means so high-trim outliers don't distort cross-model positioning.",
    limitations: "Comparing high-volume Fiesta (6,508 rows) against tail segments like Streetka (2 rows) carries sample-imbalance caveats.",
  },
  {
    id: "market",
    title: "6. Enterprise Market Intelligence Terminal",
    route: "/market",
    category: "Research & Governance",
    purpose: "Cross-filter the synthetic demonstration catalog (1,800 generated profiles) by model, fuel, transmission, engine size, year, price, mileage, and MPG with dynamic charts and tabular drilldown.",
    whatToDo: "Apply sidebar/filter chips, click chart bars/points to isolate segments, sort listings, and export filtered CSV, Markdown, or Market PDF.",
    howToRead: "Box plots show median vs IQR dispersion; scatterplots cap deterministically at 1,200 sampled points for smooth responsiveness.",
    limitations: "Cross-sectional listing composition reflects dataset snapshot share, not dealership days-on-lot or customer sales velocity.",
  },
  {
    id: "statistics",
    title: "7. Pricing & Statistical Drivers (Econometrics)",
    route: "/statistics",
    category: "Research & Governance",
    purpose: "Examine fixed whole-snapshot within-specification regression slopes (-5.46% per +10k odo units) and matched adjacent-year shifts (+10.04%).",
    whatToDo: "Review cluster-robust confidence intervals, matched cohort transition heatmaps/tables, and correlation matrices.",
    howToRead: "All slopes adjust within exact (model, year, fuel, transmission, engine) groups to isolate observational specification differences.",
    limitations: "Trim grade, physical damage, and service history are absent in source data; slopes are non-causal associations, not depreciation curves.",
  },
  {
    id: "estimator",
    title: "8. Price Estimator & What-If Sensitivity Studio",
    route: "/estimator",
    category: "Pricing & Valuation",
    purpose: "Generate HistGradientBoosting asking-price predictions alongside ±1,738.56 OOF error bands, peer spreads, and mileage sensitivity curves.",
    whatToDo: "Select a model (auto-hydrating a real observed combination), adjust specs or simulate what-if mileage curves, and download Valuation PDF.",
    howToRead: "Unsupported dataset combinations immediately clear stale numbers and prompt one-click restoration to valid observed specifications.",
    limitations: "Prediction band equals the 90th-percentile absolute training OOF error (holdout coverage evaluated separately at 90.04%), not a conformal guarantee.",
  },
  {
    id: "deal-analyzer",
    title: "9. Comparable Vehicle Deal Analyzer & Holdout Queue",
    route: "/deal-analyzer",
    category: "Pricing & Valuation",
    purpose: "Screen asking prices strictly against training-split 6-feature peers (enforcing n >= 30 minimum comparables) and triage 3,563 holdout records.",
    whatToDo: "Evaluate a synthetic demo case or custom specs against permitted k>=30 peer cohorts, filter Extreme >+20% / ML Divergence queues, and export Benchmark PDF.",
    howToRead: "Listings outside Q1–Q3 or deviating >+20% trigger human verification of trim/condition — never blind automated repricing.",
    limitations: "Roughly 41.7% of holdout listings abstain honestly (`Insufficient comparables`) when exact 6-key training peers fall below 30.",
  },
  {
    id: "lab",
    title: "10. Model Validation & Risk Diagnostics Lab",
    route: "/lab",
    category: "Research & Governance",
    purpose: "Benchmark HistGradientBoosting vs Ridge & Linear baselines across 5-fold CV and holdout MAE/R² plus price-band & segment risk matrices.",
    whatToDo: "Toggle Validation vs Risk Diagnostics tabs to locate high-error price brackets (e.g., 20–30k+ vehicles) and sparse low-support segments.",
    howToRead: "Permutation importance ranks key split predictors; bias & P90 error metrics identify where human specialist appraisal is mandatory.",
    limitations: "R² (0.9430) measures explained variance in historical asking prices, not guaranteed % accuracy on arbitrary custom appraisals.",
  },
  {
    id: "fleet",
    title: "11. Fleet Batch Valuation & Escalation Triage",
    route: "/fleet",
    category: "Pricing & Valuation",
    purpose: "Batch score up to 200 fleet vehicles from CSV, classify into HIGH_ESCALATE / MEDIUM_CHECK / ABSTAIN_SPARSE / REJECTED_INPUT, and export packets.",
    whatToDo: "Download CSV template, upload multi-unit schedule, filter Priority Queue badges, inspect individual row divergence, and download Fleet PDF/CSV.",
    howToRead: "Invalid/unsupported rows isolate cleanly as REJECTED_INPUT without failing valid vehicles in the same fleet batch.",
    limitations: "Historical estimates exclude trim level, accident history, and fleet lease contract terms.",
  },
  {
    id: "findings",
    title: "12. Ten Key Executive Findings (F01–F10) & Ford India Appendix",
    route: "/findings",
    category: "Research & Governance",
    purpose: "Consolidated evidence register covering concentration, cohort coverage, within-spec slopes, ML error lift, and corporate context.",
    whatToDo: "Filter by theme (`Portfolio`, `Slopes`, `ML & India`) or download the Executive Findings PDF brief for leadership meetings.",
    howToRead: "Every card connects Question -> Empirical Evidence -> Recommended Action -> Explicit Limitation.",
    limitations: "Ford India corporate strategy appendix (Sept 2021) is kept strictly separated from UK market numeric pricing models.",
  },
  {
    id: "bi-reports",
    title: "13. Independent Power BI Presentation Portal",
    route: "/bi-reports",
    category: "Exports & BI",
    purpose: "Browse all 10 verified desktop exports of the frozen independent Power BI Semantic Model & Command Center.",
    whatToDo: "Select pages 1–10 in the interactive presentation switcher and review audience objectives & DAX measures reconciled to FastAPI.",
    howToRead: "Power BI houses offline semantic DAX summaries cleanly separate from live FastAPI Scikit-Learn scoring.",
    limitations: "Power BI PBIX/PBIP artifacts are frozen deliverables; online service link requires authorized user workspace publication.",
  },
  {
    id: "governance",
    title: "14. Data Governance, Cleaning Audit & 3D Asset Ledger",
    route: "/governance",
    category: "Research & Governance",
    purpose: "Inspect SHA-256 source checksum, row deduplication log (17,966 raw -> 17,811 clean), unit disclosures, and the 23-model GLB licensing ledger.",
    whatToDo: "Switch across 3D Registry, Data Dictionary, and Photography/GLB Sync tabs for full audit compliance.",
    howToRead: "Explains currency/mileage source caveats, zero-engine-size retention (51 rows), and CC0 / CC BY 4.0 license attributions.",
    limitations: "Source dataset lacks explicit GBP/mile documentation headers; units require confirmation in external provenance metadata.",
  },
  {
    id: "exports",
    title: "15. PDF, CSV & Markdown Decision Exports",
    route: "/deal-analyzer",
    category: "Exports & BI",
    purpose: "Seven boardroom PDF report types (`market_overview`, `vehicle_valuation`, `vehicle_comparison`, `benchmark_deal`, `executive_findings`, `model_evaluation`, `fleet_batch`) plus CSV/MD exports.",
    whatToDo: "Export PDFs directly from Market, Compare, Estimator, Deal Analyzer, Lab, Findings, and Fleet modules once active specifications pass validation.",
    howToRead: "Every PDF verifies strict numerical parity against backend endpoints and abstains transparently when peer n < 30.",
    limitations: "PDF export buttons are automatically locked when active Valuation or Deal Analyzer specifications are unsupported or invalid.",
  },
];

export function ModuleGuideModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<"All" | ModuleGuideEntry["category"]>("All");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GUIDE_ENTRIES.filter((item) => {
      if (cat !== "All" && item.category !== cat) return false;
      if (!q) return true;
      return `${item.title} ${item.purpose} ${item.whatToDo} ${item.limitations}`.toLowerCase().includes(q);
    });
  }, [query, cat]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="How to Use Ford Intelligence Module Guide"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-sm sm:p-6"
    >
      <div className="flex max-h-[88dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#DBE3EC] bg-white shadow-2xl dark:border-[#1E3A56] dark:bg-[#0B1D2E]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DBE3EC] bg-[#F8FAFC] px-5 py-3.5 dark:border-[#1E3A56] dark:bg-[#07111D]">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#087E8B] text-white">
              <BookOpen className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#0B2135] dark:text-white">
                How to Use Ford Intelligence &mdash; Complete 15-Capability Field Guide
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Business purpose, workflow walkthrough (#9840 worked case), interpretation rules, and limitations
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Module Guide"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-[#132D46]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search & Quick Worked Workflow Banner */}
        <div className="space-y-2.5 border-b border-[#DBE3EC] px-5 py-3 dark:border-[#1E3A56]">
          <div className="rounded-xl border border-[#087E8B]/25 bg-[#087E8B]/5 px-3.5 py-2.5 text-xs text-[#0B2135] dark:bg-[#087E8B]/10 dark:text-slate-100">
            <p className="flex items-center gap-1.5 font-semibold text-[#087E8B] dark:text-[#4DD4E2]">
              <Sparkles className="h-3.5 w-3.5" /> Recommended End-to-End Analyst Workflow (2 Minutes):
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              1) Inspect vehicle geometry &amp; specs in <strong>Showroom</strong> &rarr; 2) Check macro dispersion in <strong>Market</strong> &rarr;
              3) Simulate specification changes in <strong>Price Estimator</strong> &rarr; 4) Screen asking price vs <strong>n &ge; 30 exact peers</strong> in{" "}
              <strong>Deal Analyzer</strong> (e.g. Fiesta Listing #9840 at 16,495 vs median 11,999, +37.47%) &rarr; 5) Export board-ready PDF / CSV packets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[210px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search modules, workflows, PDF reports, caveats..."
                className="w-full rounded-lg border border-[#DBE3EC] bg-white py-1.5 pl-8 pr-3 text-xs text-[#0B2135] focus:border-[#087E8B] focus:outline-none dark:border-[#1E3A56] dark:bg-[#07111D] dark:text-white"
              />
            </div>
            {(["All", "Showroom & 3D", "Pricing & Valuation", "Research & Governance", "Exports & BI"] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCat(c)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  cat === c
                    ? "bg-[#087E8B] text-white"
                    : "border border-[#DBE3EC] bg-white text-slate-600 hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#07111D] dark:text-slate-300"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Cards */}
        <div className="grid flex-1 gap-3 overflow-y-auto p-5 md:grid-cols-2">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-xl border border-[#DBE3EC] bg-[#FAFBFD] p-4 text-xs dark:border-[#1E3A56] dark:bg-[#0A192A]"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-[#0B2135] dark:text-white">{item.title}</h3>
                  <span className="shrink-0 rounded bg-[#087E8B]/10 px-2 py-0.5 text-[10px] font-semibold text-[#087E8B] dark:text-[#4DD4E2]">
                    {item.category}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  <strong>Purpose:</strong> {item.purpose}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  <strong>What to do:</strong> {item.whatToDo}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  <strong>How to read:</strong> {item.howToRead}
                </p>
                <p className="text-[11px] text-amber-800 dark:text-amber-300">
                  <strong>Limitation:</strong> {item.limitations}
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[#DBE3EC] pt-2 dark:border-[#1E3A56]">
                <Link
                  href={item.route}
                  onClick={onClose}
                  className="text-[11px] font-semibold text-[#087E8B] hover:underline dark:text-[#4DD4E2]"
                >
                  Open Module &rarr;
                </Link>
                {item.id === "exports" ? (
                  <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                    <FileDown className="h-3 w-3" /> 7 PDF Types + CSV/MD
                  </span>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DBE3EC] bg-[#F8FAFC] px-5 py-2.5 text-[11px] text-slate-500 dark:border-[#1E3A56] dark:bg-[#07111D] dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <HelpCircle className="h-3.5 w-3.5 text-[#087E8B]" /> Full reference also archived in <code>docs/MODULE_GUIDE.md</code>.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#087E8B] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[#066873]"
          >
            Done Reading
          </button>
        </div>
      </div>
    </div>
  );
}
