import type {
  MetadataResponse,
  ObservedSpecCombination,
  VehiclePredictionInput,
  VehicleProfileResponse,
} from "./types";

export type ValuationMachineStatus =
  | "idle"
  | "validating"
  | "loading"
  | "success"
  | "unsupported"
  | "sparse"
  | "error";

export interface DependentSpecOptions {
  years: number[];
  fuelsForModel: string[];
  fuelsForYear: string[];
  transmissionsForYearFuel: string[];
  enginesForSelection: number[];
  isYearObserved: boolean;
  isComboObserved: boolean;
  matchingComboCount: number;
}

export interface ValuationPrecheck {
  valid: boolean;
  reason: string | null;
  suggestedSpec: (VehiclePredictionInput & { asking_price?: number }) | null;
}

export function serializeSpecFingerprint(
  spec: Partial<VehiclePredictionInput> & {
    asking_price?: number | null;
    reference_population?: "train" | "all";
  }
): string {
  return [
    (spec.model ?? "").trim(),
    Number(spec.year ?? 0),
    (spec.transmission ?? "").trim(),
    (spec.fuelType ?? "").trim(),
    Math.round(Number(spec.mileage ?? 0)),
    Math.round(Number(spec.tax ?? 0)),
    Number(spec.mpg ?? 0).toFixed(1),
    Number(spec.engineSize ?? 0).toFixed(1),
    spec.asking_price != null ? Math.round(Number(spec.asking_price)) : "none",
    spec.reference_population ?? "train",
  ].join("|");
}

function formatYearCoverage(years: number[]): string {
  if (!years.length) return "none";
  if (years.length === 1) return `${years[0]} only`;
  if (years.length <= 6) return years.join(", ");
  return `${years[0]}–${years[years.length - 1]} (${years.length} model years)`;
}

function comboToSpec(
  model: string,
  combo: ObservedSpecCombination
): VehiclePredictionInput & { asking_price: number } {
  return {
    model,
    year: combo.year,
    transmission: combo.transmission,
    fuelType: combo.fuelType,
    engineSize: combo.engineSize,
    mileage: combo.median_mileage,
    tax: combo.median_tax,
    mpg: combo.median_mpg,
    asking_price: combo.median_price,
  };
}

export function pickSuggestedValidSpec(
  profile: VehicleProfileResponse | null,
  current: Partial<VehiclePredictionInput>,
  preferModelDefault = false
): (VehiclePredictionInput & { asking_price?: number }) | null {
  if (!profile) return null;
  const combos = profile.observed_combinations ?? [];
  if (preferModelDefault || !combos.length) {
    return profile.typical_spec ?? (combos[0] ? comboToSpec(profile.model, combos[0]) : null);
  }

  // Try keeping preferred year + fuel, then year, then fuel, then closest year
  const curYr = Number(current.year);
  const byYrFuelTrans = combos.find(
    (c) =>
      c.year === curYr &&
      c.fuelType === current.fuelType &&
      c.transmission === current.transmission
  );
  if (byYrFuelTrans) return comboToSpec(profile.model, byYrFuelTrans);

  const byYrFuel = combos.find((c) => c.year === curYr && c.fuelType === current.fuelType);
  if (byYrFuel) return comboToSpec(profile.model, byYrFuel);

  const byYr = combos.find((c) => c.year === curYr);
  if (byYr) return comboToSpec(profile.model, byYr);

  const byFuel = combos.find(
    (c) => c.fuelType === current.fuelType && c.transmission === current.transmission
  );
  if (byFuel) return comboToSpec(profile.model, byFuel);

  // Pick closest observed year to requested year
  if (Number.isFinite(curYr) && combos.length > 0) {
    const sorted = [...combos].sort(
      (a, b) => Math.abs(a.year - curYr) - Math.abs(b.year - curYr) || b.listings - a.listings
    );
    return comboToSpec(profile.model, sorted[0]);
  }

  return profile.typical_spec ?? (combos[0] ? comboToSpec(profile.model, combos[0]) : null);
}

