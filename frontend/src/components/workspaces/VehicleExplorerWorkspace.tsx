"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Box, Car, GitCompare, ShieldCheck } from "lucide-react";
import { Card, SectionHeader, TabBar } from "@/components/ui/Primitives";
import { ShowroomCatalogSection } from "@/components/vehicles/ShowroomCatalogSection";
import { CompareSection } from "@/components/vehicles/CompareSection";
import { useIntelligence } from "@/context/IntelligenceContext";
import { modelToSlug } from "@/lib/format";

export type VehicleTab = "catalog" | "compare" | "theater";

export function VehicleExplorerWorkspace({
  defaultTab = "catalog",
}: {
  defaultTab?: VehicleTab;
}) {
  const searchParams = useSearchParams();
  const qTab = searchParams.get("tab") as VehicleTab | null;
  const resolved: VehicleTab =
    qTab && ["catalog", "compare", "theater"].includes(qTab) ? qTab : defaultTab;

  const [activeTab, setActiveTab] = useState<VehicleTab>(resolved);
  const { selectedModel, lightweightMode, toggleLightweightMode } = useIntelligence();

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Vehicle Explorer"
        description="Browse all 23 Ford vehicle profiles, compare models side-by-side, or inspect lazy-loaded 3D models."
      />

      <TabBar
        ariaLabel="Vehicle Explorer views"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: "catalog", label: "3D Showroom (23 Models)", icon: Car },
          { id: "compare", label: "Vehicle Comparison", icon: GitCompare },
          { id: "theater", label: "Immersive Theater", icon: Box },
        ]}
      />

      {activeTab === "catalog" ? <ShowroomCatalogSection embedded /> : null}

      {activeTab === "compare" ? <CompareSection embedded /> : null}

      {activeTab === "theater" ? (
        <div className="grid gap-5 lg:grid-cols-12">
          <Card className="p-6 lg:col-span-7">
            <p className="text-xs font-bold uppercase tracking-widest text-[#066873] dark:text-[#4DD4E2]">
              Interactive 3D Stage
            </p>
            <h2 className="mt-1.5 text-xl font-bold text-[#0B2135] dark:text-white">
              Multi-Room 3D Vehicle Stage &amp; Cockpit View
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              Inspect 23 validated GLB meshes across 4 architectural rooms with exterior camera presets,
              closed-loop driving preview, and interior cockpit cameras on Focus and Mustang. Heavy 3D
              assets load strictly on demand.
            </p>

            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/showroom/experience"
                className="inline-flex items-center gap-2 rounded-lg bg-[#087E8B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#066873]"
              >
                <Box className="h-4 w-4" /> Launch Immersive 3D Theater <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href={`/showroom/${modelToSlug(selectedModel)}`}
                className="inline-flex items-center gap-2 rounded-lg border border-[#DBE3EC] bg-white px-4 py-2.5 text-sm font-semibold text-[#0B2135] hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#132D46] dark:text-white"
              >
                Open {selectedModel} 3D Profile
              </Link>
            </div>
          </Card>

          <Card className="space-y-4 p-6 lg:col-span-5">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#087E8B]" />
              <div>
                <h3 className="text-sm font-bold text-[#0B2135] dark:text-white">
                  Performance &amp; Asset Mode
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Current setting: <strong>{lightweightMode ? "Lightweight Mode (Fast)" : "Full 3D Mode"}</strong>.
                  Lightweight mode skips automatic multi-MB mesh and audio downloads until you explicitly open a 3D view.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleLightweightMode}
              className="rounded-lg border border-[#DBE3EC] px-3.5 py-2 text-xs font-semibold text-[#0B2135] hover:bg-slate-50 dark:border-[#1E3A56] dark:text-white dark:hover:bg-[#132D46]"
            >
              {lightweightMode ? "Switch to Full 3D Mode" : "Switch to Lightweight Mode"}
            </button>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
