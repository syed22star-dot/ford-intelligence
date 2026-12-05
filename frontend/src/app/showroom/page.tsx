"use client";

import React, { Suspense } from "react";
import { Card } from "@/components/ui/Primitives";
import { VehicleExplorerWorkspace } from "@/components/workspaces/VehicleExplorerWorkspace";

export default function ShowroomAliasPage() {
  return (
    <Suspense fallback={<Card className="h-96 animate-pulse p-6" />}>
      <VehicleExplorerWorkspace defaultTab="catalog" />
    </Suspense>
  );
}
