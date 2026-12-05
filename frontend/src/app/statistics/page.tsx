"use client";

import React, { Suspense } from "react";
import { Card } from "@/components/ui/Primitives";
import { MarketAnalyticsWorkspace } from "@/components/workspaces/MarketAnalyticsWorkspace";

export default function StatisticsAliasPage() {
  return (
    <Suspense fallback={<Card className="h-96 animate-pulse p-6" />}>
      <MarketAnalyticsWorkspace defaultTab="statistical" />
    </Suspense>
  );
}
