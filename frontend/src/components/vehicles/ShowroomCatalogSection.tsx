"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Box, Car, GitCompare, Search, ShieldCheck, SlidersHorizontal, Volume2 } from "lucide-react";
import { Card, NoticeBanner, SectionHeader } from "@/components/ui/Primitives";
import { useIntelligence } from "@/context/IntelligenceContext";
import { api } from "@/lib/api";
import { fmtNum, modelToSlug } from "@/lib/format";
import { getProvenanceDisplayLabel, getVehicleMedia } from "@/lib/vehicleMedia";
import { playVehicleCatalogPreview, stopAllActiveVehicleAudio, subscribeGlobalAudioStop } from "@/lib/engineAudio";
import { getVehicleAudioProfile } from "@/lib/vehicleAudioProfiles";
import type { VehicleCatalogItem, VehiclesCatalogResponse } from "@/lib/types";

export function ShowroomCatalogSection({ embedded = false }: { embedded?: boolean }) {
  const { setSelectedModel, compareModels, toggleCompareModel, lightweightMode, toggleLightweightMode } = useIntelligence();
  const [data, setData] = useState<VehiclesCatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [tierFilter, setTierFilter] = useState<"all" | "tier_a" | "rigged" | "scans">("all");
  const [bodyStyleFilter, setBodyStyleFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"listings" | "median_price" | "name">("listings");
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [mobileShowAll, setMobileShowAll] = useState(false);
  const [playingAudioModel, setPlayingAudioModel] = useState<string | null>(null);
  const previewStopRef = useRef<(() => void) | null>(null);
  const audioClearTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const unsubStop = subscribeGlobalAudioStop(() => {
      if (audioClearTimerRef.current) window.clearTimeout(audioClearTimerRef.current);
      setPlayingAudioModel(null);
    });
    return () => {
      unsubStop();
      if (audioClearTimerRef.current) window.clearTimeout(audioClearTimerRef.current);
      previewStopRef.current?.();
      stopAllActiveVehicleAudio();
    };
  }, []);

  useEffect(() => {
    const checkViewport = () => {
      if (typeof window !== "undefined") {
        setIsMobileViewport(window.innerWidth < 768);
      }
    };
    checkViewport();
    window.addEventListener("resize", checkViewport);
    return () => window.removeEventListener("resize", checkViewport);
  }, []);

  const loadCatalog = useCallback(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .vehicles()
      .then((res) => {
        if (!active) return;
        setData(res);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load showroom catalog.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => loadCatalog(), [loadCatalog]);

  const tierCounts = useMemo(() => {
    const list = data?.vehicles ?? [];
    return {
      total: list.length || 23,
      tierA: list.filter((v) => v.asset?.provenance_tier === "tier_a_verified").length,
      rigged: list.filter((v) => Boolean(v.asset?.capabilities?.wheelRotation)).length,
      scans: list.filter((v) => v.asset?.final_acceptance_status === "accepted_static_scan").length,
    };
  }, [data]);

  const filtered = useMemo(() => {
    const list = data?.vehicles ?? [];
    const q = query.trim().toLowerCase();
    return list
      .filter((v) => {
        if (q && !v.model.toLowerCase().includes(q)) return false;
        if (bodyStyleFilter !== "all" && v.asset?.body_style !== bodyStyleFilter) return false;
        const tier = v.asset?.provenance_tier;
        if (tierFilter === "tier_a" && tier !== "tier_a_verified") return false;
        if (tierFilter === "rigged" && !v.asset?.capabilities?.wheelRotation) return false;
        if (tierFilter === "scans" && v.asset?.final_acceptance_status !== "accepted_static_scan") return false;
        return true;
      })
      .sort((a: VehicleCatalogItem, b: VehicleCatalogItem) => {
        if (sortBy === "median_price") return b.median_price - a.median_price;
        if (sortBy === "name") return a.model.localeCompare(b.model);
        return b.listings - a.listings;
      });
  }, [data, query, tierFilter, bodyStyleFilter, sortBy]);

  const displayed = useMemo(() => {
    if (isMobileViewport && !mobileShowAll && !query && tierFilter === "all" && bodyStyleFilter === "all") {
      return filtered.slice(0, 6);
    }
    return filtered;
  }, [filtered, isMobileViewport, mobileShowAll, query, tierFilter, bodyStyleFilter]);

  const spotlight = data?.vehicles?.[0] ?? null;
  const spotMedia = getVehicleMedia(spotlight?.model ?? "Fiesta", spotlight?.asset?.preview_path);

  return (
    <div className="space-y-5">
      {!embedded ? (
      <SectionHeader
        eyebrow="Experience A · Automotive Showcase"
        title="Ford Digital Showroom"
        description="Explore all 23 cleaned Ford dataset models with studio presentation previews, verified photography, pricing quartiles, and seamless transition to live deal evaluation."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/showroom/experience"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#066873]"
            >
              <Box className="h-3.5 w-3.5" /> Enter Immersive 3D Theater
            </Link>
            <Link
              href="/compare"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3 py-2 text-xs font-semibold text-[#0B2135] hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-100"
            >
              <GitCompare className="h-3.5 w-3.5" /> Compare ({compareModels.length})
            </Link>
            <Link
              href="/governance"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B2135] px-3 py-2 text-xs font-semibold text-white hover:bg-[#133252]"
            >
              <ShieldCheck className="h-3.5 w-3.5" /> 3D Licensing Registry
            </Link>
          </div>
        }
      />
      ) : (<div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-[13.5px] text-slate-600 dark:text-slate-300">Browse all 23 Ford vehicle profiles with historical asking-price bands and optional lazy-loaded 3D inspection.</p>
      <Link
        href="/research?tab=governance"
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2135] hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-100"
      >
        <ShieldCheck className="h-3.5 w-3.5 text-[#087E8B]" /> 3D Licensing Ledger
      </Link>
    </div>)}

      {error ? (
        <NoticeBanner tone="red" title="Catalog Unavailable" onRetry={loadCatalog}>
          {error}
        </NoticeBanner>
      ) : null}

      {lightweightMode ? (
        <NoticeBanner tone="info" title="Lightweight Mode Active (Weak-Phone & Slow-Network Safe)">
          Interactive 3D `.glb` meshes load only on demand when you open a model and click{" "}
          <strong>Launch Interactive 3D</strong>, keeping showroom browsing fast.{" "}
          <button
            type="button"
            onClick={toggleLightweightMode}
            className="ml-1 font-bold underline hover:opacity-80"
          >
            Switch to Full Auto-3D
          </button>
        </NoticeBanner>
      ) : null}

      {spotlight && !embedded ? (
        <Card className="overflow-hidden border-[#DBE3EC] bg-gradient-to-r from-[#091A2B] via-[#0E2942] to-[#0D3952] p-0 text-white dark:border-[#1E3A56]">
          <div className="grid items-center gap-4 md:grid-cols-12">
            <div className="p-5 md:col-span-7 md:p-6">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-[#22B8C9]">
                <Box className="h-3.5 w-3.5" /> Interactive 3D &amp; Spec Studio
              </div>
              <h2 className="mt-2.5 text-xl font-bold sm:text-2xl">
                Lead Volume Segment: Ford {spotlight.model} ({fmtNum(spotlight.listings)} listings)
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                Inspect interactive 3D exterior orbit presets paired with historical cohort pricing
                ({fmtNum(spotlight.price_p25)}–{fmtNum(spotlight.price_p75)} IQR), engine breakdowns,
                and direct model-context handoff into Deal Analyzer.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href={`/showroom/${modelToSlug(spotlight.model)}`}
                  onClick={() => setSelectedModel(spotlight.model)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066873]"
                >
                  Open {spotlight.model} Studio <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href={`/deal-analyzer?model=${encodeURIComponent(spotlight.model)}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20"
                >
                  Benchmark Typical {spotlight.model}
                </Link>
              </div>
            </div>
            <div className="relative h-44 w-full overflow-hidden md:col-span-5 md:h-52">
              {spotMedia.photoSrc ? (
                <img
                  src={spotMedia.photoSrc}
                  alt={`Ford ${spotlight.model} showcase`}
                  className="h-full w-full object-cover"
                />
              ) : null}
              <div className="absolute inset-0 bg-gradient-to-r from-[#0D3952] via-transparent to-transparent md:w-20" />
            </div>
          </div>
        </Card>
      ) : null}

      {/* Filter & View Bar */}
      <Card className="p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search model (e.g. Puma, Kuga)..."
                aria-label="Search Ford models"
                className="w-52 rounded-lg border border-[#DBE3EC] bg-white py-1.5 pl-8 pr-3 text-xs dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: `All ${tierCounts.total} Models` },
                  { id: "tier_a", label: `Tier-A Verified (${tierCounts.tierA})` },
                  { id: "rigged", label: `Rigged & Articulated (${tierCounts.rigged})` },
                  { id: "scans", label: `Disclosed Scans (${tierCounts.scans})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTierFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${tierFilter === tab.id
                    ? "bg-[#087E8B] text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-[#0A1B2B] dark:text-slate-300"
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bodyStyleFilter}
              onChange={(e) => setBodyStyleFilter(e.target.value)}
              aria-label="Filter by body style"
              className="max-w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 text-xs dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
            >
              <option value="all">All Body Styles</option>
              <option value="Hatchback">Hatchback</option>
              <option value="SUV & Crossover">SUV &amp; Crossover</option>
              <option value="MPV & Tourneo">MPV &amp; Tourneo</option>
              <option value="Performance & Roadster">Performance &amp; Roadster</option>
              <option value="Saloon & Estate">Saloon &amp; Estate</option>
              <option value="Pickup Truck">Pickup Truck</option>
            </select>
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort showroom models"
              className="max-w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 text-xs dark:border-[#1E3A56] dark:bg-[#0B1D2E]"
            >
              <option value="listings">Sort: Dataset Volume</option>
              <option value="median_price">Sort: Median Asking</option>
              <option value="name">Sort: Model Name (A–Z)</option>
            </select>
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          {loading
            ? "Loading vehicle showroom catalog..."
            : `Showing ${filtered.length} of 23 dataset models`}
          {isMobileViewport && !mobileShowAll && filtered.length > displayed.length
            ? ` · Showing top ${displayed.length} below to keep mobile scrolling concise`
            : ""}
        </p>
      </Card>

      {/* Responsive Dense Studio Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {displayed.map((v) => {
          const media = getVehicleMedia(v.model, v.asset?.preview_path);
          const status = getProvenanceDisplayLabel(v.asset?.provenance_tier);
          const inCompare = compareModels.includes(v.model);

          return (
            <Card key={v.model} className="flex flex-col overflow-hidden p-0 transition hover:shadow-md">
              <div className="relative h-40 w-full overflow-hidden bg-gradient-to-br from-[#0B2135] to-[#173A57]">
                {media.photoSrc ? (
                  <img
                    src={media.photoSrc}
                    alt={`Ford ${v.model} reference preview`}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-4 text-center text-slate-300">
                    <Car className="h-7 w-7 opacity-60" />
                    <span className="text-[11px] font-medium">Reference Studio Asset Pending</span>
                  </div>
                )}
                <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-sm backdrop-blur-sm ${status.tone === "teal"
                      ? "bg-white/95 text-[#065F6B]"
                      : status.tone === "amber"
                        ? "bg-amber-50/95 text-amber-800"
                        : "bg-slate-900/85 text-slate-100"
                      }`}
                  >
                    {status.label}
                  </span>
                  {v.small_sample ? (
                    <span className="inline-flex items-center rounded-full bg-amber-100/95 px-2 py-0.5 text-[11px] font-semibold text-amber-900 shadow-sm">
                      Small Sample (n&lt;30)
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between p-3.5">
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#0B2135] dark:text-white">{v.model}</h3>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {fmtNum(v.listings)} rows
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {v.year_min}–{v.year_max} · {v.fuel_types.slice(0, 2).join(", ")} · Med MPG{" "}
                    {v.median_mpg.toFixed(1)}
                  </p>
                  <p className="mt-1 truncate text-[10px] text-slate-500 dark:text-slate-400" title={`${v.asset?.license ?? "CC0"} · ${v.asset?.creator ?? "Studio"}${media.attribution ? ` | Photo: ${media.attribution} (${media.license})` : ""}`}>
                    3D: {v.asset?.creator ?? "Clean-Room Studio"} ({v.asset?.license ?? "CC0"})
                    {media.attribution ? ` · Photo: ${media.attribution} (${media.license ?? "Wikimedia"})` : ""}
                  </p>

                  <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-lg bg-[#F8FAFC] p-2 text-[11px] dark:bg-[#0A1B2B]">
                    <div>
                      <span className="block text-slate-400">Median Asking</span>
                      <span className="font-bold text-[#0B2135] tabular-nums dark:text-white">
                        {fmtNum(v.median_price)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-slate-400">Peer IQR (Q1–Q3)</span>
                      <span className="font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                        {fmtNum(v.price_p25)}–{fmtNum(v.price_p75)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-1.5 pt-1">
                  <Link
                    href={`/showroom/${modelToSlug(v.model)}`}
                    onClick={() => setSelectedModel(v.model)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#087E8B] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#066873]"
                  >
                    Inspect 3D
                  </Link>
                  <Link
                    href={`/deal-analyzer?model=${encodeURIComponent(v.model)}`}
                    className="inline-flex items-center justify-center rounded-lg border border-[#DBE3EC] px-2.5 py-1.5 text-xs font-medium text-[#0B2135] hover:bg-slate-50 dark:border-[#1E3A56] dark:text-slate-200 dark:hover:bg-[#132D46]"
                  >
                    Evaluate
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      if (playingAudioModel === v.model) {
                        previewStopRef.current?.();
                        stopAllActiveVehicleAudio();
                        setPlayingAudioModel(null);
                        return;
                      }
                      if (audioClearTimerRef.current) window.clearTimeout(audioClearTimerRef.current);
                      previewStopRef.current?.();
                      setPlayingAudioModel(v.model);
                      previewStopRef.current = playVehicleCatalogPreview(v.model, 2600);
                      audioClearTimerRef.current = window.setTimeout(() => {
                        setPlayingAudioModel((prev) => (prev === v.model ? null : prev));
                      }, 2650);
                    }}
                    title={`Preview ${getVehicleAudioProfile(v.model).representativeEngine} acoustic profile`}
                    aria-label={`Preview ${v.model} engine sound`}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                      playingAudioModel === v.model
                        ? "border-emerald-500 bg-emerald-600 text-white"
                        : "border-[#DBE3EC] text-slate-500 hover:bg-slate-50 dark:border-[#1E3A56] dark:text-slate-300"
                    }`}
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleCompareModel(v.model)}
                    title={inCompare ? "Remove from compare" : "Add to compare"}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-semibold ${inCompare
                      ? "border-[#087E8B] bg-[#087E8B]/10 text-[#087E8B]"
                      : "border-[#DBE3EC] text-slate-500 hover:bg-slate-50 dark:border-[#1E3A56]"
                      }`}
                  >
                    {inCompare ? "✓" : "+"}
                  </button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {isMobileViewport && filtered.length > 6 ? (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => setMobileShowAll((prev) => !prev)}
            className="rounded-xl border border-[#DBE3EC] bg-white px-4 py-2 text-xs font-semibold text-[#0B2135] shadow-sm hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-white"
          >
            {mobileShowAll
              ? "Show Top 6 Featured Models Only"
              : `Show All ${filtered.length} Models (${filtered.length - 6} More)`}
          </button>
        </div>
      ) : null}
    </div>
  );
}
