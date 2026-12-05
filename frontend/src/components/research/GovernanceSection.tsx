"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Award, CheckCircle2, Database, ExternalLink, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import type { QualityResponse, VehiclesCatalogResponse } from "@/lib/types";
import { fmtNum } from "@/lib/format";
import { AnalyticalBrief, Badge, Card, KpiCard, NoticeBanner, SectionHeader } from "@/components/ui/Primitives";
import { FordBrandEmblem } from "@/components/ui/FordBrandEmblem";
import { AUTHOR_PROFILE } from "@/lib/authorProfile";
import { GovernanceMediaSection } from "@/components/governance/GovernanceMediaSection";

const DATA_DICTIONARY = [
  { col: "listing_id", type: "Integer (Surrogate)", desc: "Sequential cleaned-row ID (1–17,811); NOT a VIN or physical vehicle identifier." },
  { col: "model", type: "Text (23 categories)", desc: "Ford model label trimmed on display (two raw Focus spellings collapsed; raw label preserved for ML)." },
  { col: "year", type: "Integer (1996–2020)", desc: "Manufacturing / model year; NOT sale date or listing publication timestamp." },
  { col: "price", type: "Positive Integer", desc: "Listed asking price (495–54,995); currency requires external source verification." },
  { col: "transmission", type: "Category (3)", desc: "Manual (15,383), Automatic (1,353), Semi-Auto (1,075)." },
  { col: "mileage", type: "Non-negative Integer", desc: "Recorded odometer reading (1–177,644); distance unit requires source confirmation." },
  { col: "fuelType", type: "Category (5)", desc: "Petrol (12,080), Diesel (5,706), Hybrid (22), Electric (2), Other (1)." },
  { col: "tax", type: "Integer", desc: "Recorded annual tax value (0–580); currency & period require source confirmation." },
  { col: "mpg", type: "Float", desc: "Recorded fuel efficiency (20.8–201.8); Imperial vs US gallon convention unverified." },
  { col: "engineSize", type: "Float", desc: "Engine displacement (0.0–5.0); 51 zero values retained and excluded from strict cohorts." },
];

type GovernanceTab = "registry" | "dictionary" | "media";

