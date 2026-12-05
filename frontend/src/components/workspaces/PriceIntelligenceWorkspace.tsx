"use client";

import React, { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Calculator, FileSpreadsheet, Scale, TrendingUp } from "lucide-react";
import { SectionHeader, TabBar } from "@/components/ui/Primitives";
import { EstimatorSection } from "@/components/valuation/EstimatorSection";
import { DealAnalyzerSection } from "@/components/valuation/DealAnalyzerSection";
import { FleetSection } from "@/components/fleet/FleetSection";

export type PriceTab = "estimator" | "deal-analyzer" | "sensitivity" | "fleet";

const VALID_TABS: ReadonlySet<PriceTab> = new Set([
  "estimator",
  "deal-analyzer",
  "sensitivity",
  "fleet",
]);

export function PriceIntelligenceWorkspace({
  defaultTab = "estimator",
}: {
  defaultTab?: PriceTab;
}) {
  const searchParams = useSearchParams();
  const qTab = searchParams.get("tab") as PriceTab | null;
  const resolved: PriceTab = qTab && VALID_TABS.has(qTab) ? qTab : defaultTab;
  const [activeTab, setActiveTab] = useState<PriceTab>(resolved);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Price Intelligence"
        description="Estimate historical asking prices, audit deal fairness against exact 6-feature peers, test mileage sensitivity, and batch-score fleet lists."
      />

      <TabBar
        ariaLabel="Price Intelligence tools"
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: "estimator", label: "Price Estimator", icon: Calculator },
          { id: "deal-analyzer", label: "Deal Analyzer", icon: Scale },
          { id: "sensitivity", label: "Sensitivity Analysis", icon: TrendingUp },
          { id: "fleet", label: "Fleet Pricing", icon: FileSpreadsheet },
        ]}
      />

      {activeTab === "estimator" ? (
        <EstimatorSection
          embedded
          mode="estimator"
          onSwitchToDealAnalyzer={() => setActiveTab("deal-analyzer")}
        />
      ) : null}

      {activeTab === "deal-analyzer" ? <DealAnalyzerSection embedded /> : null}

      {activeTab === "sensitivity" ? (
        <EstimatorSection
          embedded
          mode="sensitivity"
          onSwitchToDealAnalyzer={() => setActiveTab("deal-analyzer")}
        />
      ) : null}

      {activeTab === "fleet" ? <FleetSection embedded /> : null}
    </div>
  );
}
