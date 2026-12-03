"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Cpu,
  Gauge,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  TrendingDown,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { fmtNum, modelToSlug } from "@/lib/format";
import type {
  CanonicalValuationResponse,
  MetadataResponse,
  VehicleAssetEntry,
  VehicleCatalogItem,
} from "@/lib/types";
import { Badge } from "@/components/ui/Primitives";
import { SpecStatusStrip } from "@/components/ui/SpecStatusStrip";
import { cn } from "@/lib/format";
import { useValuationController } from "@/lib/useDependentSpec";
import type { VehiclePredictionInput } from "@/lib/types";

interface CockpitFormState extends VehiclePredictionInput {
  asking_price: number;
}

export function AutomotiveCockpitDrawer({
  vehicle,
  asset,
  onClose,
}: {
  vehicle: VehicleCatalogItem;
  asset: VehicleAssetEntry | null;
  onClose: () => void;
}) {
  const [metadata, setMetadata] = useState<MetadataResponse | null>(null);
  const [loadedModel, setLoadedModel] = useState<string | null>(null);

  const [form, setForm] = useState<CockpitFormState>({
    model: vehicle.model,
    year: 2018,
    transmission: "Manual",
    fuelType: "Petrol",
    mileage: 18000,
    mpg: 55.4,
    tax: 145,
    engineSize: 1.0,
    asking_price: Math.round(vehicle.median_price || 12500),
  });

  const cockpitFetcher = useCallback(
    async (specs: CockpitFormState, signal: AbortSignal) =>
      api.evaluateValuation({ ...specs, reference_population: "train" }, signal),
    []
  );

  const {
    profile,
    status,
    result: valuation,
    errorMsg,
    isDirty,
    dependentOptions,
    precheck,
    executeValuation,
    selectModelAndHydrate,
    applySuggestedValidSpec,
  } = useValuationController<CockpitFormState, CanonicalValuationResponse>({
    form,
    setForm,
    meta: metadata,
    askingPrice: form.asking_price,
    referencePopulation: "train",
    fetcher: cockpitFetcher,
    isSparseResult: (res) => !res.eligible,
  });

  // Load metadata options once
  useEffect(() => {
    let active = true;
    api
      .metadata()
      .then((m) => {
        if (active) setMetadata(m);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Load real vehicle profile & run canonical evaluation whenever active vehicle changes
  useEffect(() => {
    let active = true;
    selectModelAndHydrate(
      vehicle.model,
      (ts, prof) => ({
        model: vehicle.model,
        year: ts?.year ?? prof.summary.year_max ?? 2018,
        transmission: ts?.transmission ?? prof.by_transmission?.[0]?.segment?.toString() ?? "Manual",
        fuelType: ts?.fuelType ?? prof.by_fuel?.[0]?.segment?.toString() ?? "Petrol",
        mileage: Math.round(ts?.mileage ?? prof.summary.median_mileage ?? 18000),
        mpg: Number((ts?.mpg ?? prof.summary.median_mpg ?? 55.4).toFixed(1)),
        tax: Math.round(ts?.tax ?? prof.summary.median_tax ?? 145),
        engineSize: Number((ts?.engineSize ?? Number(prof.by_engine_size?.[0]?.segment ?? 1.0)).toFixed(1)),
        asking_price: Math.round(ts?.asking_price ?? prof.summary.median_price ?? vehicle.median_price),
      }),
      true
    ).then((prof) => {
      if (active && prof) setLoadedModel(vehicle.model);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicle.model]);

  const runLiveEvaluation = useCallback(
    async (specs: CockpitFormState) => {
      await executeValuation(specs);
    },
    [executeValuation]
  );

  const isBusy = status === "loading" || status === "validating" || loadedModel !== vehicle.model;
  const activeProfile = loadedModel === vehicle.model ? profile : null;
  const activeValuation =
    loadedModel === vehicle.model &&
    precheck.valid &&
    status !== "unsupported" &&
    status !== "error"
      ? valuation
      : null;

  const year = form.year;
  const transmission = form.transmission;
  const fuelType = form.fuelType;
  const mileage = form.mileage;
  const mpg = form.mpg;
  const tax = form.tax;
  const engineSize = form.engineSize;
  const askingPrice = form.asking_price;

  const mlPred = activeValuation?.ml_estimate?.predicted_price ?? null;
  const band = activeValuation?.ml_estimate?.heuristic_band ?? null;
  const deviationPct = activeValuation?.diff_pct ?? null;
  const sensitivityPoints = useMemo(() => activeValuation?.explain?.mileage_curve ?? [], [activeValuation]);
  const maxCurvePrice = useMemo(
    () => Math.max(1, ...sensitivityPoints.map((pt) => pt.predicted_price)),
    [sensitivityPoints],
  );

  const transOptions = metadata?.prediction_options?.transmission ?? ["Manual", "Automatic", "Semi-Auto"];
  const fuelOptions = metadata?.prediction_options?.fuelType ?? ["Petrol", "Diesel", "Hybrid"];
  const yearMin = dependentOptions.years[0] ?? activeProfile?.summary?.year_min ?? metadata?.prediction_ranges?.year?.min ?? 1996;
  const yearMax =
    dependentOptions.years[dependentOptions.years.length - 1] ??
    activeProfile?.summary?.year_max ??
    metadata?.prediction_ranges?.year?.max ??
    2020;

  return (
    <aside
      aria-label="Automotive Intelligence Cockpit"
      className="pointer-events-auto absolute bottom-20 right-3 top-16 z-40 flex w-[380px] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-cyan-400/25 bg-[#07111D]/94 text-white shadow-2xl backdrop-blur-xl sm:bottom-24 sm:right-4 sm:top-20"
    >
      {/* Cockpit Header */}
      <div className="flex items-start justify-between border-b border-white/10 bg-[#0A192A]/90 px-4 py-3">
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Gauge className="h-4 w-4 text-[#22B8C9]" />
            <h3 className="text-sm font-bold tracking-tight">
              Ford {vehicle.model} · Intelligence Cockpit
            </h3>
          </div>
          <p className="mt-0.5 text-[10px] text-cyan-200/85">
            Live Backend Valuation &amp; Strict Cohort API · No Fabricated Telemetry
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Automotive Intelligence Cockpit"
          className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable Cockpit Telemetry Body */}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-xs">
        {/* Provenance & Evidence Quality Strip */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[10px]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <span className="font-semibold text-slate-100">
            {fmtNum(vehicle.listings)} listings ({yearMin === yearMax ? `${yearMin} only` : `${yearMin}–${yearMax}`})
          </span>
          {activeProfile?.holdout_risk ? (
            <Badge tone={activeProfile.holdout_risk.low_sample ? "amber" : "green"}>
              {activeProfile.holdout_risk.low_sample
                ? `Holdout n=${activeProfile.holdout_risk.n} (Low Support)`
                : `Holdout MAE ${fmtNum(activeProfile.holdout_risk.mae)}`}
            </Badge>
          ) : null}
          {asset?.body_style ? <Badge tone="neutral">{asset.body_style}</Badge> : null}
        </div>

        {/* Live Spec Modification Form */}
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void runLiveEvaluation({
              model: vehicle.model,
              year,
              transmission,
              mileage,
              fuelType,
              tax,
              mpg,
              engineSize,
              asking_price: askingPrice,
            });
          }}
          className="space-y-2.5 rounded-xl border border-white/12 bg-[#0B1A2B]/80 p-3"
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-cyan-200">
              <SlidersHorizontal className="h-3.5 w-3.5" /> Interactive Spec Controls (API Live)
            </span>
            {isBusy ? (
              <span className="inline-flex items-center gap-1 text-[10px] text-cyan-300">
                <RefreshCw className="h-3 w-3 animate-spin" /> Evaluating...
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-3 gap-2 text-[11px]">
            <label className="space-y-0.5">
              <span className="block text-[10px] text-slate-400">
                Year ({yearMin === yearMax ? yearMin : `${yearMin}–${yearMax}`})
              </span>
              <input
                type="number"
                aria-label="Cockpit model year"
                min={yearMin}
                max={yearMax}
                readOnly={yearMin === yearMax}
                value={Number.isFinite(year) ? year : ""}
                onChange={(e) => {
                  const val = e.target.value === "" ? NaN : Number(e.target.value);
                  setForm((prev) => ({ ...prev, year: val }));
                }}
                className="w-full rounded-lg border border-white/15 bg-[#07111D] px-2 py-1 text-white focus:border-cyan-400 focus:outline-none"
              />
            </label>
            <label className="space-y-0.5">
              <span className="block text-[10px] text-slate-400">Transmission</span>
              <select
                aria-label="Cockpit transmission"
                value={transmission}
                onChange={(e) => setForm((prev) => ({ ...prev, transmission: e.target.value }))}
                className="w-full rounded-lg border border-white/15 bg-[#07111D] px-1.5 py-1 text-white focus:border-cyan-400 focus:outline-none"
              >
                {transOptions.map((t) => {
                  const ok = dependentOptions.transmissionsForYearFuel.includes(t);
                  return (
                    <option key={t} value={t}>
                      {ok ? t : `${t} (Unsupported)`}
                    </option>
                  );
                })}
              </select>
            </label>
            <label className="space-y-0.5">
              <span className="block text-[10px] text-slate-400">Fuel Type</span>
              <select
                aria-label="Cockpit fuel type"
                value={fuelType}
                onChange={(e) => setForm((prev) => ({ ...prev, fuelType: e.target.value }))}
                className="w-full rounded-lg border border-white/15 bg-[#07111D] px-1.5 py-1 text-white focus:border-cyan-400 focus:outline-none"
              >
                {fuelOptions.map((f) => {
                  const ok = dependentOptions.fuelsForYear.includes(f);
                  return (
                    <option key={f} value={f}>
                      {ok ? f : `${f} (Unsupported)`}
                    </option>
                  );
                })}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <label className="space-y-0.5">
              <span className="block text-[10px] text-slate-400">Recorded Mileage (units)</span>
              <input
                type="number"
                aria-label="Cockpit recorded mileage"
                min={0}
                max={250000}
                step="any"
                value={Number.isFinite(mileage) ? mileage : ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    mileage: e.target.value === "" ? NaN : Number(e.target.value),
                  }))
                }
                className="w-full rounded-lg border border-white/15 bg-[#07111D] px-2 py-1 text-white focus:border-cyan-400 focus:outline-none"
              />
            </label>
            <label className="space-y-0.5">
              <span className="block text-[10px] text-slate-400">Candidate Asking Price</span>
              <input
                type="number"
                aria-label="Cockpit asking price"
                min={1}
                max={500000}
                step="any"
                value={Number.isFinite(askingPrice) ? askingPrice : ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    asking_price: e.target.value === "" ? NaN : Number(e.target.value),
                  }))
                }
                className="w-full rounded-lg border border-white/15 bg-[#07111D] px-2 py-1 text-white focus:border-cyan-400 focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2 text-[11px]">
            <label className="space-y-0.5">
              <span className="block text-[10px] text-slate-400">Fuel Eff. (MPG)</span>
              <input
                type="number"
                aria-label="Cockpit MPG"
                min={10}
                max={250}
                step={0.1}
                value={Number.isFinite(mpg) ? mpg : ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    mpg: e.target.value === "" ? NaN : Number(e.target.value),
                  }))
                }
                className="w-full rounded-lg border border-white/15 bg-[#07111D] px-2 py-1 text-white focus:border-cyan-400 focus:outline-none"
              />
            </label>
            <label className="space-y-0.5">
              <span className="block text-[10px] text-slate-400">Engine (L)</span>
              <input
                type="number"
                aria-label="Cockpit engine size"
                min={0}
                max={6.5}
                step={0.1}
                value={Number.isFinite(engineSize) ? engineSize : ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    engineSize: e.target.value === "" ? NaN : Number(e.target.value),
                  }))
                }
                className="w-full rounded-lg border border-white/15 bg-[#07111D] px-2 py-1 text-white focus:border-cyan-400 focus:outline-none"
              />
            </label>
            <label className="space-y-0.5">
              <span className="block text-[10px] text-slate-400">Road Tax</span>
              <input
                type="number"
                aria-label="Cockpit road tax"
                min={0}
                max={600}
                step={5}
                value={Number.isFinite(tax) ? tax : ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    tax: e.target.value === "" ? NaN : Number(e.target.value),
                  }))
                }
                className="w-full rounded-lg border border-white/15 bg-[#07111D] px-2 py-1 text-white focus:border-cyan-400 focus:outline-none"
              />
            </label>
          </div>

          <SpecStatusStrip
            compact
            status={status}
            model={vehicle.model}
            isDirty={isDirty}
            errorMsg={errorMsg}
            dependentOptions={dependentOptions}
            precheck={precheck}
            onSelectYear={(yr) => setForm((prev) => ({ ...prev, year: yr }))}
            onApplySuggested={() =>
              applySuggestedValidSpec(
                (sug) => ({
                  ...sug,
                  asking_price: sug.asking_price ?? Math.round(vehicle.median_price || 12500),
                }),
                true
              )
            }
          />

          <button
            type="submit"
            disabled={isBusy}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#087E8B] py-1.5 text-xs font-semibold text-white transition hover:bg-[#0A93A2] disabled:opacity-50"
          >
            <Cpu className="h-3.5 w-3.5" /> Evaluate Live Valuation &amp; Benchmark
          </button>
        </form>

        {/* Automotive Instrument Cluster SVG Gauges (strictly hidden whenever specification is invalid/errored) */}
        {activeValuation ? (() => {
          const val = activeValuation;
          const strictCount = val?.comparable_count ?? 0;
          const strictReq = val?.min_comparables_required ?? 30;
          const risk = activeProfile?.holdout_risk ?? vehicle.holdout_risk ?? null;
          const evidenceRatio = val?.eligible
            ? Math.min(1, 0.72 + Math.min(0.28, strictCount / 250))
            : risk && !risk.low_sample
              ? 0.56
              : Math.max(0.18, Math.min(0.45, strictCount / strictReq));
          const evidenceLabel = val?.eligible
            ? "HIGH STRICT COVERAGE"
            : risk && !risk.low_sample
              ? "HOLDOUT PEER SEGMENT"
              : "SPARSE ABSTENTION";
          const arcLen = Math.round(evidenceRatio * 126);

          // Scale bar coordinates across Asking Price, ML Band, and Strict Cohort Q1-Q3
          const vals: number[] = [askingPrice];
          if (mlPred !== null) vals.push(mlPred);
          if (band) vals.push(band.lower, band.upper);
          if (val?.eligible && val.benchmark_p25 !== null && val.benchmark_p75 !== null) {
            vals.push(val.benchmark_p25, val.benchmark_p75);
          }
          const loBound = Math.max(0, Math.min(...vals) * 0.92);
          const hiBound = Math.max(loBound + 1000, Math.max(...vals) * 1.08);
          const toPct = (v: number) => Math.max(2, Math.min(98, ((v - loBound) / (hiBound - loBound)) * 100));

          const curvePts = sensitivityPoints.slice(0, 6);
          const minCurveP = curvePts.length ? Math.min(...curvePts.map((pt) => pt.predicted_price)) * 0.94 : 0;
          const spanCurveP = Math.max(500, maxCurvePrice * 1.03 - minCurveP);

          return (
            <div className="space-y-2.5">
              {/* Dual Instrument Panel: Confidence Radial Dial + Primary Numerical Readouts */}
              <div className="grid grid-cols-[106px_1fr] items-center gap-2.5 rounded-xl border border-cyan-400/20 bg-white/5 p-2.5">
                <div className="flex flex-col items-center">
                  <svg viewBox="0 0 110 68" className="h-14 w-24 overflow-visible" aria-label="Evidence coverage gauge">
                    <path
                      d="M 15 56 A 40 40 0 0 1 95 56"
                      fill="none"
                      stroke="rgba(148,163,184,0.22)"
                      strokeWidth="8"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 15 56 A 40 40 0 0 1 95 56"
                      fill="none"
                      stroke={val?.eligible ? "#22B8C9" : "#F59E0B"}
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeDasharray={`${arcLen} 140`}
                    />
                    <text x="55" y="47" textAnchor="middle" fill="#F8FAFC" fontSize="13" fontWeight="700">
                      {Math.round(evidenceRatio * 100)}%
                    </text>
                    <text x="55" y="62" textAnchor="middle" fill="#94A3B8" fontSize="7.5" fontWeight="600">
                      {evidenceLabel}
                    </text>
                  </svg>
                </div>

                <div className="space-y-1.5">
                  <div>
                    <span className="block text-[9.5px] uppercase tracking-wider text-slate-400">ML Historical Forecast</span>
                    <span className="block text-base font-bold leading-tight text-cyan-300">
                      {mlPred !== null ? fmtNum(mlPred) : isBusy ? "..." : "Unavailable"}
                    </span>
                    {band ? (
                      <span className="block text-[10px] text-slate-300">
                        90% OOF Band: {fmtNum(band.lower)}–{fmtNum(band.upper)}
                      </span>
                    ) : null}
                  </div>
                  <div className="border-t border-white/10 pt-1">
                    <span className="block text-[9.5px] uppercase tracking-wider text-slate-400">
                      Strict 6-Key Cohort ({strictCount}/{strictReq})
                    </span>
                    <span className="block text-xs font-semibold text-white">
                      {val?.eligible && val.benchmark_median !== null
                        ? `${fmtNum(val.benchmark_median)} · IQR ${fmtNum(val.benchmark_p25)}–${fmtNum(val.benchmark_p75)}`
                        : `Abstained (n=${strictCount})`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Unified Asking vs ML vs Strict Cohort IQR Bullet Scale */}
              {val ? (
                <div className="space-y-2 rounded-xl border border-white/12 bg-white/5 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-200">
                      <Activity className="h-3.5 w-3.5 text-cyan-300" /> Price Alignment Scale
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-bold",
                        val.classification === "Below cohort Q1"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : val.classification === "Above cohort Q3"
                            ? "bg-amber-500/20 text-amber-300"
                            : val.classification === "Within cohort IQR"
                              ? "bg-cyan-500/20 text-cyan-200"
                              : "bg-slate-600/40 text-slate-200",
                      )}
                    >
                      {val.classification}
                      {deviationPct !== null ? ` (${deviationPct >= 0 ? "+" : ""}${deviationPct.toFixed(1)}%)` : ""}
                    </span>
                  </div>

                  <svg viewBox="0 0 260 40" className="h-10 w-full overflow-visible" aria-label="Asking vs ML vs Cohort IQR range bar">
                    <line x1="6" y1="20" x2="254" y2="20" stroke="rgba(148,163,184,0.28)" strokeWidth="4" strokeLinecap="round" />
                    {band ? (
                      <line
                        x1={6 + (toPct(band.lower) / 100) * 248}
                        y1="20"
                        x2={6 + (toPct(band.upper) / 100) * 248}
                        y2="20"
                        stroke="#22B8C9"
                        strokeOpacity="0.45"
                        strokeWidth="6"
                        strokeLinecap="round"
                      />
                    ) : null}
                    {val.eligible && val.benchmark_p25 !== null && val.benchmark_p75 !== null ? (
                      <rect
                        x={6 + (toPct(val.benchmark_p25) / 100) * 248}
                        y="12"
                        width={Math.max(4, ((toPct(val.benchmark_p75) - toPct(val.benchmark_p25)) / 100) * 248)}
                        height="16"
                        rx="3"
                        fill="#087E8B"
                        fillOpacity="0.55"
                        stroke="#22B8C9"
                        strokeWidth="1"
                      />
                    ) : null}
                    {val.eligible && val.benchmark_median !== null ? (
                      <line
                        x1={6 + (toPct(val.benchmark_median) / 100) * 248}
                        y1="10"
                        x2={6 + (toPct(val.benchmark_median) / 100) * 248}
                        y2="30"
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                    ) : null}
                    {mlPred !== null ? (
                      <polygon
                        points={`${6 + (toPct(mlPred) / 100) * 248},13 ${6 + (toPct(mlPred) / 100) * 248 + 4},20 ${6 + (toPct(mlPred) / 100) * 248},27 ${6 + (toPct(mlPred) / 100) * 248 - 4},20`}
                        fill="#38BDF8"
                      />
                    ) : null}
                    <circle
                      cx={6 + (toPct(askingPrice) / 100) * 248}
                      cy="20"
                      r="5"
                      fill="#F59E0B"
                      stroke="#08121E"
                      strokeWidth="1.5"
                    />
                    <text x="6" y="37" fill="#94A3B8" fontSize="8">
                      {fmtNum(Math.round(loBound))}
                    </text>
                    <text x="130" y="37" textAnchor="middle" fill="#CBD5E1" fontSize="8">
                      Ask {fmtNum(askingPrice)} (Amber)
                    </text>
                    <text x="254" y="37" textAnchor="end" fill="#94A3B8" fontSize="8">
                      {fmtNum(Math.round(hiBound))}
                    </text>
                  </svg>

                  {/* Holdout Evidence Quality Matrix */}
                  {risk ? (
                    <div className="grid grid-cols-3 gap-1.5 border-t border-white/10 pt-2 text-center text-[9.5px]">
                      <div className="rounded-lg bg-white/5 px-1.5 py-1">
                        <span className="block text-slate-400">Holdout n</span>
                        <span className="font-semibold text-white">{risk.n} peers</span>
                      </div>
                      <div className="rounded-lg bg-white/5 px-1.5 py-1">
                        <span className="block text-slate-400">Segment MAE</span>
                        <span className="font-semibold text-cyan-200">{risk.mae ? fmtNum(risk.mae) : "N/A"}</span>
                      </div>
                      <div className="rounded-lg bg-white/5 px-1.5 py-1">
                        <span className="block text-slate-400">IQR Cov.</span>
                        <span className="font-semibold text-slate-100">
                          {risk.benchmark_coverage !== null && risk.benchmark_coverage !== undefined
                            ? `${Math.round(risk.benchmark_coverage * 100)}%`
                            : "Abstained"}
                        </span>
                      </div>
                    </div>
                  ) : null}

                  <p className="text-[11px] leading-relaxed text-slate-300">
                    <CheckCircle2 className="mr-1 inline h-3 w-3 text-cyan-300" />
                    {val.recommended_action}
                  </p>
                </div>
              ) : null}

              {/* SVG Mileage Sensitivity Curve (Backend /explain data) */}
              {curvePts.length > 0 ? (
                <div className="space-y-1.5 rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="inline-flex items-center gap-1 font-semibold text-cyan-200">
                      <TrendingDown className="h-3.5 w-3.5" /> Mileage Sensitivity (Non-Causal ML Sweep)
                    </span>
                    <span className="text-slate-400">Hold-all-else-equal</span>
                  </div>
                  <svg viewBox="0 0 264 86" className="h-20 w-full overflow-visible" aria-label="ML mileage sensitivity curve">
                    <defs>
                      <linearGradient id="cockpitMileageArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#22B8C9" stopOpacity="0.45" />
                        <stop offset="100%" stopColor="#087E8B" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>
                    {(() => {
                      const coords = curvePts.map((pt, idx) => {
                        const x = 18 + (curvePts.length > 1 ? (idx / (curvePts.length - 1)) * 228 : 114);
                        const y = 62 - ((pt.predicted_price - minCurveP) / spanCurveP) * 46;
                        return { x, y, pt };
                      });
                      const poly = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
                      const area = `${coords[0].x.toFixed(1)},66 ${poly} ${coords[coords.length - 1].x.toFixed(1)},66`;
                      return (
                        <>
                          <polygon points={area} fill="url(#cockpitMileageArea)" />
                          <polyline fill="none" stroke="#22B8C9" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" points={poly} />
                          {coords.map((c) => (
                            <g key={c.pt.mileage}>
                              <circle cx={c.x} cy={c.y} r="3.4" fill="#08121E" stroke="#38BDF8" strokeWidth="1.8" />
                              <text x={c.x} y={Math.max(9, c.y - 7)} textAnchor="middle" fill="#E2E8F0" fontSize="8" fontWeight="600">
                                {(c.pt.predicted_price / 1000).toFixed(1)}k
                              </text>
                              <text x={c.x} y="80" textAnchor="middle" fill="#94A3B8" fontSize="7.5">
                                {Math.round(c.pt.mileage / 1000)}k mi
                              </text>
                            </g>
                          ))}
                        </>
                      );
                    })()}
                  </svg>
                </div>
              ) : null}
            </div>
          );
        })() : (
          <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-center text-[11px] text-slate-300">
            {isBusy
              ? `Loading live Ford ${vehicle.model} telemetry...`
              : "Valuation metrics are cleared while the specification is unsupported or pending re-evaluation."}
          </div>
        )}

        {/* Fuel / Powertrain Integrity Guard */}
        <div className="rounded-xl border border-cyan-500/20 bg-cyan-950/25 px-3 py-2 text-[10px] text-cyan-100">
          Powertrain Disclosure: Recorded fuel type is <strong>{fuelType}</strong> (
          {Number.isFinite(engineSize) ? `${engineSize.toFixed(1)}L` : "—"} {transmission}). Synthetic GPS telemetry, live speed, and non-applicable EV charging overlays are omitted by design.
        </div>

        {/* Navigation Links to Frozen Analytical Workspaces */}
        <div className="flex flex-col gap-1.5 pt-1">
          <Link
            href={`/showroom/${modelToSlug(vehicle.model)}`}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#087E8B] py-2 text-center text-xs font-semibold text-white hover:bg-[#0A93A2]"
          >
            <BarChart3 className="h-3.5 w-3.5" /> Open Full Intelligence Profile
          </Link>
          <div className="grid grid-cols-2 gap-1.5">
            <Link
              href={`/deal-analyzer?model=${encodeURIComponent(vehicle.model)}`}
              className="rounded-xl border border-white/15 bg-white/5 py-1.5 text-center text-[11px] font-semibold text-slate-100 hover:bg-white/15"
            >
              Deal Desk
            </Link>
            <Link
              href={`/estimator?model=${encodeURIComponent(vehicle.model)}`}
              className="rounded-xl border border-white/15 bg-white/5 py-1.5 text-center text-[11px] font-semibold text-slate-100 hover:bg-white/15"
            >
              Price Estimator
            </Link>
          </div>
        </div>
      </div>
    </aside>
  );
}
