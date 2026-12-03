"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, ShieldAlert } from "lucide-react";
import type { DependentSpecOptions, ValuationMachineStatus, ValuationPrecheck } from "@/lib/valuationState";

export function SpecStatusStrip({
  status,
  model,
  isDirty,
  errorMsg,
  dependentOptions,
  precheck,
  onSelectYear,
  onApplySuggested,
  compact = false,
}: {
  status: ValuationMachineStatus;
  model: string;
  isDirty: boolean;
  errorMsg: string | null;
  dependentOptions: DependentSpecOptions;
  precheck: ValuationPrecheck;
  onSelectYear?: (year: number) => void;
  onApplySuggested?: () => void;
  compact?: boolean;
}) {
  const years = dependentOptions.years;
  const yearCoverage =
    years.length === 0
      ? null
      : years.length === 1
      ? `${years[0]} only`
      : years.length <= 6
      ? years.join(", ")
      : `${years[0]}–${years[years.length - 1]}`;

  return (
    <div className="space-y-2">
      {/* Dataset year guidance for constrained/sparse models */}
      {yearCoverage && onSelectYear ? (
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] dark:border-[#1E3A56] dark:bg-[#0A1B2B]">
          <span className="font-semibold text-slate-500 dark:text-slate-400">
            Observed {model} years:
          </span>
          {years.length <= 7 ? (
            years.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => onSelectYear(yr)}
                className="rounded border border-[#DBE3EC] bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0B2135] transition hover:border-[#087E8B] hover:text-[#087E8B] dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-200"
              >
                {yr}
              </button>
            ))
          ) : (
            <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
              {yearCoverage} ({years.length} model years)
            </span>
          )}
        </div>
      ) : null}

      {/* State status bar */}
      {status === "loading" || status === "validating" ? (
        <div className="flex items-center gap-2 rounded-lg border border-[#087E8B]/25 bg-[#087E8B]/5 px-3 py-2 text-[11px] text-[#087E8B] dark:text-[#4DD4E2]">
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
          <span>
            {status === "validating"
              ? `Loading observed dataset profile for Ford ${model}...`
              : `Validating specification & running ML + comparable cohort check...`}
          </span>
        </div>
      ) : null}

      {status === "unsupported" || status === "error" || !precheck.valid ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-300 bg-rose-50/90 p-2.5 text-xs text-rose-950 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="font-semibold">
                {status === "error" ? "Valuation Request Failed" : "Unsupported Specification Combination"}
              </p>
              <p className="leading-relaxed text-[11px]">
                {errorMsg ?? precheck.reason ?? "This specification is not supported in cleaned historical data."}
              </p>
              {onApplySuggested && (precheck.suggestedSpec || dependentOptions.years.length > 0) ? (
                <button
                  type="button"
                  onClick={onApplySuggested}
                  className="inline-flex items-center gap-1.5 rounded-md bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-rose-800 dark:bg-rose-600 dark:hover:bg-rose-500"
                >
                  <RefreshCw className="h-3 w-3" />
                  Load Suggested Valid {model} Spec
                  {precheck.suggestedSpec
                    ? ` (${precheck.suggestedSpec.year} ${precheck.suggestedSpec.fuelType} ${precheck.suggestedSpec.transmission})`
                    : ""}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {status === "sparse" && precheck.valid && !compact ? (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50/80 px-3 py-2 text-[11px] text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>
            Sparse segment (&lt;30 exact peers or zero engine size): strict 6-feature benchmark abstains cleanly; interpret ML estimates cautiously.
          </span>
        </div>
      ) : null}

      {isDirty && precheck.valid && (status === "success" || status === "sparse") ? (
        <div className="flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-1.5 text-[11px] text-sky-900 dark:border-sky-800/60 dark:bg-sky-950/30 dark:text-sky-200">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-sky-600" />
          <span>
            Inputs updated since last run &mdash; prior output marked stale until re-evaluated.
          </span>
        </div>
      ) : null}
    </div>
  );
}
