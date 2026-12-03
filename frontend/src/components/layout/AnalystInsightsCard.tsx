"use client";

import React from "react";
import { Award, CheckCircle2 } from "lucide-react";
import { ANALYST_TAKEAWAYS, AUTHOR_PROFILE } from "@/lib/authorProfile";
import { Badge, Card } from "@/components/ui/Primitives";
import { FordBrandEmblem } from "@/components/ui/FordBrandEmblem";

export function AnalystInsightsCard({
  compact = false,
}: {
  compact?: boolean;
}) {
  const items = compact ? ANALYST_TAKEAWAYS.slice(0, 4) : ANALYST_TAKEAWAYS;

  return (
    <Card className="border-t-4 border-t-[#003478] p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DBE3EC] pb-4 dark:border-[#1E3A56]">
        <div className="flex min-w-0 items-center gap-3.5">
          <FordBrandEmblem size="lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex max-w-full flex-wrap items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#066873] dark:text-[#4DD4E2]">
                <Award className="h-4 w-4 shrink-0" /> {AUTHOR_PROFILE.creditBadge}
              </span>
              <Badge tone="blue" className="text-xs font-bold">
                {AUTHOR_PROFILE.role}
              </Badge>
            </div>
            <h2 className="mt-1.5 text-lg font-bold text-[#0B2135] dark:text-white sm:text-xl">
              Key Analytical Points &amp; Decision Design &mdash; by {AUTHOR_PROFILE.fullName}
            </h2>
            <p className="mt-1 text-sm font-medium leading-relaxed text-slate-800 dark:text-slate-100">
              {AUTHOR_PROFILE.workstreamSummary}
            </p>
          </div>
        </div>
      </div>

      <div className={`mt-4 grid gap-3.5 ${compact ? "md:grid-cols-2" : "md:grid-cols-2 lg:grid-cols-3"}`}>
        {items.map((pt) => (
          <div
            key={pt.id}
            className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-4 dark:border-[#244464] dark:bg-[#0A1B2B]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#066873] dark:text-[#4DD4E2]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> {pt.tag}
              </span>
            </div>
            <h3 className="mt-1.5 text-[14px] font-bold text-[#0B2135] dark:text-white">{pt.title}</h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-800 dark:text-slate-100">{pt.detail}</p>
          </div>
        ))}
      </div>
    </Card>
  );
}
