"use client";

import React, { useId } from "react";
import { cn } from "@/lib/format";

/**
 * Neutral independent automotive telemetry crest ("FI" — Ford Intelligence).
 * Intentionally avoids OEM trademark ovals while providing balanced contrast across light/dark headers.
 */
export function FordBrandEmblem({
  size = "md",
  className,
}: {
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const gradId = `fi-shield-${uid}`;
  const dims =
    size === "xs"
      ? "h-5 w-8"
      : size === "sm"
        ? "h-6 w-10"
        : size === "lg"
          ? "h-10 w-16"
          : "h-8 w-12";

  return (
    <svg
      viewBox="0 0 96 64"
      role="img"
      aria-label="Ford Intelligence Independent Emblem"
      className={cn(dims, "shrink-0 drop-shadow-sm", className)}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0B2135" />
          <stop offset="100%" stopColor="#087E8B" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="4"
        width="92"
        height="56"
        rx="14"
        fill={`url(#${gradId})`}
        stroke="#4DD4E2"
        strokeWidth="2.5"
      />
      <path
        d="M16 44 A 32 32 0 0 1 80 44"
        fill="none"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <text
        x="48"
        y="41"
        textAnchor="middle"
        fontFamily="system-ui, -apple-system, sans-serif"
        fontWeight="800"
        fontSize="26"
        letterSpacing="1.8"
        fill="#FFFFFF"
      >
        FI
      </text>
    </svg>
  );
}