export function getDependentSpecOptions(
  profile: VehicleProfileResponse | null,
  spec: Pick<VehiclePredictionInput, "year" | "fuelType" | "transmission"> & { model?: string },
  meta?: MetadataResponse | null
): DependentSpecOptions {
  const matchedProf =
    profile && (!spec.model || profile.model.trim().toLowerCase() === spec.model.trim().toLowerCase())
      ? profile
      : null;
  const combos = matchedProf?.observed_combinations ?? [];
  const years =
    matchedProf?.observed_years ??
    Array.from(new Set(combos.map((c) => c.year))).sort((a, b) => a - b);

  if (!combos.length) {
    return {
      years,
      fuelsForModel: meta?.prediction_options.fuelType ?? ["Petrol", "Diesel"],
      fuelsForYear: meta?.prediction_options.fuelType ?? ["Petrol", "Diesel"],
      transmissionsForYearFuel: meta?.prediction_options.transmission ?? ["Manual", "Automatic", "Semi-Auto"],
      enginesForSelection: meta?.filter_options.engineSize ?? [1.0, 1.5, 2.0],
      isYearObserved: years.length === 0 || years.includes(spec.year),
      isComboObserved: true,
      matchingComboCount: 0,
    };
  }

  const fuelsForModel = Array.from(new Set(combos.map((c) => c.fuelType)));
  const yearMatches = combos.filter((c) => c.year === spec.year);
  const fuelsForYear = yearMatches.length
    ? Array.from(new Set(yearMatches.map((c) => c.fuelType)))
    : fuelsForModel;

  const yearFuelMatches = yearMatches.filter((c) => c.fuelType === spec.fuelType);
  const transmissionsForYearFuel = yearFuelMatches.length
    ? Array.from(new Set(yearFuelMatches.map((c) => c.transmission)))
    : Array.from(new Set(combos.map((c) => c.transmission)));

  const exactGroup = yearFuelMatches.filter((c) => c.transmission === spec.transmission);
  const enginesForSelection = (
    exactGroup.length
      ? Array.from(new Set(exactGroup.map((c) => c.engineSize)))
      : Array.from(new Set(combos.map((c) => c.engineSize)))
  ).sort((a, b) => a - b);

  return {
    years,
    fuelsForModel,
    fuelsForYear,
    transmissionsForYearFuel,
    enginesForSelection,
    isYearObserved: years.includes(spec.year),
    isComboObserved: exactGroup.length > 0,
    matchingComboCount: exactGroup.reduce((acc, c) => acc + c.listings, 0),
  };
}

