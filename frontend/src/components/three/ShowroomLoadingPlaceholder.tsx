"use client";

import React, { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

/**
 * Lightweight (<0.2ms mount) brushed plinth glow halo mounted inside <Suspense>
 * without any boxy wireframe meshes or spinning wheel geometry ghosting behind models.
 */
export function ShowroomLoadingPlaceholder({ accentHex = "#22B8C9" }: { accentHex?: string }) {
  const pulseRef = useRef<THREE.Mesh | null>(null);

  useEffect(() => {
    const mesh = pulseRef.current;
    return () => {
      mesh?.geometry?.dispose();
      const mat = mesh?.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else {
        mat?.dispose();
      }
    };
  }, []);

  useFrame(({ clock }) => {
    if (!pulseRef.current) return;
    const s = 1 + Math.sin(clock.elapsedTime * 3.0) * 0.02;
    pulseRef.current.scale.set(s, s, 1);
  });

  return (
    <mesh ref={pulseRef} position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[2.12, 2.22, 64]} />
      <meshBasicMaterial color={accentHex} transparent opacity={0.42} />
    </mesh>
  );
}
