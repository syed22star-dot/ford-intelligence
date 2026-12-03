import React, { Suspense } from "react";
import { ShowroomExperienceClient } from "@/components/three/ShowroomExperienceClient";

export default function ImmersiveShowroomPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[100dvh] w-full items-center justify-center bg-[#080D14] text-sm font-medium text-cyan-200">
          Loading Ford Immersive 3D Showroom...
        </div>
      }
    >
      <ShowroomExperienceClient />
    </Suspense>
  );
}