export function precheckVehicleSpec(
  spec: VehiclePredictionInput,
  profile: VehicleProfileResponse | null,
  meta: MetadataResponse | null,
  askingPrice?: number | null
): ValuationPrecheck {
  if (!spec.model?.trim()) {
    return { valid: false, reason: "Select a Ford vehicle model to evaluate.", suggestedSpec: null };
  }
  const activeProfile =
    profile && profile.model.trim().toLowerCase() === spec.model.trim().toLowerCase() ? profile : null;
  const ranges = meta?.prediction_ranges;
  if (!Number.isFinite(spec.year)) {
    return {
      valid: false,
      reason: "Enter a valid numeric model year.",
      suggestedSpec: pickSuggestedValidSpec(activeProfile, spec, true),
    };
  }
  if (ranges) {
    if (spec.year < ranges.year.min || spec.year > ranges.year.max) {
      return {
        valid: false,
        reason: `Model year ${spec.year} is outside cleaned dataset bounds (${ranges.year.min}–${ranges.year.max}).`,
        suggestedSpec: pickSuggestedValidSpec(activeProfile, spec, true),
      };
    }
    if (!Number.isFinite(spec.mileage) || spec.mileage < ranges.mileage.min || spec.mileage > ranges.mileage.max) {
      return {
        valid: false,
        reason: `Mileage (${spec.mileage}) must be between ${ranges.mileage.min.toLocaleString()} and ${ranges.mileage.max.toLocaleString()}.`,
        suggestedSpec: pickSuggestedValidSpec(activeProfile, spec, false),
      };
    }
    if (!Number.isFinite(spec.tax) || spec.tax < ranges.tax.min || spec.tax > ranges.tax.max) {
      return {
        valid: false,
        reason: `Annual tax (${spec.tax}) must be between ${ranges.tax.min} and ${ranges.tax.max}.`,
        suggestedSpec: pickSuggestedValidSpec(activeProfile, spec, false),
      };
    }
    if (!Number.isFinite(spec.mpg) || spec.mpg < ranges.mpg.min || spec.mpg > ranges.mpg.max) {
      return {
        valid: false,
        reason: `MPG (${spec.mpg}) must be between ${ranges.mpg.min} and ${ranges.mpg.max}.`,
        suggestedSpec: pickSuggestedValidSpec(activeProfile, spec, false),
      };
    }
    if (!Number.isFinite(spec.engineSize) || spec.engineSize < ranges.engineSize.min || spec.engineSize > ranges.engineSize.max) {
      return {
        valid: false,
        reason: `Engine size (${spec.engineSize}L) must be between ${ranges.engineSize.min}L and ${ranges.engineSize.max}L.`,
        suggestedSpec: pickSuggestedValidSpec(activeProfile, spec, false),
      };
    }
  }
  if (askingPrice !== undefined && askingPrice !== null) {
    if (!Number.isFinite(askingPrice) || askingPrice <= 0 || askingPrice > 500000) {
      return {
        valid: false,
        reason: "Asking price must be between 1 and 500,000.",
        suggestedSpec: pickSuggestedValidSpec(activeProfile, spec, false),
      };
    }
  }

  if (activeProfile && activeProfile.observed_combinations && activeProfile.observed_combinations.length > 0) {
    const yrs = activeProfile.observed_years ?? [];
    if (yrs.length > 0 && !yrs.includes(spec.year)) {
      return {
        valid: false,
        reason: `Unsupported model year: Ford ${activeProfile.model} has cleaned historical records only for ${formatYearCoverage(yrs)}. Year ${spec.year} has 0 dataset observations.`,
        suggestedSpec: pickSuggestedValidSpec(activeProfile, spec, false),
      };
    }
    const opts = getDependentSpecOptions(activeProfile, spec, meta);
    if (!opts.isComboObserved) {
      const yrCombos = activeProfile.observed_combinations.filter((c) => c.year === spec.year);
      const validPairs = Array.from(
        new Set(yrCombos.map((c) => `${c.fuelType} / ${c.transmission}`))
      ).slice(0, 4);
      return {
        valid: false,
        reason: `Unsupported combination: cleaned ${spec.year} Ford ${activeProfile.model} listings contain no ${spec.fuelType} + ${spec.transmission} records.${
          validPairs.length ? ` Observed in ${spec.year}: ${validPairs.join(", ")}.` : ""
        }`,
        suggestedSpec: pickSuggestedValidSpec(activeProfile, spec, false),
      };
    }
  }

  return { valid: true, reason: null, suggestedSpec: null };
}

export function formatValuationErrorMessage(
  rawMessage: string,
  spec: VehiclePredictionInput,
  profile: VehicleProfileResponse | null
): string {
  const lower = rawMessage.toLowerCase();
  if (
    lower.includes("no observed model/year/fuel/transmission") ||
    lower.includes("unsupported")
  ) {
    const yrs = profile?.observed_years ?? [];
    const yrNote = yrs.length ? ` Observed years for ${spec.model}: ${formatYearCoverage(yrs)}.` : "";
    const fuels = profile?.observed_combinations
      ? Array.from(new Set(profile.observed_combinations.map((c) => c.fuelType))).join(", ")
      : "";
    const fuelNote = fuels ? ` Observed fuels: ${fuels}.` : "";
    return `No cleaned historical listings match ${spec.year} Ford ${spec.model} (${spec.fuelType}, ${spec.transmission}).${yrNote}${fuelNote} Valuation outputs cleared until a supported combination is selected.`;
  }
  return rawMessage;
}
