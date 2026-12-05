"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Download, FileSpreadsheet, ShieldAlert, Sparkles, Upload } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import type { BatchPredictResponse } from "@/lib/types";
import { fmtNum } from "@/lib/format";
import { AnalyticalBrief, Badge, Card, KpiCard, NoticeBanner, SectionHeader } from "@/components/ui/Primitives";
import { EChart } from "@/components/charts/EChart";
import { FleetQueueVisualizer } from "@/components/fleet/FleetQueueVisualizer";

const SAMPLE_BATCH_FLEET: Array<Record<string, unknown>> = [
  { row_id: "FLT-01", model: "Fiesta", year: 2018, transmission: "Manual", mileage: 7675, fuelType: "Petrol", tax: 145, mpg: 55.4, engineSize: 1.0, asking_price: 16495 },
  { row_id: "FLT-02", model: "Focus", year: 2019, transmission: "Manual", mileage: 15000, fuelType: "Petrol", tax: 145, mpg: 57.7, engineSize: 1.0, asking_price: 15995 },
  { row_id: "FLT-03", model: "Kuga", year: 2018, transmission: "Automatic", mileage: 24000, fuelType: "Diesel", tax: 145, mpg: 54.3, engineSize: 2.0, asking_price: 18500 },
  { row_id: "FLT-04", model: "Mustang", year: 2019, transmission: "Manual", mileage: 6500, fuelType: "Petrol", tax: 145, mpg: 22.8, engineSize: 5.0, asking_price: 36500 },
  { row_id: "FLT-05", model: "Fiesta", year: 2060, transmission: "Manual", mileage: 12000, fuelType: "Petrol", tax: 145, mpg: 55.4, engineSize: 1.0, asking_price: 11000 },
];

const CSV_TEMPLATE = [
  "row_id,model,year,transmission,mileage,fuelType,tax,mpg,engineSize,asking_price",
  "FLT-01,Fiesta,2018,Manual,7675,Petrol,145,55.4,1.0,16495",
  "FLT-02,Focus,2019,Manual,15000,Petrol,145,57.7,1.0,15995",
  "FLT-03,Kuga,2018,Automatic,24000,Diesel,145,54.3,2.0,18500",
].join("\n");

function parseBatchCsv(text: string): Array<Record<string, unknown>> {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim());
  return lines.slice(1, 201).map((line, i) => {
    const vals = line.split(",").map((v) => v.trim());
    const obj: Record<string, unknown> = { row_id: `CSV-${i + 1}` };
    headers.forEach((h, idx) => {
      if (vals[idx] !== undefined && vals[idx] !== "") obj[h] = vals[idx];
    });
    return obj;
  });
}

type PriorityFilter = "ALL" | "HIGH_ESCALATE" | "MEDIUM_CHECK" | "ABSTAIN_SPARSE" | "LOW_IN_BAND" | "REJECTED_INPUT";

