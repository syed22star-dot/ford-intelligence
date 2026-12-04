"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  BookOpen,
  Calculator,
  Car,
  ChevronRight,
  Compass,
  FileSpreadsheet,
  GitCompare,
  HelpCircle,
  Layers,
  Menu,
  Moon,
  PieChart,
  Scale,
  ShieldCheck,
  Sun,
  X,
  Zap,
} from "lucide-react";
import { useIntelligence } from "@/context/IntelligenceContext";
import { ModuleGuideModal } from "@/components/layout/ModuleGuideModal";
import { FordBrandEmblem } from "@/components/ui/FordBrandEmblem";
import { AUTHOR_PROFILE } from "@/lib/authorProfile";
import { stopAllActiveVehicleAudio } from "@/lib/engineAudio";
import { cn } from "@/lib/format";

const NAV_GROUPS = [
  {
    label: "1. Market & Econometrics",
    items: [
      { href: "/", label: "Executive Overview", icon: Compass },
      { href: "/market", label: "Market Terminal", icon: BarChart3 },
      { href: "/statistics", label: "Econometric Analytics", icon: Activity },
      { href: "/compare", label: "Comparison Studio", icon: GitCompare },
    ],
  },
  {
    label: "2. Valuation & Risk Desk",
    items: [
      { href: "/estimator", label: "Price Estimator", icon: Calculator },
      { href: "/deal-analyzer", label: "Deal & Anomaly Desk", icon: Scale },
      { href: "/lab", label: "Model Risk Lab", icon: Layers },
    ],
  },
  {
    label: "3. Research & Governance",
    items: [
      { href: "/fleet", label: "Fleet Pricing Studio", icon: FileSpreadsheet },
      { href: "/findings", label: "Executive Findings", icon: BookOpen },
      { href: "/governance", label: "Governance & Licenses", icon: ShieldCheck },
    ],
  },
  {
    label: "4. Independent BI",
    items: [
      { href: "/bi-reports", label: "Power BI Reports", icon: PieChart },
    ],
  },
  {
    label: "5. 3D Appendix (Optional)",
    items: [
      { href: "/showroom", label: "3D Model Catalog", icon: Car },
      { href: "/showroom/experience", label: "Interactive 3D Stage", icon: Layers },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const {
    selectedModel,
    compareModels,
    activeFilterCount,
    darkMode,
    toggleDarkMode,
    lightweightMode,
    lightweightReason,
    toggleLightweightMode,
    backendStatus,
    retryBackendWarmup,
  } = useIntelligence();

  // Silence any running engine/showroom audio immediately when switching routes or workspaces
  useEffect(() => {
    stopAllActiveVehicleAudio();
  }, [pathname]);

  if (pathname?.startsWith("/showroom/experience")) {
    return <>{children}</>;
  }

  const renderNav = (onSelect?: () => void) => (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Primary navigation">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <p className="px-3 text-[11px] font-bold uppercase tracking-widest text-slate-600 dark:text-slate-300">
            {group.label}
          </p>
          <ul className="mt-1.5 space-y-1">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onSelect}
                    className={cn(
                      "flex items-center justify-between rounded-lg px-3 py-2 text-[13.5px] font-semibold transition-colors",
                      active
                        ? "bg-[#087E8B] text-white shadow-sm"
                        : "text-slate-800 hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-[#132D46]"
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.href === "/compare" ? (
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[10px] tabular-nums",
                          active
                            ? "bg-white/20 text-white"
                            : "bg-slate-200/70 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        )}
                      >
                        {compareModels.length}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-[#0B2135] dark:bg-[#071421] dark:text-slate-100 lg:flex">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden w-[252px] shrink-0 flex-col border-r border-[#DBE3EC] bg-white dark:border-[#1E3A56] dark:bg-[#0B1D2E] lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="border-b border-[#DBE3EC] px-4 py-4 dark:border-[#1E3A56]">
          <Link href="/" className="flex items-center gap-2.5">
            <FordBrandEmblem size="md" />
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-tight text-[#0B2135] dark:text-white">
                FORD INTELLIGENCE
              </p>
              <p className="text-[11px] font-semibold text-[#066873] dark:text-[#4DD4E2]">
                Pricing Decision Support
              </p>
            </div>
          </Link>
        </div>

        {renderNav()}

        <div className="border-t border-[#DBE3EC] p-3.5 text-xs text-slate-700 dark:border-[#1E3A56] dark:text-slate-200">
          <div className="flex items-center justify-between">
            <span className="font-medium">Active model</span>
            <span className="font-bold text-[#0B2135] dark:text-white">{selectedModel}</span>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="font-medium">Market filters</span>
            <span className="font-bold tabular-nums text-[#066873] dark:text-[#4DD4E2]">
              {activeFilterCount > 0 ? `${activeFilterCount} active` : "Demo Explorer"}
            </span>
          </div>
          <div className="mt-2.5 rounded-lg border border-[#003478]/30 bg-[#003478]/8 px-3 py-2 dark:border-[#4DD4E2]/35 dark:bg-[#087E8B]/20">
            <p className="text-[11.5px] font-bold leading-snug text-[#003478] dark:text-white">
              {AUTHOR_PROFILE.creditBadge}
            </p>
            <p className="mt-0.5 text-[11px] font-bold uppercase tracking-wide text-[#066873] dark:text-[#4DD4E2]">
              {AUTHOR_PROFILE.roleShort}
            </p>
          </div>
          <p className="mt-2 text-[11px] font-medium leading-snug text-slate-600 dark:text-slate-300">
            Independent automotive analytics product. Not affiliated with Ford Motor Company.
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0B2135]/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col bg-white shadow-xl dark:bg-[#0B1D2E]">
            <div className="flex items-center justify-between border-b border-[#DBE3EC] px-4 py-3.5 dark:border-[#1E3A56]">
              <span className="flex items-center gap-2 text-sm font-bold tracking-tight text-[#0B2135] dark:text-white">
                <FordBrandEmblem size="sm" />
                FORD INTELLIGENCE
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNav(() => setMobileOpen(false))}
          </aside>
        </div>
      ) : null}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-b border-[#DBE3EC] bg-white/95 px-4 py-2.5 backdrop-blur-sm dark:border-[#1E3A56] dark:bg-[#0B1D2E]/95 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex items-center justify-center rounded-md border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-slate-800 dark:text-slate-100">
              <span className="font-bold text-[#0B2135] dark:text-white">
                Public Cloud Analytics
              </span>
              <span className="text-slate-500 dark:text-slate-400">|</span>
              <span>Aggregate Research + Synthetic Demo</span>
              <span className="hidden text-slate-500 dark:text-slate-400 sm:inline">·</span>
              <span className="hidden text-slate-700 dark:text-slate-200 xl:inline">
                Source: Kaggle &ldquo;100,000 UK Used Car Data set&rdquo; (Aditya Desai)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/showroom/${selectedModel.toLowerCase().replace(/\+/g, "-plus").replace(/[^a-z0-9]+/g, "-")}`}
              className="hidden items-center gap-1 rounded-md border border-[#DBE3EC] bg-[#F4F7FA] px-2.5 py-1 text-xs font-medium text-[#0B2135] hover:border-[#087E8B] dark:border-[#1E3A56] dark:bg-[#132D46] dark:text-slate-200 sm:inline-flex"
            >
              <span>Focus: {selectedModel}</span>
              <ChevronRight className="h-3.5 w-3.5 text-[#087E8B]" />
            </Link>
            <button
              type="button"
              onClick={toggleLightweightMode}
              title={
                lightweightReason
                  ? `Lightweight 3D (${lightweightReason}) — click to toggle full 3D assets`
                  : "Toggle Lightweight Mode (skips heavy GLB downloads on slow/mobile connections)"
              }
              aria-pressed={lightweightMode}
              className={cn(
                "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold transition",
                lightweightMode
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200"
                  : "border-[#DBE3EC] bg-white text-slate-700 hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#132D46] dark:text-slate-200"
              )}
            >
              <Zap className="h-3.5 w-3.5 text-[#087E8B] dark:text-[#4DD4E2]" />
              <span>{lightweightMode ? "Lite 3D" : "Full 3D"}</span>
            </button>
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="inline-flex items-center gap-1 rounded-md border border-[#DBE3EC] bg-white px-2.5 py-1 text-xs font-semibold text-[#087E8B] transition hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#132D46] dark:text-[#4DD4E2]"
              title="How to Use Ford Intelligence — 15-Module Field Guide"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Module Guide</span>
            </button>
            <button
              type="button"
              onClick={toggleDarkMode}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#DBE3EC] bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#132D46] dark:text-slate-200"
              aria-label="Toggle color theme"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{darkMode ? "Light" : "Dark"}</span>
            </button>
          </div>
        </header>

        {backendStatus !== "ready" ? (
          <div
            role="status"
            className={cn(
              "flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs font-medium sm:px-6",
              backendStatus === "waking"
                ? "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-100"
                : "border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-700/60 dark:bg-rose-950/50 dark:text-rose-100"
            )}
          >
            <span>
              {backendStatus === "waking"
                ? "Waking up analytical ML engine (Render free tier cold start takes ~30–60s after idle). Requests retry automatically."
                : "Analytical backend did not respond yet. Verify API URL configuration or wake the Render service."}
            </span>
            <button
              type="button"
              onClick={retryBackendWarmup}
              className="rounded-md border border-current/25 bg-white/70 px-2.5 py-0.5 text-[11px] font-bold hover:bg-white dark:bg-black/25 dark:hover:bg-black/40"
            >
              Retry Connection
            </button>
          </div>
        ) : null}

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
      <ModuleGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
