"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  ExternalLink,
  Layers,
  Maximize2,
  Minimize2,
  Move,
  PieChart,
  RotateCcw,
  ShieldCheck,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AnalyticalBrief, Badge, Card, KpiCard, NoticeBanner, SectionHeader, TabBar } from "@/components/ui/Primitives";
import { POWERBI_SNAPSHOT_PAGES, type PowerBiSnapshotPage } from "@/lib/powerBiSnapshots";

const SHOWCASE_URL = "https://ford-bi-showcase.vercel.app";
const LIVE_PBI_SERVICE_URL =
  process.env.NEXT_PUBLIC_POWERBI_REPORT_URL?.trim() ||
  "https://app.powerbi.com/view?r=eyJrIjoiMDE3M2RjMWItMmY4Yi00ZGFjLTk1MGItYTM5MDE2ZTI1ZWViIiwidCI6ImQ1ZmVkNzZjLTU2MGMtNDY5MS04Y2NlLWFiZjk5OTM1ODA2OCJ9";

type ViewerMode = "fit" | "actual" | "custom";

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function PowerBiFullscreenModal({
  pages,
  activeIdx,
  onSelectIndex,
  onClose,
}: {
  pages: PowerBiSnapshotPage[];
  activeIdx: number;
  onSelectIndex: (idx: number) => void;
  onClose: () => void;
}) {
  const current = pages[activeIdx];
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const [viewerMode, setViewerMode] = useState<ViewerMode>("fit");
  const [scale, setScale] = useState<number>(1);
  const [fitScale, setFitScale] = useState<number>(1);
  const [dragging, setDragging] = useState(false);
  const [browserFs, setBrowserFs] = useState(false);
  const dragOriginRef = useRef<{ x: number; y: number; scrollLeft: number; scrollTop: number } | null>(null);

  const computeFitScale = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return 1;
    const availW = Math.max(320, el.clientWidth - 32);
    const availH = Math.max(240, el.clientHeight - 32);
    return Math.min(availW / current.nativeWidth, availH / current.nativeHeight, 1);
  }, [current.nativeWidth, current.nativeHeight]);

  const applyFit = useCallback(() => {
    const f = computeFitScale();
    setFitScale(f);
    setViewerMode("fit");
    setScale(f);
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ left: 0, top: 0 });
    }
  }, [computeFitScale]);

  const applyActual1to1 = useCallback(() => {
    setViewerMode("actual");
    setScale(1);
  }, []);

  const zoomBy = useCallback(
    (factor: number) => {
      const f = computeFitScale();
      setFitScale(f);
      const base = viewerMode === "fit" ? f : scale;
      const next = Math.min(2.5, Math.max(0.2, Number((base * factor).toFixed(3))));
      setViewerMode("custom");
      setScale(next);
    },
    [computeFitScale, scale, viewerMode],
  );

  // Recalculate fit scale cleanly when changing page or resizing window
  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      const f = computeFitScale();
      setFitScale(f);
      if (viewerMode === "fit") setScale(f);
    });
    return () => window.cancelAnimationFrame(id);
  }, [activeIdx, viewerMode, computeFitScale]);

  useEffect(() => {
    const onResize = () => {
      const f = computeFitScale();
      setFitScale(f);
      if (viewerMode === "fit") setScale(f);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [viewerMode, computeFitScale]);

  useEffect(() => {
    const onFsChange = () => setBrowserFs(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Keyboard navigation inside lightbox viewer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
        }
        onClose();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        onSelectIndex((activeIdx - 1 + pages.length) % pages.length);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onSelectIndex((activeIdx + 1) % pages.length);
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        zoomBy(1.25);
      } else if (e.key === "-") {
        e.preventDefault();
        zoomBy(0.8);
      } else if (e.key === "0") {
        e.preventDefault();
        applyFit();
      } else if (e.key === "1") {
        e.preventDefault();
        applyActual1to1();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIdx, pages.length, onClose, onSelectIndex, zoomBy, applyFit, applyActual1to1]);

  const activeScale = viewerMode === "actual" ? 1 : scale;
  const renderedW = Math.round(current.nativeWidth * activeScale);
  const renderedH = Math.round(current.nativeHeight * activeScale);
  const canPan = viewerMode !== "fit" || activeScale > fitScale + 0.02;

  const toggleNativeFullscreen = async () => {
    if (!dialogRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await dialogRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fall back gracefully to fixed viewport lightbox
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canPan || !scrollRef.current) return;
    if (e.button !== 0) return;
    setDragging(true);
    dragOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      scrollLeft: scrollRef.current.scrollLeft,
      scrollTop: scrollRef.current.scrollTop,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragOriginRef.current || !scrollRef.current) return;
    const dx = e.clientX - dragOriginRef.current.x;
    const dy = e.clientY - dragOriginRef.current.y;
    scrollRef.current.scrollLeft = dragOriginRef.current.scrollLeft - dx;
    scrollRef.current.scrollTop = dragOriginRef.current.scrollTop - dy;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setDragging(false);
    dragOriginRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Full-screen Power BI snapshot viewer: Page ${current.id} ${current.title}`}
      className="fixed inset-0 z-50 flex flex-col bg-[#040B14]/96 text-white backdrop-blur-md"
    >
      {/* Lightbox Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 bg-[#071322] px-4 py-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-[#087E8B]/25 px-2 py-0.5 text-[11px] font-semibold text-[#22B8C9]">
              Page {current.id} / {pages.length}
            </span>
            <h2 className="truncate text-sm font-semibold text-white">{current.title}</h2>
            <span className="hidden text-[11px] text-slate-400 sm:inline">
              {current.nativeWidth} &times; {current.nativeHeight} px &middot; Lossless PNG ({formatBytes(current.fileBytes)})
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectIndex((activeIdx - 1 + pages.length) % pages.length)}
            aria-label="Previous report page"
            className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium hover:bg-white/15"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Prev
          </button>
          <button
            type="button"
            onClick={() => onSelectIndex((activeIdx + 1) % pages.length)}
            aria-label="Next report page"
            className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium hover:bg-white/15"
          >
            Next <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <span className="mx-1 hidden h-4 w-px bg-white/15 sm:inline-block" />

          <button
            type="button"
            onClick={() => zoomBy(0.8)}
            aria-label="Zoom out"
            title="Zoom out (-)"
            className="inline-flex items-center rounded-md border border-white/15 bg-white/5 p-1.5 hover:bg-white/15"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-[54px] text-center text-xs font-semibold tabular-nums text-cyan-200">
            {viewerMode === "actual" ? "1:1" : `${Math.round(activeScale * 100)}%`}
          </span>
          <button
            type="button"
            onClick={() => zoomBy(1.25)}
            aria-label="Zoom in"
            title="Zoom in (+)"
            className="inline-flex items-center rounded-md border border-white/15 bg-white/5 p-1.5 hover:bg-white/15"
          >
            <ZoomIn className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={applyFit}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition ${
              viewerMode === "fit"
                ? "border-[#22B8C9] bg-[#087E8B] text-white"
                : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
            }`}
            title="Fit snapshot to screen (0)"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Fit to Screen
          </button>
          <button
            type="button"
            onClick={applyActual1to1}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition ${
              viewerMode === "actual"
                ? "border-[#22B8C9] bg-[#087E8B] text-white"
                : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
            }`}
            title="Inspect native 1:1 pixels (1)"
          >
            1:1 Native
          </button>

          <button
            type="button"
            onClick={() => void toggleNativeFullscreen()}
            aria-label="Toggle browser fullscreen"
            className="hidden items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium hover:bg-white/15 md:inline-flex"
          >
            {browserFs ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {browserFs ? "Exit FS" : "Browser FS"}
          </button>

          <a
            href={current.fullUrl}
            download={current.downloadFilename}
            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <Download className="h-3.5 w-3.5" /> Download PNG
          </a>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close full-screen viewer"
            className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-semibold hover:bg-rose-600"
          >
            <X className="h-3.5 w-3.5" /> Close
          </button>
        </div>
      </div>

      {/* Pan + Zoom Interactive Viewport */}
      <div
        ref={scrollRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative flex-1 overflow-auto p-4 select-none ${
          canPan ? (dragging ? "cursor-grabbing" : "cursor-grab") : "cursor-default"
        }`}
      >
        <div className="flex min-h-full min-w-full items-center justify-center">
          <img
            key={`modal-${current.fullUrl}`}
            src={current.fullUrl}
            alt={`High-resolution snapshot of Power BI Page ${current.id}: ${current.title}`}
            width={current.nativeWidth}
            height={current.nativeHeight}
            draggable={false}
            style={{
              width: `${renderedW}px`,
              height: `${renderedH}px`,
              maxWidth: "none",
              maxHeight: "none",
            }}
            className="rounded shadow-2xl ring-1 ring-white/15"
          />
        </div>
      </div>

      {/* Footer Hints + Thumbnail Quick-Jump */}
      <div className="border-t border-white/10 bg-[#071322] px-4 py-2">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Move className="h-3.5 w-3.5 text-[#22B8C9]" />
            {canPan ? "Click and drag or scroll to pan across native 4K pixels" : "Switch to 1:1 Native or Zoom In (+) to pan detail regions"}
          </span>
          <span className="hidden sm:inline">
            Shortcuts: &larr;/&rarr; pages &middot; +/- zoom &middot; 0 fit &middot; 1 native 1:1 &middot; Esc close
          </span>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {pages.map((p, idx) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectIndex(idx)}
              className={`group flex shrink-0 items-center gap-2 rounded-lg border px-2 py-1 text-left text-[11px] transition ${
                activeIdx === idx
                  ? "border-[#22B8C9] bg-[#087E8B]/25 text-white"
                  : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
              }`}
            >
              <img
                src={p.thumbUrl}
                alt={`Thumbnail ${p.id}: ${p.title}`}
                width={p.thumbWidth}
                height={p.thumbHeight}
                className="h-8 w-14 shrink-0 rounded bg-white object-contain object-top"
              />
              <span className="max-w-[130px] truncate font-medium">
                {p.id}. {p.title}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function BiReportsPage() {
  const [biTab, setBiTab] = useState<"live" | "archive">("live");
  const [activeIdx, setActiveIdx] = useState(0);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);
  const [tallFitWidth, setTallFitWidth] = useState(true);

  const pages = POWERBI_SNAPSHOT_PAGES;
  const current = pages[activeIdx];
  const isTallCanvas = current.nativeHeight > current.nativeWidth;

  const goPrev = useCallback(() => {
    setActiveIdx((i) => Math.max(0, i - 1));
  }, []);

  const goNext = useCallback(() => {
    setActiveIdx((i) => Math.min(pages.length - 1, i + 1));
  }, [pages.length]);

  // Global keyboard Prev/Next when modal is closed
  useEffect(() => {
    if (fullscreenOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullscreenOpen, goPrev, goNext]);

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Independent Microsoft Power BI"
        title="Power BI Interactive Reports &amp; Semantic Reference"
        description="Explore the live 10-page interactive Power BI dashboard (working slicers, cross-filtering, tooltips) or inspect the offline 4K desktop archive."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={SHOWCASE_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066772]"
            >
              <PieChart className="h-3.5 w-3.5" /> Open Interactive Power BI Showcase <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href={LIVE_PBI_SERVICE_URL}
              target="_blank"
              rel="noreferrer"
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
          subvalue="Command Center + 8 analytics pages + India Strategy"
          tone="teal"
        />
        <KpiCard
          label="Semantic Model"
          value="14 Tables"
          subvalue="20 relationships · 102 DAX measures"
          tone="blue"
        />
        <KpiCard
          label="Research Baseline"
          value="17,811 Rows"
          subvalue="Frozen PBIX SHA-256: 8DF81F5E... (unmodified)"
          tone="green"
        />
        <KpiCard
          label="Interactive Access"
          value="Live Public"
          subvalue="1,800 synthetic demo rows · native slicers & tooltips"
          tone="teal"
        />
      </div>

      <TabBar
        ariaLabel="Power BI view mode"
        activeTab={biTab}
        onChange={setBiTab}
        tabs={[
          { id: "live", label: "Live Interactive Power BI (10 Pages)", icon: PieChart },
          { id: "archive", label: "4K Archive Inspector", icon: Layers },
        ]}
      />

      {biTab === "live" ? (
        <Card className="overflow-hidden p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DBE3EC] px-4 py-3 dark:border-[#1E3A56]">
            <div>
              <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
                Native 10-Page Power BI Service Report
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-300">
                Use the bottom navigation bar to explore all 10 interactive pages, or open dedicated fullscreen portal at{" "}
                <a
                  href={SHOWCASE_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-[#066873] hover:underline dark:text-[#4DD4E2]"
                >
                  ford-bi-showcase.vercel.app
                </a>
                .
              </p>
            </div>
            <a
              href={LIVE_PBI_SERVICE_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-[#0B2135] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#132D46] dark:bg-[#087E8B]"
            >
              <Maximize2 className="h-3.5 w-3.5" /> Fullscreen Report
            </a>
          </div>
          <div className="bg-slate-100 dark:bg-[#071421]">
            <iframe
              title="Ford_Public_Safe_Interactive"
              src={LIVE_PBI_SERVICE_URL}
              className="h-[580px] w-full border-0 md:h-[680px]"
              allowFullScreen
              loading="lazy"
            />
          </div>
        </Card>
      ) : (
        <>
      <NoticeBanner tone="info" title="Static High-Resolution Snapshots — Separate Frozen Power BI Deliverable">
        These previews are direct, lossless high-resolution captures from the untouched <strong className="break-all">Ford_Command_Center_Frozen_20261128.pbix</strong> deliverable in{" "}
        <code className="break-all">Ford_Pricing_Intelligence_Decision_System_20261127/</code>. They serve as an offline 4K visual archive alongside the live interactive Power BI embed.
      </NoticeBanner>

      {/* Main High-Res Report Preview Inspector */}
      <Card className="min-w-0 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DBE3EC] pb-3 dark:border-[#1E3A56]">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#087E8B] dark:text-[#22B8C9]">
              Native Power BI Desktop Capture &middot; Page {current.id} of {pages.length} &middot; {current.nativeWidth} &times; {current.nativeHeight} px
            </p>
            <h2 className="mt-0.5 text-base font-semibold text-[#0B2135] dark:text-white">
              {current.id}. {current.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">Audience: {current.audience}</Badge>
            <Badge tone="teal">{current.aspectRatioLabel}</Badge>
          </div>
        </div>

        {/* Navigation, Page Selector, Expand & Download Toolbar */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
            <button
              type="button"
              onClick={goPrev}
              disabled={activeIdx === 0}
              aria-label="Previous Power BI page"
              className="inline-flex items-center gap-1 rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B2135] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#1E3A56] dark:bg-[#0A1B2B] dark:text-slate-100"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Previous
            </button>

            <label className="inline-flex min-w-0 max-w-full flex-1 items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 sm:flex-initial">
              <span className="sr-only">Select Power BI report page</span>
              <select
                aria-label="Select Power BI report page"
                value={activeIdx}
                onChange={(e) => setActiveIdx(Number(e.target.value))}
                className="w-full min-w-0 max-w-full rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B2135] dark:border-[#1E3A56] dark:bg-[#0A1B2B] dark:text-white sm:w-auto"
              >
                {pages.map((p, idx) => (
                  <option key={p.id} value={idx}>
                    {p.id}. {p.title} ({p.nativeWidth}x{p.nativeHeight})
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={goNext}
              disabled={activeIdx === pages.length - 1}
              aria-label="Next Power BI page"
              className="inline-flex items-center gap-1 rounded-lg border border-[#DBE3EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B2135] transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#1E3A56] dark:bg-[#0A1B2B] dark:text-slate-100"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isTallCanvas ? (
              <button
                type="button"
                onClick={() => setTallFitWidth((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DBE3EC] bg-[#F4F7FA] px-2.5 py-1.5 text-xs font-semibold text-[#0B2135] hover:bg-slate-200 dark:border-[#1E3A56] dark:bg-[#0A1B2B] dark:text-slate-100"
              >
                {tallFitWidth ? "Fit Full Height" : "Scrollable Fit Width"}
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setFullscreenOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#066772]"
            >
              <Maximize2 className="h-3.5 w-3.5" /> Full-Screen &amp; Zoom (1:1)
            </button>

            <a
              href={current.fullUrl}
              download={current.downloadFilename}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE3EC] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B2135] transition hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0A1B2B] dark:text-white"
            >
              <Download className="h-3.5 w-3.5" /> Download Lossless PNG
            </a>
          </div>
        </div>

        {/* Lightweight Thumbnail Strip (uses compressed WebP thumbnails — never loads all 10 4K PNGs eagerly) */}
        <div className="mt-3 flex gap-2.5 overflow-x-auto pb-2" role="tablist" aria-label="Power BI Report Pages Thumbnail Strip">
          {pages.map((p, idx) => {
            const active = activeIdx === idx;
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveIdx(idx)}
                className={`group flex w-[148px] shrink-0 flex-col rounded-lg border p-1.5 text-left transition ${
                  active
                    ? "border-[#087E8B] bg-[#087E8B]/10 ring-1 ring-[#087E8B]"
                    : "border-[#DBE3EC] bg-[#F4F7FA] hover:border-slate-300 hover:bg-white dark:border-[#1E3A56] dark:bg-[#0A1B2B] dark:hover:bg-[#10253A]"
                }`}
              >
                <div className="flex aspect-video w-full items-center justify-center overflow-hidden rounded bg-white dark:bg-[#071322]">
                  <img
                    src={p.thumbUrl}
                    alt={`Thumbnail of Page ${p.id}: ${p.title}`}
                    width={p.thumbWidth}
                    height={p.thumbHeight}
                    className="h-full w-full object-contain object-top"
                  />
                </div>
                <span className="mt-1.5 line-clamp-1 text-[11px] font-semibold text-[#0B2135] dark:text-slate-100">
                  {p.id}. {p.title}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  {p.nativeWidth}&times;{p.nativeHeight}
                </span>
              </button>
            );
          })}
        </div>

        {/* Single-Active High-Resolution Stage (Click to Expand into 1:1 / Pan Viewer) */}
        <div
          className={`group relative mt-3 overflow-hidden rounded-xl border border-[#DBE3EC] bg-[#F8FAFC] dark:border-[#1E3A56] dark:bg-[#0B2135] ${
            isTallCanvas && tallFitWidth ? "max-h-[760px] overflow-y-auto" : ""
          }`}
        >
          <button
            type="button"
            onClick={() => setFullscreenOpen(true)}
            aria-label={`Expand Page ${current.id} (${current.title}) in full-screen zoom viewer`}
            className="block w-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#22B8C9]"
          >
            <img
              key={current.fullUrl}
              src={current.fullUrl}
              alt={`Lossless Power BI Desktop capture of Page ${current.id}: ${current.title}`}
              width={current.nativeWidth}
              height={current.nativeHeight}
              style={{
                aspectRatio: `${current.nativeWidth} / ${current.nativeHeight}`,
              }}
              className={
                isTallCanvas && !tallFitWidth
                  ? "mx-auto max-h-[740px] w-auto max-w-full object-contain"
                  : "mx-auto h-auto w-full object-contain"
              }
            />
          </button>

          <div className="pointer-events-none sticky bottom-3 right-3 ml-auto mr-3 mb-2 w-fit rounded-full bg-[#071322]/90 px-3 py-1 text-[11px] font-medium text-cyan-200 opacity-90 shadow-lg ring-1 ring-white/15 backdrop-blur">
            Click snapshot to open Full-Screen Zoom &amp; Pan (1:1 {current.nativeWidth}&times;{current.nativeHeight} PNG &middot; {formatBytes(current.fileBytes)})
          </div>
        </div>

        <div className="mt-3 rounded-lg border border-[#087E8B]/30 bg-[#087E8B]/8 px-4 py-2.5 text-xs font-medium text-[#0B2135] dark:border-[#22B8C9]/35 dark:bg-[#087E8B]/20 dark:text-slate-100">
          {current.takeaway}
        </div>

        <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
          <div className="rounded-lg border border-[#DBE3EC] bg-[#F4F7FA] p-3.5 dark:border-[#1E3A56] dark:bg-[#0A1B2B]">
            <p className="font-semibold text-[#0B2135] dark:text-white">Analytical Objective</p>
            <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">{current.objective}</p>
          </div>
          <div className="rounded-lg border border-[#DBE3EC] bg-[#F4F7FA] p-3.5 dark:border-[#1E3A56] dark:bg-[#0A1B2B]">
            <p className="font-semibold text-[#087E8B] dark:text-[#22B8C9]">Visual &amp; Measure Design</p>
            <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">{current.visuals}</p>
          </div>
        </div>
      </Card>

      {/* Ten-Page Matrix + Methodology */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="min-w-0 overflow-hidden lg:col-span-8">
          <div className="border-b border-[#DBE3EC] px-4 py-3 dark:border-[#1E3A56]">
            <h2 className="text-sm font-semibold text-[#0B2135] dark:text-white">
              Eight Aggregate Report Pages &amp; Snapshot Register (Pages 1 &amp; 6 Omitted Publicly)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F7FA] text-[11px] uppercase text-slate-500 dark:bg-[#0A1B2B]">
                <tr>
                  <th className="px-4 py-2">Page</th>
                  <th className="px-4 py-2">Native Resolution</th>
                  <th className="px-4 py-2">Audience</th>
                  <th className="px-4 py-2">Analytical Objective</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E3A56]">
                {pages.map((p, idx) => (
                  <tr
                    key={p.id}
                    onClick={() => setActiveIdx(idx)}
                    className={`cursor-pointer transition hover:bg-slate-50 dark:hover:bg-[#132D46]/50 ${
                      activeIdx === idx ? "bg-[#087E8B]/8" : ""
                    }`}
                  >
                    <td className="whitespace-nowrap px-4 py-2 font-semibold text-[#087E8B] dark:text-[#22B8C9]">
                      {p.id}. {p.title}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 tabular-nums text-slate-500">
                      {p.nativeWidth}&times;{p.nativeHeight} &middot; {formatBytes(p.fileBytes)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2 text-slate-500">{p.audience}</td>
                    <td className="px-4 py-2 text-slate-600 dark:text-slate-300">{p.objective}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="min-w-0 space-y-4 p-5 text-xs leading-relaxed text-slate-600 dark:text-slate-300 lg:col-span-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0B2135] dark:text-white">
            <Database className="h-4 w-4 text-[#087E8B]" />
            Methodology &amp; Publish Pathway
          </h2>
          <p>
            <strong>Frozen Source Artifacts:</strong>{" "}
            <code className="break-all">Ford_Command_Center_Frozen_20261128.pbix</code> and{" "}
            <code className="break-all">Ford_Native_Reference.pbip</code> under{" "}
            <code className="break-all">Ford_Pricing_Intelligence_Decision_System_20261127/</code>.
          </p>
          <p>
            <strong>Model Boundaries:</strong> Live arbitrary-input Scikit-Learn scoring stays in FastAPI (<code className="break-all">/estimator</code> &amp; <code className="break-all">/fleet</code>), while Power BI houses offline semantic DAX summaries (<code className="break-all">ModelCV</code>, <code className="break-all">Holdout</code>, <code className="break-all">Importance</code>, <code className="break-all">PricingEvidence</code>).
          </p>
          <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span className="min-w-0">
              <strong>Public Cloud Data Governance Note:</strong> Pages 01 and 06 of the local 10-page Power BI report include individual scraped holdout rows and are excluded from this public cloud deployment. The 8 aggregated 4K captures shown here match our verified summary findings cleanly. Set{" "}
              <code className="break-all">NEXT_PUBLIC_POWERBI_REPORT_URL</code> only if an organization explicitly publishes to Power BI Service later.
            </span>
          </p>
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <Layers className="h-3.5 w-3.5 text-[#3478AD]" />
            <span>100% numeric parity reconciled against FastAPI `/api/v1/evidence/summary`.</span>
          </div>
        </Card>
      </div>

      <AnalyticalBrief
        question="How does the independent Power BI semantic model complement the interactive FastAPI web intelligence application?"
        evidence="Live 10-page Power BI Service report (synthetic public demo: 1,800 listings / 369 holdout) paired with verified frozen PBIX research baselines (17,811 clean rows, 0.9430 R²)."
        decision="Preserves strict deliverable separation between executive BI dashboards and dynamic Python Scikit-Learn scoring."
        limitation="Frozen .pbix/.pbip deliverables remain unchanged local offline artifacts (SHA-256: 8DF81F5E...); switch to 4K Archive Inspector for offline high-resolution captures."
        nextAction="Interact directly with the 10 Power BI pages above or open the dedicated portal at ford-bi-showcase.vercel.app."
      />
        </>
      )}

      {fullscreenOpen ? (
        <PowerBiFullscreenModal
          pages={pages}
          activeIdx={activeIdx}
          onSelectIndex={setActiveIdx}
          onClose={() => setFullscreenOpen(false)}
        />
      ) : null}
    </div>
  );
}
