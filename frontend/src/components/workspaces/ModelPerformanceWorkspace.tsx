"use client";

import React from "react";
import { SectionHeader } from "@/components/ui/Primitives";
import { ModelPerformanceSection } from "@/components/model-performance/ModelPerformanceSection";

export function ModelPerformanceWorkspace() {
  return (
    <div className="space-y-6">
      <SectionHeader
        title="Model Performance"
        description="Evaluate model accuracy (R², MAE, RMSE), strict comparable coverage benchmarks, permutation importance, and segment-level prediction limits."
      />
      <ModelPerformanceSection embedded />
    </div>
  );
}
