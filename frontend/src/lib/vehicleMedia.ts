export interface VehicleMediaInfo {
  photoSrc: string | null;
  attribution: string | null;
  license: string | null;
  sourceUrl: string | null;
  kind: "verified_photo" | "studio_preview" | "none";
}

import photoManifest from "../../public/assets/photos/manifest.json";

const SLUG_MAP: Record<string, string> = {
  Fiesta: "fiesta",
  Focus: "focus",
  Kuga: "kuga",
  EcoSport: "ecosport",
  "C-MAX": "c-max",
  "Ka+": "ka-plus",
  Mondeo: "mondeo",
  "B-MAX": "b-max",
  "S-MAX": "s-max",
  "Grand C-MAX": "grand-c-max",
  Galaxy: "galaxy",
  Edge: "edge",
  KA: "ka",
  Puma: "puma",
  "Tourneo Custom": "tourneo-custom",
  "Grand Tourneo Connect": "grand-tourneo-connect",
  Mustang: "mustang",
  "Tourneo Connect": "tourneo-connect",
  Fusion: "fusion",
  Streetka: "streetka",
  Ranger: "ranger",
  Escort: "escort",
  "Transit Tourneo": "transit-tourneo",
};

type ManifestRecord = {
  file: string;
  author: string;
  license: string;
  source_url: string;
};

const MANIFEST = photoManifest as Record<string, ManifestRecord>;

export function getVehicleMedia(modelName: string, previewPath?: string | null): VehicleMediaInfo {
  const slug = SLUG_MAP[modelName] || modelName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const entry = MANIFEST[slug];
  if (entry) {
    return {
      photoSrc: `/assets/photos/${entry.file}`,
      attribution: entry.author,
      license: entry.license,
      sourceUrl: entry.source_url,
      kind: "verified_photo",
    };
  }
  if (previewPath) {
    const cleanPath = previewPath.startsWith("/") ? previewPath : `/${previewPath}`;
    return {
      photoSrc: cleanPath,
      attribution: "Sketchfab Creator Preview",
      license: "Creator 3D Thumbnail (external review)",
      sourceUrl: null,
      kind: "studio_preview",
    };
  }
  return {
    photoSrc: null,
    attribution: null,
    license: null,
    sourceUrl: null,
    kind: "none",
  };
}

export function getProvenanceDisplayLabel(tier?: string | null): {
  label: string;
  tone: "teal" | "amber" | "neutral";
} {
  if (tier === "tier_a_verified") {
    return { label: "3D Model Verified", tone: "teal" };
  }
  if (tier === "tier_b_requires_clearance") {
    return { label: "3D Clearance Pending", tone: "amber" };
  }
  return { label: "3D Asset Pending", tone: "neutral" };
}
