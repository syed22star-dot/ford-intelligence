"use client";

import React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, RefreshCw } from "lucide-react";
import { cn } from "@/lib/format";

export function Card({
  children,
  className,
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-xl border border-[#DBE3EC] bg-white shadow-[0_1px_2px_rgba(11,33,53,0.04)] dark:border-[#1E3A56] dark:bg-[#0D2236]",
        className
      )}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: "neutral" | "teal" | "blue" | "amber" | "green" | "red";
  className?: string;
}) {
  const styles: Record<string, string> = {
    neutral: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/70 dark:text-slate-300 dark:border-slate-700",
    teal: "bg-[#087E8B]/10 text-[#087E8B] border-[#087E8B]/25 dark:bg-[#22B8C9]/15 dark:text-[#4DD4E2] dark:border-[#22B8C9]/30",
    blue: "bg-[#3478AD]/10 text-[#255C8A] border-[#3478AD]/25 dark:bg-[#60A5FA]/15 dark:text-[#93C5FD] dark:border-[#60A5FA]/30",
    amber: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
    green: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
    red: "bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60",
  };
  return (
    <span
      className={cn(
        "inline-flex max-w-full shrink-0 items-center gap-1 whitespace-normal rounded-md border px-2.5 py-0.5 text-left text-xs font-semibold leading-4 sm:whitespace-nowrap",
        styles[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function KpiCard({
  label,
  value,
  subvalue,
  badge,
  tone = "neutral",
}: {
  label: string;
  value: string;
  subvalue?: string;
  badge?: string;
  tone?: "neutral" | "teal" | "blue" | "amber" | "green" | "red";
}) {
  return (
    <Card className="p-4 transition-colors hover:border-[#087E8B]/40">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
          {label}
        </p>
        {badge ? <Badge tone={tone}>{badge}</Badge> : null}
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight text-[#0B2135] tabular-nums dark:text-white sm:text-[26px]">
        {value}
      </p>
      {subvalue ? (
        <p className="mt-1.5 text-[13px] font-medium leading-snug text-slate-700 dark:text-slate-200">{subvalue}</p>
      ) : null}
    </Card>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-[#DBE3EC] pb-4 dark:border-[#1E3A56] lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0 max-w-3xl">
        {eyebrow ? (
          <p className="text-xs font-bold uppercase tracking-widest text-[#066873] dark:text-[#4DD4E2]">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0B2135] dark:text-white sm:text-[28px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1.5 text-[15px] leading-relaxed text-slate-800 dark:text-slate-100">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function NoticeBanner({
  tone = "info",
  title,
  children,
  onRetry,
}: {
  tone?: "info" | "amber" | "red" | "green";
  title?: string;
  children: React.ReactNode;
  onRetry?: () => void;
}) {
  const icons = {
    info: <Info className="h-4 w-4 shrink-0 text-[#3478AD]" />,
    amber: <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />,
    red: <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />,
    green: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />,
  };
  const styles = {
    info: "border-[#3478AD]/25 bg-[#3478AD]/5 text-slate-700 dark:text-slate-200",
    amber: "border-amber-200 bg-amber-50/80 text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200",
    red: "border-rose-200 bg-rose-50/80 text-rose-950 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200",
    green: "border-emerald-200 bg-emerald-50/80 text-emerald-950 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200",
  };
  return (
    <div className={cn("flex min-w-0 items-start justify-between gap-3 rounded-lg border px-4 py-3 text-[13.5px] leading-relaxed", styles[tone])}>
      <div className="flex min-w-0 items-start gap-2.5">
        <div className="mt-0.5 shrink-0">{icons[tone]}</div>
        <div className="min-w-0">
          {title ? <p className="font-bold">{title}</p> : null}
          <div className="min-w-0">{children}</div>
        </div>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-current/25 px-3 py-1 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      ) : null}
    </div>
  );
}

export function AnalyticalBrief({
  question,
  evidence,
  decision,
  limitation,
  nextAction,
  defaultOpen = false,
}: {
  question: string;
  evidence: string;
  decision: string;
  limitation: string;
  nextAction: string;
  defaultOpen?: boolean;
}) {
  return (
    <details
      open={defaultOpen}
      className="mt-3 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] text-[13px] dark:border-[#244464] dark:bg-[#0A1B2B]"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 font-semibold text-[#0B2135] hover:text-[#087E8B] dark:text-slate-100 dark:hover:text-[#4DD4E2]">
        <span>
          <strong className="text-[#066873] dark:text-[#4DD4E2]">Decision Context:</strong> {question}
        </span>
        <span className="shrink-0 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          Expand details
        </span>
      </summary>
      <div className="grid gap-3 border-t border-[#CBD5E1] px-3.5 py-3 text-slate-800 sm:grid-cols-2 dark:border-[#244464] dark:text-slate-100">
        <div>
          <p className="font-bold text-[#0B2135] dark:text-white">Evidence Provided</p>
          <p className="mt-0.5 leading-relaxed">{evidence}</p>
        </div>
        <div>
          <p className="font-bold text-[#066873] dark:text-[#4DD4E2]">Decision Supported</p>
          <p className="mt-0.5 leading-relaxed">{decision}</p>
        </div>
        <div>
          <p className="font-bold text-amber-800 dark:text-amber-300">Limitations</p>
          <p className="mt-0.5 leading-relaxed">{limitation}</p>
        </div>
        <div>
          <p className="font-bold text-[#255C8A] dark:text-[#60A5FA]">Recommended Next Action</p>
          <p className="mt-0.5 leading-relaxed">{nextAction}</p>
        </div>
      </div>
    </details>
  );
}

export interface TabOption<T extends string> {
  id: T;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
}

export function TabBar<T extends string>({
  tabs,
  activeTab,
  onChange,
  ariaLabel = "Section tabs",
}: {
  tabs: ReadonlyArray<TabOption<T>>;
  activeTab: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex flex-wrap gap-1.5 border-b border-[#DBE3EC] pb-2.5 dark:border-[#1E3A56]"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-semibold transition-colors",
              active
                ? "bg-[#087E8B] text-white shadow-xs"
                : "border border-[#DBE3EC] bg-white text-slate-700 hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0F2337] dark:text-slate-200 dark:hover:bg-[#132D46]"
            )}
          >
            {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" /> : null}
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ExpandablePanel({
  title,
  summaryHint = "Show methodology & details",
  defaultOpen = false,
  children,
}: {
  title: string;
  summaryHint?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details
      open={defaultOpen}
      className="rounded-xl border border-[#DBE3EC] bg-white dark:border-[#1E3A56] dark:bg-[#0D2236]"
    >
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13.5px] font-semibold text-[#0B2135] hover:text-[#087E8B] dark:text-white dark:hover:text-[#4DD4E2]">
        <span className="min-w-0">{title}</span>
        <span className="text-xs font-medium text-slate-500 dark:text-slate-300">
          {summaryHint}
        </span>
      </summary>
      <div className="border-t border-[#DBE3EC] px-4 py-3.5 text-[13.5px] leading-relaxed text-slate-700 dark:border-[#1E3A56] dark:text-slate-200">
        {children}
      </div>
    </details>
  );
}