export function GovernanceSection({ embedded = false }: { embedded?: boolean }) {
  const [quality, setQuality] = useState<QualityResponse | null>(null);
  const [catalog, setCatalog] = useState<VehiclesCatalogResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<GovernanceTab>("registry");

  const loadGovernance = useCallback(() => {
    setError(null);
    Promise.all([api.quality(), api.vehicles()])
      .then(([q, c]) => {
        setQuality(q);
        setCatalog(c);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load governance registry."));
  }, []);

  useEffect(() => {
    loadGovernance();
  }, [loadGovernance]);

  if (error) {
    return (
      <NoticeBanner tone="red" title="Governance Registry Unavailable" onRetry={loadGovernance}>
        {error}
      </NoticeBanner>
    );
  }

  if (!quality || !catalog) {
    return <Card className="h-96 animate-pulse p-6" />;
  }

  return (
    <div className="space-y-5">
      {!embedded ? (
      <SectionHeader
        eyebrow="Audit Trail, Units, Licensing & Methodology"
        title="Data Governance, Methodology & 3D Asset Registry"
        description="Full transparency across dataset provenance, cleaning rules, SQL/ML assumptions, redistribution caveats, and the 23-model 3D asset licensing ledger."
        actions={
          <Badge tone="blue" className="gap-1.5 px-3 py-1.5 text-xs font-bold">
            <FordBrandEmblem size="xs" />
            <Award className="h-3.5 w-3.5" /> {AUTHOR_PROFILE.creditWithRole}
          </Badge>
        }
      />
      ) : (<p className="text-[13.5px] text-slate-600 dark:text-slate-300">Data cleaning audit, dictionary conventions, methodological boundaries, and 23-model asset license ledger.</p>)}

      {/* Quality Audit Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Raw Source Rows"
          value={fmtNum(quality.raw_rows)}
          subvalue={`Cleaned total: ${fmtNum(quality.clean_rows)}`}
          badge="Immutable CSV"
          tone="blue"
        />
        <KpiCard
          label="Rows Excluded"
          value={fmtNum(quality.exact_duplicates_removed + quality.invalid_year_rows_removed)}
          subvalue={`${quality.exact_duplicates_removed} duplicates · ${quality.invalid_year_rows_removed} invalid year (> ${quality.year_cutoff})`}
          tone="amber"
        />
        <KpiCard
          label="Zero Engine Records"
          value={fmtNum(quality.zero_engine_size_retained)}
          subvalue="Retained cleanly, excluded from strict benchmarking"
          tone="teal"
        />
        <KpiCard
          label="3D Asset Pipeline"
          value={`${catalog.registry_summary.final_accepted_models ?? 0} Final Accepted`}
          subvalue={`${catalog.registry_summary.linked_candidates_models ?? 16} linked · ${catalog.registry_summary.downloaded_raw_models ?? 0} raw · ${catalog.registry_summary.validated_glb_models ?? 0} validated (${catalog.registry_summary.conditional_glb_models ?? 0} conditional · ${catalog.registry_summary.rejected_glb_models ?? 0} clay-rejected)`}
          badge={`${catalog.registry_summary.local_glb_bundled ?? 0} / 23 Local GLBs`}
          tone="green"
        />
      </div>

      {/* Provenance & Integrity Disclosure Strip */}
      <NoticeBanner tone="info" title="Source Dataset Provenance & Cryptographic Hash">
        <div className="space-y-1">
          <p className="font-semibold text-[#0B2135] dark:text-white">
            Dataset Source: Aditya Desai — &ldquo;100,000 UK Used Car Data set&rdquo; (Ford subset, Kaggle; origin: UK automotive classifieds)
          </p>
          <p className="break-all font-mono text-[11px] text-[#0B2135] dark:text-slate-100">
            SHA-256: {quality.source_sha256}
          </p>
          <p>
            Historical asking-price dataset without transaction outcomes, sale timestamps, VINs, trim packages, or verified source currency/odometer units ({quality.missing_cells} missing cells across {fmtNum(quality.clean_rows)} clean rows; {quality.raw_model_labels} raw labels collapsed to {quality.display_model_labels} display models).
          </p>
        </div>
      </NoticeBanner>

      {/* Focused Governance Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#DBE3EC] pb-3 dark:border-[#1E3A56]">
        {(
          [
            { id: "registry", label: "23-Model 3D Asset Registry" },
            { id: "dictionary", label: "Data Dictionary & Unit Audit" },
            { id: "media", label: "Photography & GLB Sync Protocol" },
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

      {activeTab === "registry" ? (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DBE3EC] px-4 py-3 dark:border-[#1E3A56]">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0B2135] dark:text-white">
                <ShieldCheck className="h-4 w-4 text-[#087E8B]" /> 23-Model 3D Asset Provenance &amp; Licensing Ledger
              </h2>
              <p className="text-xs text-slate-500">
                Pipeline stages strictly separated:{" "}
                {catalog.registry_summary.linked_candidates_models ?? 16} linked CC BY 4.0 candidates ·{" "}
                {catalog.registry_summary.downloaded_raw_models ?? 0} raw downloaded ·{" "}
                {catalog.registry_summary.validated_glb_models ?? 0} schema-validated WebP/Meshopt GLBs ·{" "}
                {catalog.registry_summary.final_accepted_models ?? 0} final accepted ({catalog.registry_summary.conditional_glb_models ?? 0} conditional,{" "}
                {catalog.registry_summary.rejected_glb_models ?? 0} quality-rejected clay).
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="green">{catalog.registry_summary.final_accepted_models ?? 0} Final Accepted</Badge>
              <Badge tone="teal">{catalog.registry_summary.validated_glb_models ?? catalog.registry_summary.local_glb_bundled ?? 0} Validated GLBs</Badge>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F7FA] text-[10px] uppercase text-slate-500 dark:bg-[#0A1B2B]">
                <tr>
                  <th className="px-3.5 py-2">Model</th>
                  <th className="px-3.5 py-2 text-right">Rows</th>
                  <th className="px-3.5 py-2">Tier / Governance Status</th>
                  <th className="px-3.5 py-2">License &amp; Creator</th>
                  <th className="px-3.5 py-2">Remaining Blocker / Path</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E3A56]">
                {catalog.vehicles.map((v) => {
                  const a = v.asset;
                  const tier = a?.provenance_tier;
                  return (
                    <tr key={v.model} className="align-top hover:bg-slate-50 dark:hover:bg-[#132D46]">
                      <td className="px-3.5 py-2.5 font-semibold text-[#0B2135] dark:text-white">{v.model}</td>
                      <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">{fmtNum(v.listings)}</td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex flex-col items-start gap-1">
                          {tier === "tier_a_verified" ? (
                            <Badge tone="green">
                              <CheckCircle2 className="h-3 w-3" /> Tier-A Verified
                            </Badge>
                          ) : tier === "tier_b_requires_clearance" ? (
                            <Badge tone="amber">Tier-B Clearance Needed</Badge>
                          ) : tier === "quarantined_game_rip" ? (
                            <Badge tone="red">
                              <AlertTriangle className="h-3 w-3" /> Quarantined
                            </Badge>
                          ) : (
                            <Badge tone="neutral">Pending Acquisition</Badge>
                          )}
                          {a?.final_acceptance_status ? (
                            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              Gate: {a.final_acceptance_status}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">
                        <div className="font-medium text-[#0B2135] dark:text-slate-100">
                          {a?.license ?? "No Free Asset"}{" "}
                          {a?.creator ? <span className="font-normal text-slate-500">· {a.creator}</span> : null}
                        </div>
                        {a?.source_url ? (
                          <a
                            href={a.source_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-[#087E8B] hover:underline"
                          >
                            {a.generation || "Sketchfab Reference"} <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        ) : null}
                      </td>
                      <td className="max-w-md px-3.5 py-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                        {a?.remaining_blocker ?? a?.provenance_note ?? a?.known_limitations ?? "—"}
                        {a?.acquisition_cost_estimate ? (
                          <span className="mt-0.5 block font-mono text-[10px] text-slate-400">
                            Path: {a.acquisition_cost_estimate}
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : activeTab === "dictionary" ? (
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="overflow-hidden lg:col-span-8">
            <div className="border-b border-[#DBE3EC] px-4 py-3 dark:border-[#1E3A56]">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0B2135] dark:text-white">
                <Database className="h-4 w-4 text-[#087E8B]" /> Cleaned Dataset Schema &amp; Unit Audit (10 Columns)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F7FA] text-[10px] uppercase text-slate-500 dark:bg-[#0A1B2B]">
                  <tr>
                    <th className="px-4 py-2">Column</th>
                    <th className="px-4 py-2">Type</th>
                    <th className="px-4 py-2">Definition &amp; Governance Rule</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E3A56]">
                  {DATA_DICTIONARY.map((row) => (
                    <tr key={row.col}>
                      <td className="px-4 py-2 font-mono font-semibold text-[#087E8B]">{row.col}</td>
                      <td className="px-4 py-2 text-slate-500">{row.type}</td>
                      <td className="px-4 py-2 text-slate-600 dark:text-slate-300">{row.desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="space-y-3 p-5 lg:col-span-4">
            <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
              Methodological &amp; Unit Guardrails
            </h2>
            <ul className="list-disc space-y-2 pl-4 text-xs text-slate-600 dark:text-slate-300">
              <li>
                <strong>No Assumed Currency or Distance Units:</strong> Source `price`, `tax`, `mileage`, and `mpg` are preserved strictly in raw numeric source units until supplier metadata is verified.
              </li>
              <li>
                <strong>No Sale-Date Longitudinal Claim:</strong> `year` represents model manufacturing year, not transaction date; cross-sectional curves are not calendar depreciation.
              </li>
              <li>
                <strong>Zero-Engine Separation:</strong> All {quality.zero_engine_size_retained} `engineSize=0` records remain inspectable in Market Analytics while excluded from strict cohort benchmarking.
              </li>
              <li>
                <strong>Independent Power BI Portal:</strong> Frozen `.pbix` / `.pbip` deliverables under `Ford_Pricing_Intelligence_Decision_System_20261127` remain unaltered.
              </li>
            </ul>
          </Card>
        </div>
      ) : (
        <GovernanceMediaSection registrySummary={catalog.registry_summary} />
      )}

      <NoticeBanner tone="amber" title="External Review Status">
        This system reflects internal cross-validation and held-out benchmark audits. External review by 3–5 independent pricing professionals and end-users is pending (`0` third-party reviews logged).
      </NoticeBanner>

      <AnalyticalBrief
        question="Can analysts and auditors verify dataset lineage, unit caveats, exclusions, and 3D asset licensing across all 23 vehicles?"
        evidence={`Raw SHA-256 fingerprint verified across 17,966 raw -> 17,811 cleaned rows (154 duplicates removed, 1 invalid year 2060 dropped, 51 zero-engine records excluded from strict cohorts).`}
        decision="Satisfies audit traceability across source cleaning rules, CC BY 4.0 / CC0 3D asset permissions, and disclosed photogrammetry scans."
        limitation="Source CSV omits explicit currency symbols, odometer unit labels, sale timestamps, VINs, and vehicle condition scores."
        nextAction="Click Governance Tabs above to audit individual model licenses or open the in-app Module Guide for end-to-end documentation."
      />
    </div>
  );
}