export function FleetSection({ embedded = false }: { embedded?: boolean }) {
  const [batchResult, setBatchResult] = useState<BatchPredictResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("ALL");
  const [selectedRow, setSelectedRow] = useState<BatchPredictResponse["rows"][number] | null>(null);

  const runBatchScore = async (items: Array<Record<string, unknown>>) => {
    if (!items.length) {
      setError("No valid CSV rows found. Include header: model,year,transmission,mileage,fuelType,tax,mpg,engineSize,asking_price");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.predictBatch(items);
      setBatchResult(res);
      setPriorityFilter("ALL");
    } catch (err) {
      setBatchResult(null);
      setError(err instanceof ApiError ? err.message : "Fleet batch valuation failed.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runBatchScore(SAMPLE_BATCH_FLEET);
  }, []);

  const downloadTemplate = () => {
    const blob = new Blob([CSV_TEMPLATE], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ford-fleet-input-template.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const downloadScoredCsv = () => {
    if (!batchResult) return;
    const cols = [
      "row_id",
      "status",
      "action_priority",
      "model",
      "year",
      "transmission",
      "fuelType",
      "mileage",
      "engineSize",
      "asking_price",
      "predicted_price",
      "heuristic_lower",
      "heuristic_upper",
      "comparable_count",
      "benchmark_median",
      "diff_pct",
      "ml_vs_cohort_diff",
      "classification",
      "evidence_warning",
      "error",
    ] as const;
    const csvLines = [
      cols.join(","),
      ...batchResult.rows.map((r) => cols.map((c) => JSON.stringify(r[c] ?? "")).join(",")),
    ];
    const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ford-fleet-valuation-scored.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const filteredRows = useMemo(() => {
    if (!batchResult) return [];
    const rows =
      priorityFilter === "ALL"
        ? batchResult.rows
        : batchResult.rows.filter((r) => r.action_priority === priorityFilter);
    const rank: Record<string, number> = {
      HIGH_ESCALATE: 0,
      REJECTED_INPUT: 1,
      MEDIUM_CHECK: 2,
      ABSTAIN_SPARSE: 3,
      LOW_IN_BAND: 4,
    };
    return [...rows].sort(
      (a, b) => (rank[a.action_priority ?? "LOW_IN_BAND"] ?? 9) - (rank[b.action_priority ?? "LOW_IN_BAND"] ?? 9)
    );
  }, [batchResult, priorityFilter]);

  const validScored = useMemo(
    () => (batchResult?.rows ?? []).filter((r) => r.status === "ok" && r.predicted_price != null),
    [batchResult]
  );

  const pq = batchResult?.summary.priority_queue_summary ?? {};

  return (
    <div className="space-y-6">
      {!embedded ? (
      <SectionHeader
        eyebrow="4. Fleet & Research Intelligence"
        title="Fleet Pricing & Batch Valuation Studio"
        description="Score up to 200 fleet units simultaneously with schema validation, Histogram Gradient Boosting historical asking-price forecasts, strict 6-key comparable screening, prioritized anomaly routing, and CSV/PDF exports."
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={downloadTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2135] hover:border-[#087E8B] dark:border-[#1E3A56] dark:bg-[#0D2236] dark:text-white"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#3478AD]" /> CSV Template
            </button>
            <button
              type="button"
              onClick={() => runBatchScore(SAMPLE_BATCH_FLEET)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2135] hover:border-[#087E8B] dark:border-[#1E3A56] dark:bg-[#0D2236] dark:text-white"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#087E8B]" /> Load 5-Row Sample Fleet
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0B2135] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#143452] dark:bg-[#087E8B]">
              <Upload className="h-3.5 w-3.5" /> Upload Fleet CSV
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const txt = await file.text();
                  await runBatchScore(parseBatchCsv(txt));
                }}
              />
            </label>
            {batchResult ? (
              <>
                <button
                  type="button"
                  onClick={downloadScoredCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#087E8B] bg-white px-3 py-1.5 text-xs font-semibold text-[#087E8B] hover:bg-[#087E8B]/5 dark:bg-[#0D2236] dark:text-[#22B8C9]"
                >
                  <Download className="h-3.5 w-3.5" /> Scored CSV
                </button>
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={async () => {
                    setExportingPdf(true);
                    setError(null);
                    try {
                      await api.exportPdf({
                        report_type: "fleet_batch",
                        batch_summary: batchResult.summary as unknown as Record<string, unknown>,
                        batch_rows: batchResult.rows as unknown as Array<Record<string, unknown>>,
                      });
                    } catch (err) {
                      setError(err instanceof ApiError || err instanceof Error ? err.message : "Fleet PDF export failed.");
                    } finally {
                      setExportingPdf(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066772]"
                >
                  <Download className="h-3.5 w-3.5" /> {exportingPdf ? "Generating..." : "Fleet PDF Report"}
                </button>
              </>
            ) : null}
          </div>
        }
      />
      ) : (<div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-[13.5px] text-slate-600 dark:text-slate-300">Batch-score up to 200 fleet units against ML forecasts and strict comparable thresholds.</p>
      <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={downloadTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2135] hover:border-[#087E8B] dark:border-[#1E3A56] dark:bg-[#0D2236] dark:text-white"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#3478AD]" /> CSV Template
            </button>
            <button
              type="button"
              onClick={() => runBatchScore(SAMPLE_BATCH_FLEET)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2135] hover:border-[#087E8B] dark:border-[#1E3A56] dark:bg-[#0D2236] dark:text-white"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#087E8B]" /> Load 5-Row Sample Fleet
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#0B2135] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#143452] dark:bg-[#087E8B]">
              <Upload className="h-3.5 w-3.5" /> Upload Fleet CSV
              <input
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const txt = await file.text();
                  await runBatchScore(parseBatchCsv(txt));
                }}
              />
            </label>
            {batchResult ? (
              <>
                <button
                  type="button"
                  onClick={downloadScoredCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#087E8B] bg-white px-3 py-1.5 text-xs font-semibold text-[#087E8B] hover:bg-[#087E8B]/5 dark:bg-[#0D2236] dark:text-[#22B8C9]"
                >
                  <Download className="h-3.5 w-3.5" /> Scored CSV
                </button>
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={async () => {
                    setExportingPdf(true);
                    setError(null);
                    try {
                      await api.exportPdf({
                        report_type: "fleet_batch",
                        batch_summary: batchResult.summary as unknown as Record<string, unknown>,
                        batch_rows: batchResult.rows as unknown as Array<Record<string, unknown>>,
                      });
                    } catch (err) {
                      setError(err instanceof ApiError || err instanceof Error ? err.message : "Fleet PDF export failed.");
                    } finally {
                      setExportingPdf(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066772]"
                >
                  <Download className="h-3.5 w-3.5" /> {exportingPdf ? "Generating..." : "Fleet PDF Report"}
                </button>
              </>
            ) : null}
          </div>
    </div>)}

      <NoticeBanner tone="amber" title="Historical Dataset Estimates — NOT Live Fleet Market Values">
        <span className="inline-flex items-center gap-1">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          Outputs estimate conditional historical dataset asking prices (1996–2020 vehicle model years; listing dates absent, unverified source currency and odometer units). Do NOT present batch ML estimates as current wholesale remarketing, auction, or residual trade-in quotes.
        </span>
      </NoticeBanner>

      {error ? (
        <NoticeBanner tone="red" title="Fleet Batch Scoring Error">
          {error}
        </NoticeBanner>
      ) : null}

      {loading ? (
        <Card className="h-64 animate-pulse p-6" />
      ) : batchResult ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Submitted Fleet Units"
              value={fmtNum(batchResult.summary.total)}
              subvalue="CSV batch limit: 200 rows per run"
              tone="teal"
            />
            <KpiCard
              label="Valid Scored / Rejected"
              value={`${batchResult.summary.valid_rows} / ${batchResult.summary.error_rows}`}
              subvalue="Invalid specs isolated without aborting batch"
            />
            <KpiCard
              label="Strict Cohort Covered"
              value={fmtNum(batchResult.summary.eligible_benchmarks)}
              subvalue="Matched n>=30 training peers (6-key)"
              tone="blue"
            />
            <KpiCard
              label="High-Priority Escalations"
              value={fmtNum(pq.HIGH_ESCALATE ?? batchResult.summary.classification_counts["Above cohort Q3"] ?? 0)}
              subvalue="Gap >±20% or ML divergence >2,500"
              tone="amber"
            />
          </div>

          <FleetQueueVisualizer
            batchResult={batchResult}
            selectedRow={selectedRow}
            onClearSelected={() => setSelectedRow(null)}
          />

          {validScored.length > 0 ? (
            <Card className="p-5">
              <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                Fleet Unit Asking Price vs. Historical ML Forecast &amp; Cohort Median
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Highlights unit-level deviations requiring specification or trim investigation before fleet pricing actions
              </p>
              <EChart
                height={260}
                ariaLabel="Fleet batch comparison chart"
                option={{
                  tooltip: { trigger: "axis" },
                  legend: { top: 0 },
                  grid: { left: 60, right: 20, top: 32, bottom: 28 },
                  xAxis: {
                    type: "category",
                    data: validScored.map((r) => `${r.row_id} (${r.model})`),
                  },
                  yAxis: { type: "value", name: "Dataset Units" },
                  series: [
                    {
                      name: "Submitted Asking",
                      type: "bar",
                      data: validScored.map((r) => r.asking_price ?? null),
                      itemStyle: { color: "#0B2135" },
                    },
                    {
                      name: "ML Historical Forecast",
                      type: "bar",
                      data: validScored.map((r) => r.predicted_price ?? null),
                      itemStyle: { color: "#087E8B" },
                    },
                    {
                      name: "Strict Cohort Median",
                      type: "bar",
                      data: validScored.map((r) => r.benchmark_median ?? null),
                      itemStyle: { color: "#3478AD" },
                    },
                  ],
                }}
              />
              <AnalyticalBrief
                question="Which fleet vehicles diverge furthest from historical model expectations and strict peer benchmarks?"
                evidence={`Compare submitted asking price against HistGradientBoosting historical expectation and training-only 6-key peer medians across ${validScored.length} valid scored units.`}
                decision="Prioritize high-deviation units for manual trim, service-history, and physical condition verification before repricing."
                limitation="Dataset lacks VIN, trim grade, damage status, and confirmed listing timestamps (1996–2020 vehicle model years only); error band (±1,738.56) is the 90th pct absolute training OOF error with holdout coverage assessed separately (90.04%)."
                nextAction="Filter the review table below to HIGH_ESCALATE and ABSTAIN_SPARSE, then export the scored CSV or PDF report."
              />
            </Card>
          ) : null}

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DBE3EC] px-4 py-3 dark:border-[#1E3A56]">
              <div>
                <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                  Prioritized Fleet Review Queue
                </h2>
                <p className="text-[11px] text-slate-500">
                  Sorted by triage severity (`HIGH_ESCALATE` &amp; `REJECTED_INPUT` first)
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {(
                  [
                    { id: "ALL", label: `All (${batchResult.rows.length})` },
                    { id: "HIGH_ESCALATE", label: `Escalate (${pq.HIGH_ESCALATE ?? 0})` },
                    { id: "MEDIUM_CHECK", label: `Outside IQR (${pq.MEDIUM_CHECK ?? 0})` },
                    { id: "ABSTAIN_SPARSE", label: `Sparse Abstain (${pq.ABSTAIN_SPARSE ?? 0})` },
                    { id: "REJECTED_INPUT", label: `Rejected (${pq.REJECTED_INPUT ?? 0})` },
                    { id: "LOW_IN_BAND", label: `In Band (${pq.LOW_IN_BAND ?? 0})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPriorityFilter(f.id)}
                    className={`rounded-md px-2.5 py-1 font-semibold transition ${
                      priorityFilter === f.id
                        ? "bg-[#087E8B] text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-[#0A1B2B] dark:text-slate-300"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F7FA] text-[11px] uppercase text-slate-500 dark:bg-[#0A1B2B]">
                  <tr>
                    <th className="px-4 py-2.5">Row</th>
                    <th className="px-4 py-2.5">Vehicle</th>
                    <th className="px-4 py-2.5 text-right">Asking</th>
                    <th className="px-4 py-2.5 text-right">ML Forecast</th>
                    <th className="px-4 py-2.5 text-right">OOF Band</th>
                    <th className="px-4 py-2.5 text-right">Strict Cohort</th>
                    <th className="px-4 py-2.5">Priority &amp; Evidence Warnings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E3A56]">
                  {filteredRows.map((r) => (
                    <tr
                      key={String(r.row_id)}
                      onClick={() => setSelectedRow(r)}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-[#132D46]"
                    >
                      <td className="px-4 py-2 font-mono text-[11px]">{String(r.row_id)}</td>
                      <td className="px-4 py-2 font-medium whitespace-nowrap">
                        {r.year} {r.model} {r.engineSize ? `(${r.engineSize.toFixed(1)}L ${r.fuelType})` : ""}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        {r.asking_price != null ? fmtNum(r.asking_price) : "—"}
                      </td>
                      <td className="px-4 py-2 text-right font-semibold tabular-nums text-[#087E8B]">
                        {r.predicted_price != null ? fmtNum(r.predicted_price, 2) : "Rejected"}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-slate-500">
                        {r.heuristic_lower != null && r.heuristic_upper != null
                          ? `${fmtNum(r.heuristic_lower, 0)}–${fmtNum(r.heuristic_upper, 0)}`
                          : "—"}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums whitespace-nowrap">
                        {r.benchmark_median != null
                          ? `${fmtNum(r.benchmark_median)} (${r.diff_pct && r.diff_pct > 0 ? "+" : ""}${r.diff_pct}%)`
                          : r.status === "ok"
                            ? `Sparse (${r.comparable_count ?? 0})`
                            : "—"}
                      </td>
                      <td className="px-4 py-2">
                        {r.status === "error" ? (
                          <div className="space-y-1">
                            <Badge tone="red">
                              <AlertTriangle className="h-3 w-3" /> {r.error}
                            </Badge>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <div className="flex flex-wrap gap-1">
                              <Badge
                                tone={
                                  r.action_priority === "HIGH_ESCALATE"
                                    ? "red"
                                    : r.action_priority === "MEDIUM_CHECK"
                                      ? "amber"
                                      : r.action_priority === "LOW_IN_BAND"
                                        ? "green"
                                        : "neutral"
                                }
                              >
                                {r.action_priority ?? "SCORED"}
                              </Badge>
                              {r.classification ? <Badge tone="blue">{r.classification}</Badge> : null}
                            </div>
                            {r.evidence_warning ? (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">{r.evidence_warning}</p>
                            ) : null}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      ) : null}
    </div>
  );
}
