"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, ShieldAlert } from "lucide-react";
import { EChart } from "@/components/charts/EChart";
import { Badge, Card } from "@/components/ui/Primitives";
import { fmtNum } from "@/lib/format";
import type { BatchPredictResponse } from "@/lib/types";

interface FleetQueueVisualizerProps {
  batchResult: BatchPredictResponse;
  selectedRow: BatchPredictResponse["rows"][number] | null;
  onClearSelected: () => void;
}

export function FleetQueueVisualizer({
  batchResult,
  selectedRow,
  onClearSelected,
}: FleetQueueVisualizerProps) {
  const pq = batchResult.summary.priority_queue_summary ?? {};
  const highN = pq.HIGH_ESCALATE ?? batchResult.summary.classification_counts["Above cohort Q3"] ?? 0;
  const medN = pq.MEDIUM_CHECK ?? 0;
  const lowN = pq.LOW_IN_BAND ?? batchResult.summary.classification_counts["Within cohort IQR"] ?? 0;
  const sparseN =
    pq.ABSTAIN_SPARSE ?? batchResult.summary.classification_counts["Insufficient comparables"] ?? 0;
  const errN = pq.REJECTED_INPUT ?? batchResult.summary.error_rows ?? 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="p-4 lg:col-span-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                Fleet Triage Queue Breakdown
              </h3>
              <p className="text-[11px] text-slate-500">
                Unit count across deterministic escalation &amp; abstention policies
              </p>
            </div>
            <Badge tone={highN > 0 ? "amber" : "teal"}>{fmtNum(batchResult.summary.total)} Total</Badge>
          </div>
          <EChart
            height={190}
            ariaLabel="Fleet priority queue breakdown bar chart"
            option={{
              tooltip: { trigger: "axis" },
              grid: { left: 108, right: 24, top: 10, bottom: 24 },
              xAxis: { type: "value" },
              yAxis: {
                type: "category",
                data: ["Rejected Input", "Abstain Sparse", "Low In-Band", "Medium Check", "High Escalate"],
              },
              series: [
                {
                  type: "bar",
                  barWidth: 16,
                  data: [
                    { value: errN, itemStyle: { color: "#64748B" } },
                    { value: sparseN, itemStyle: { color: "#94A3B8" } },
                    { value: lowN, itemStyle: { color: "#047857" } },
                    { value: medN, itemStyle: { color: "#D97706" } },
                    { value: highN, itemStyle: { color: "#DC2626" } },
                  ],
                  label: { show: true, position: "right", fontSize: 10 },
                },
              ],
            }}
          />
        </Card>

        <Card className="flex flex-col justify-between p-4 lg:col-span-6">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[#0B2135] dark:text-white">
              <ShieldAlert className="h-4 w-4 text-[#087E8B]" /> Deterministic Escalation Policy
            </h3>
            <ul className="mt-2.5 space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <li className="flex items-start justify-between gap-2 rounded-lg bg-rose-50/70 px-3 py-1.5 dark:bg-rose-950/20">
                <span>
                  <strong className="text-rose-700 dark:text-rose-300">HIGH_ESCALATE:</strong> Asking exceeds peer Q3 or deviates &gt;20% / ±2,500 vs ML.
                </span>
                <strong className="shrink-0 tabular-nums">{highN}</strong>
              </li>
              <li className="flex items-start justify-between gap-2 rounded-lg bg-amber-50/70 px-3 py-1.5 dark:bg-amber-950/20">
                <span>
                  <strong className="text-amber-700 dark:text-amber-300">MEDIUM_CHECK:</strong> Below peer Q1 or minor specification dispersion anomaly.
                </span>
                <strong className="shrink-0 tabular-nums">{medN}</strong>
              </li>
              <li className="flex items-start justify-between gap-2 rounded-lg bg-slate-100/80 px-3 py-1.5 dark:bg-[#0A1B2B]">
                <span>
                  <strong className="text-slate-700 dark:text-slate-200">ABSTAIN_SPARSE:</strong> Strict comparables &lt; 30 or engineSize=0 (no auto-benchmark).
                </span>
                <strong className="shrink-0 tabular-nums">{sparseN}</strong>
              </li>
            </ul>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Click any scored table row below to inspect its comparable benchmarks or hand off to Deal Analyzer.
          </p>
        </Card>
      </div>

      {selectedRow && selectedRow.status === "ok" ? (
        <Card className="border-[#087E8B]/40 bg-[#087E8B]/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-[#0B2135] dark:text-white">
                Inspecting Row {String(selectedRow.row_id)} · {selectedRow.year} Ford {selectedRow.model} (
                {selectedRow.transmission} {selectedRow.fuelType})
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                Asking:{" "}
                <strong>
                  {selectedRow.asking_price != null ? fmtNum(selectedRow.asking_price) : "Not supplied"}
                </strong>{" "}
                · ML Forecast:{" "}
                <strong>{fmtNum(selectedRow.predicted_price, 2)}</strong> · Cohort Median:{" "}
                <strong>
                  {selectedRow.benchmark_median != null
                    ? `${fmtNum(selectedRow.benchmark_median)} (${selectedRow.diff_pct !== null && selectedRow.diff_pct !== undefined && selectedRow.diff_pct > 0 ? "+" : ""}${selectedRow.diff_pct}%)`
                    : "Abstained"}
                </strong>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {selectedRow.model ? (
                <Link
                  href={`/deal-analyzer?model=${encodeURIComponent(selectedRow.model)}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#087E8B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066873]"
                >
                  Open {selectedRow.model} in Deal Analyzer <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : null}
              <button
                type="button"
                onClick={onClearSelected}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-white dark:border-slate-700 dark:text-slate-300"
              >
                Close
              </button>
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
