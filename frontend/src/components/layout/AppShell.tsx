"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  Calculator,
  Car,
  Compass,
  Gauge,
  Menu,
  Moon,
  PieChart,
  Sun,
  X,
  Zap,
} from "lucide-react";
import { useIntelligence } from "@/context/IntelligenceContext";
import { FordBrandEmblem } from "@/components/ui/FordBrandEmblem";
import { AUTHOR_PROFILE } from "@/lib/authorProfile";
import { stopAllActiveVehicleAudio } from "@/lib/engineAudio";
import { cn } from "@/lib/format";

const PRIMARY_NAV = [
  {
    href: "/",
    label: "Overview",
    icon: Compass,
    matches: ["/"],
  },
  {
    href: "/market",
    label: "Market Analytics",
    icon: BarChart3,
    matches: ["/market", "/statistics"],
  },
  {
    href: "/price-intelligence",
    label: "Price Intelligence",
    icon: Calculator,
    matches: ["/price-intelligence", "/estimator", "/deal-analyzer", "/fleet"],
  },
  {
    href: "/model-performance",
    label: "Model Performance",
    icon: Gauge,
    matches: ["/model-performance", "/lab"],
  },
  {
    href: "/power-bi",
    label: "Power BI",
    icon: PieChart,
    matches: ["/power-bi", "/bi-reports"],
  },
  {
    href: "/vehicles",
    label: "Vehicle Explorer",
    icon: Car,
    matches: ["/vehicles", "/showroom", "/compare"],
  },
];

const SECONDARY_NAV = [
  {
    href: "/research",
    label: "Research & Methodology",
    icon: BookOpen,
    matches: ["/research", "/findings", "/governance"],
  },
];

function isRouteActive(pathname: string | null, matches: string[]): boolean {
  if (!pathname) return false;
  return matches.some((m) => (m === "/" ? pathname === "/" : pathname.startsWith(m)));
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const {
    darkMode,
    toggleDarkMode,
    lightweightMode,
    lightweightReason,
    toggleLightweightMode,
    backendStatus,
    retryBackendWarmup,
  } = useIntelligence();

  useEffect(() => {
    stopAllActiveVehicleAudio();
  }, [pathname]);

  if (pathname?.startsWith("/showroom/experience")) {
    return <>{children}</>;
  }

  const renderNav = (onSelect?: () => void) => (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Primary navigation">
      <div>
        <p className="px-3 text-[11px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
          Workspace
        </p>
        <ul className="mt-2 space-y-1">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(pathname, item.matches);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onSelect}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13.5px] font-semibold transition-colors",
                    active
                      ? "bg-[#087E8B] text-white shadow-xs"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#132D46]"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      <div>
        <p className="px-3 text-[11px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
          Reference
        </p>
        <ul className="mt-2 space-y-1">
          {SECONDARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(pathname, item.matches);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onSelect}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[13.5px] font-semibold transition-colors",
                    active
                      ? "bg-[#087E8B] text-white shadow-xs"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[#132D46]"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-[#0B2135] dark:bg-[#071421] dark:text-slate-100 lg:flex">
      {/* Desktop Navigation Rail (6 Primary + 1 Secondary) */}
      <aside className="hidden w-[240px] shrink-0 flex-col border-r border-[#DBE3EC] bg-white dark:border-[#1E3A56] dark:bg-[#0B1D2E] lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="border-b border-[#DBE3EC] px-4 py-4 dark:border-[#1E3A56]">
          <Link href="/" className="flex items-center gap-2.5">
            <FordBrandEmblem size="md" />
            <div className="min-w-0">
              <p className="text-sm font-bold tracking-tight text-[#0B2135] dark:text-white">
                FORD INTELLIGENCE
              </p>
              <p className="text-[11px] font-medium text-[#066873] dark:text-[#4DD4E2]">
                Market &amp; Valuation Analytics
              </p>
            </div>
          </Link>
        </div>

        {renderNav()}

        <div className="border-t border-[#DBE3EC] px-4 py-3.5 text-xs text-slate-600 dark:border-[#1E3A56] dark:text-slate-300">
          <p className="font-semibold text-[#0B2135] dark:text-white">{AUTHOR_PROFILE.fullName}</p>
          <p className="text-[11px] text-[#066873] dark:text-[#4DD4E2]">{AUTHOR_PROFILE.roleShort}</p>
          <p className="mt-1.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
            Independent analytics portfolio. Not affiliated with Ford Motor Company.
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
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[#DBE3EC] bg-white/95 px-4 py-2.5 backdrop-blur-sm dark:border-[#1E3A56] dark:bg-[#0B1D2E]/95 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex items-center justify-center rounded-md border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="text-[13px] font-medium text-slate-600 dark:text-slate-300">
              <span className="font-semibold text-[#0B2135] dark:text-white">Ford Market Intelligence</span>
              <span className="hidden sm:inline"> · Historical UK Research &amp; Public Demo Explorer</span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLightweightMode}
              title={
                lightweightReason
                  ? `Lite 3D (${lightweightReason}) — click to toggle full 3D assets`
                  : "Toggle Lightweight 3D mode"
              }
              aria-pressed={lightweightMode}
              className={cn(
                "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition",
                lightweightMode
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200"
                  : "border-[#DBE3EC] bg-white text-slate-700 hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#132D46] dark:text-slate-200"
              )}
            >
              <Zap className="h-3.5 w-3.5 text-[#087E8B] dark:text-[#4DD4E2]" />
              <span>{lightweightMode ? "Lite 3D" : "Full 3D"}</span>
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
                ? "Waking up analytical ML service (cold start takes ~30–60s). Historical research KPIs remain visible below while live APIs reconnect."
                : "Analytical backend did not respond yet. Retry connection or explore static research summaries."}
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

        <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
