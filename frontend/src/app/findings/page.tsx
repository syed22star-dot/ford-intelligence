"use client";

import React, { Suspense } from "react";
import { Card } from "@/components/ui/Primitives";
import { ResearchWorkspace } from "@/components/workspaces/ResearchWorkspace";

export default function FindingsAliasPage() {
  return (
    <Suspense fallback={<Card className="h-96 animate-pulse p-6" />}>
      <ResearchWorkspace defaultTab="findings" />
    </Suspense>
  );
}
