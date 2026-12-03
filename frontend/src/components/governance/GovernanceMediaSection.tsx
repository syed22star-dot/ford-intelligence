"use client";

import React from "react";
import { Camera, ExternalLink, Terminal } from "lucide-react";
import photoManifest from "../../../public/assets/photos/manifest.json";
import { Badge, Card } from "@/components/ui/Primitives";
import type { VehiclesCatalogResponse } from "@/lib/types";

type PhotoItem = {
  file: string;
  wikimedia_title: string;
  source_url: string;
  author: string;
  license: string;
  dimensions: string;
};

const PHOTOS = Object.entries(photoManifest as Record<string, PhotoItem>);

export function GovernanceMediaSection({
  registrySummary,
}: {
  registrySummary?: VehiclesCatalogResponse["registry_summary"];
}) {
  const localGlbs = registrySummary?.local_glb_bundled ?? 0;
  const linked = registrySummary?.linked_candidates_models ?? registrySummary?.verified_free_cc_by_models ?? 16;
  const finalAccepted = registrySummary?.final_accepted_models ?? 0;
  const conditionalGlb = registrySummary?.conditional_glb_models ?? 0;
  const rejectedGlb = registrySummary?.rejected_glb_models ?? 0;
  const tierB = registrySummary?.tier_b_requires_clearance_models ?? 10;
  const pendingCount = registrySummary?.pending_acquisition_models ?? 7;

  return (
    <div className="min-w-0 space-y-5 overflow-hidden">
      {/* Local 3D Sync CLI & Credential Protocol — Isolated inside Governance */}
      <Card className="min-w-0 overflow-hidden p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0B2135] dark:text-white">
              <Terminal className="h-4 w-4 text-[#087E8B]" />
              Native 3D Model Sync &amp; Credential Protocol (Developer Governance)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              All API tokens remain server-side in local environment variables and are never committed or shipped in frontend code.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Badge tone="teal">{localGlbs} / 23 Validated GLBs</Badge>
            <Badge tone={finalAccepted > 0 ? "green" : "amber"}>{finalAccepted} Final Accepted</Badge>
          </div>
        </div>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <div className="min-w-0 rounded-xl border border-[#DBE3EC] bg-[#F8FAFC] p-3.5 text-xs dark:border-[#1E3A56] dark:bg-[#0A1B2B]">
            <p className="font-semibold text-[#0B2135] dark:text-white">
              1. Secure Local Environment Variable Setup
            </p>
            <pre className="mt-2 max-w-full overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-[#0B2135] p-2.5 text-[11px] text-slate-100">
{`# PowerShell (Session only - masked input, never commit)
$env:SKETCHFAB_API_TOKEN = Read-Host -Prompt "Token" -AsSecureString |
  ForEach-Object { [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($_)) }
python scripts/fetch_sketchfab_assets.py`}
            </pre>
          </div>
          <div className="min-w-0 rounded-xl border border-[#DBE3EC] bg-[#F8FAFC] p-3.5 text-xs dark:border-[#1E3A56] dark:bg-[#0A1B2B]">
            <p className="font-semibold text-[#0B2135] dark:text-white">
              2. Verification &amp; Release Gate Rules
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-600 dark:text-slate-300">
              <li>
                <strong>{linked} Linked · {localGlbs} Validated GLBs:</strong> {finalAccepted} accepted native GLBs (Mustang flagship rig, reconstructed PBR/wheel-rigged Focus, C-MAX &amp; EcoSport, plus disclosed Galaxy &amp; glazed Edge scans), {conditionalGlb} conditional, and {rejectedGlb} clay-rejected.
              </li>
              <li>
                <strong>{tierB} Tier-B Clearance / Flagged</strong> models require creator permission or regional/generation replacement prior to final luxury showroom sign-off.
              </li>
              <li>
                <strong>{pendingCount} Pending / Quarantined</strong> models retain strict non-game-rip blocks until clean commercial purchase or bespoke Blender modelling.
              </li>
            </ul>
          </div>
        </div>
      </Card>

      {/* Wikimedia Commons Verified Photography Ledger */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DBE3EC] px-4 py-3 dark:border-[#1E3A56]">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0B2135] dark:text-white">
              <Camera className="h-4 w-4 text-[#3478AD]" />
              Editorial Automotive Photography Attribution Ledger ({PHOTOS.length} Models · 93.7% Volume)
            </h2>
            <p className="text-xs text-slate-500">
              Verified Wikimedia Commons photography used in homepage &amp; showroom presentation panels, separated strictly from 3D mesh licenses
            </p>
          </div>
          <Badge tone="teal">CC0 / CC BY / CC BY-SA</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FA] text-[11px] uppercase text-slate-500 dark:bg-[#0A1B2B]">
              <tr>
                <th className="px-4 py-2">Slug</th>
                <th className="px-4 py-2">Bundled Asset</th>
                <th className="px-4 py-2">Author / Photographer</th>
                <th className="px-4 py-2">License</th>
                <th className="px-4 py-2">Wikimedia Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#1E3A56]">
              {PHOTOS.map(([slug, item]) => (
                <tr key={slug}>
                  <td className="px-4 py-2 font-semibold capitalize">{slug}</td>
                  <td className="px-4 py-2 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    /assets/photos/{item.file} ({item.dimensions})
                  </td>
                  <td className="px-4 py-2">{item.author}</td>
                  <td className="px-4 py-2">
                    <Badge tone={item.license === "CC0" ? "green" : "blue"}>{item.license}</Badge>
                  </td>
                  <td className="px-4 py-2">
                    <a
                      href={item.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#087E8B] hover:underline"
                    >
                      {item.wikimedia_title} <ExternalLink className="h-3 w-3" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
