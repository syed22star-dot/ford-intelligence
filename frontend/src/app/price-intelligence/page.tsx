"use client";

import React, { Suspense } from "react";
import { Card } from "@/components/ui/Primitives";
import { PriceIntelligenceWorkspace } from "@/components/workspaces/PriceIntelligenceWorkspace";

export default function PriceIntelligencePage() {
  return (
    <Suspense fallback={<Card className="h-96 animate-pulse p-6" />}>
      <PriceIntelligenceWorkspace defaultTab="estimator" />
    </Suspense>
  );
}
