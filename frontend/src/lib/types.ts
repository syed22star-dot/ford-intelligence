export interface Filters {
  models: string[];
  fuel_types: string[];
  transmissions: string[];
  engine_sizes: number[];
  year_min: number | null;
  year_max: number | null;
  price_min: number | null;
  price_max: number | null;
  mileage_min: number | null;
  mileage_max: number | null;
  mpg_min: number | null;
  mpg_max: number | null;
}

export const EMPTY_FILTERS: Filters = {
  models: [],
  fuel_types: [],
  transmissions: [],
  engine_sizes: [],
  year_min: null,
  year_max: null,
  price_min: null,
  price_max: null,
  mileage_min: null,
  mileage_max: null,
  mpg_min: null,
  mpg_max: null,
};

export interface NumericRange {
  min: number;
  max: number;
}

export interface MetadataResponse {
  scope: string;
  filter_options: {
    model: string[];
    fuelType: string[];
    transmission: string[];
    engineSize: number[];
  };
  ranges: {
    year: NumericRange;
    mileage: NumericRange;
    tax: NumericRange;
    mpg: NumericRange;
    engineSize: NumericRange;
    price: NumericRange;
  };
  prediction_options: {
    model: string[];
    transmission: string[];
    fuelType: string[];
  };
  prediction_ranges: {
    year: NumericRange;
    mileage: NumericRange;
    tax: NumericRange;
    mpg: NumericRange;
    engineSize: NumericRange;
  };
  small_sample_threshold: number;
}

export interface SummaryStats {
  listings: number;
  median_price: number | null;
  mean_price: number | null;
  min_price: number | null;
  max_price: number | null;
  median_mileage: number | null;
  median_mpg: number | null;
  models: number;
  price_p25: number | null;
  price_p75: number | null;
  share_of_dataset_pct: number;
}

export interface GroupedStat {
  segment: string | number;
  listings: number;
  median_price: number;
  mean_price: number;
  median_mileage: number;
  median_mpg: number;
  price_p25: number;
  price_p75: number;
  share_pct: number;
  small_sample: boolean;
}

export interface ListingRow {
  listing_id: number;
  model: string;
  year: number;
  price: number;
  transmission: string;
  mileage: number;
  fuelType: string;
  tax: number;
  mpg: number;
  engineSize: number;
}

export interface AnalyticsResponse {
  summary: SummaryStats;
  by_model: GroupedStat[];
  by_year: GroupedStat[];
  by_fuel: GroupedStat[];
  by_transmission: GroupedStat[];
  by_mileage_band: GroupedStat[];
  price_histogram: { band: string; count: number }[];
  scatter: Array<{
    listing_id: number;
    model: string;
    year: number;
    mileage: number;
    price: number;
    fuelType: string;
  }>;
  scatter_sample_size: number;
  correlations: Record<string, number | null>;
  caveats: string[];
}

export interface DeepAnalyticsResponse {
  summary: SummaryStats;
  correlation_matrix: Array<{ x: string; y: string; r: number | null }>;
  model_boxplots: Array<{
    model: string;
    listings: number;
    min: number;
    p25: number;
    median: number;
    p75: number;
    max: number;
    mean: number;
    median_mpg: number;
    mean_mpg: number;
    min_mpg: number;
    max_mpg: number;
    small_sample: boolean;
  }>;
  mpg_by_model: DeepAnalyticsResponse["model_boxplots"];
  mpg_by_fuel: Array<{
    fuelType: string;
    listings: number;
    median_mpg: number;
    mean_mpg: number;
    median_price: number;
    small_sample: boolean;
  }>;
  engine_distribution: Array<{
    engineSize: number;
    listings: number;
    median_price: number;
    median_mpg: number;
    small_sample: boolean;
  }>;
  year_curves_top_models: Array<{
    model: string;
    year: number;
    listings: number;
    median_price: number;
  }>;
}

export interface VehicleCapabilities {
  nativeGlb: boolean;
  interactive3D: boolean;
  paintCustomization: boolean;
  paintMethod: "multi_material_pbr" | "baked_scan_fixed" | "none";
  wheelRotation: boolean;
  frontSteering: boolean;
  steeringWheelRotation: boolean;
  lightAnimation: boolean;
  doorsOpenable: boolean;
  turntable: boolean;
  drivePreview: boolean;
  reversePreview: boolean;
  frontYawRad: number;
  wheelRadiusM: number;
  wheelNodeNames: string[];
  frontSteerNodeNames: string[];
  lightNodeNames: string[];
  polygons: number | null;
  drawCallsEst: number | null;
  optimizedBytes: number | null;
}

export interface VehicleAssetEntry {
  model: string;
  slug: string;
  body_style?: string;
  dataset_listings: number;
  supported_year_range: [number, number];
  representative_model_year: number | null;
  generation: string;
  asset_status: string;
  provenance_tier?:
    | "tier_a_verified"
    | "tier_b_requires_clearance"
    | "quarantined_game_rip"
    | "pending_commercial_acquisition";
  provenance_note?: string;
  pipeline_stage?: string;
  downloaded_raw?: boolean;
  validated_glb?: boolean;
  final_accepted?: boolean;
  final_acceptance_status?: string;
  acquisition_cost_estimate?: string;
  remaining_blocker?: string;
  capabilities?: VehicleCapabilities;
  interactive_3d_mode: "local_glb" | "sketchfab_embed" | "pending_acquisition";
  source_url: string | null;
  embed_url: string | null;
  sketchfab_uid: string | null;
  asset_name: string | null;
  creator: string | null;
  creator_url: string | null;
  license: string;
  license_url: string | null;
  commercial_use: boolean;
  redistribution: boolean;
  modification: boolean;
  attribution: string;
  asset_path: string | null;
  preview_path: string | null;
  file_size_bytes: number | null;
  triangle_count: number | null;
  vertex_count: number | null;
  verification_status: "verified_cc_by_4_0" | "missing_free_licensed_asset";
  known_limitations: string;
  acquisition_alternatives?: {
    commercial_store?: string;
    custom_modeling?: string;
  } | null;
  secondary_generation?: {
    generation: string;
    uid: string;
    asset_name: string;
    source_url: string;
    embed_url: string;
    creator: string;
    license: string;
    face_count: number;
    preview_path: string | null;
  } | null;
}

export interface HoldoutRiskSegment {
  dimension: string;
  segment: string;
  n: number;
  mae: number;
  rmse: number;
  bias: number;
  median_actual: number;
  mae_relative_to_median: number;
  p90_abs_error: number;
  benchmark_coverage: number;
  low_sample: boolean;
}

export interface VehicleCatalogItem {
  model: string;
  listings: number;
  share_pct: number;
  year_min: number;
  year_max: number;
  median_price: number;
  mean_price: number;
  price_p25: number;
  price_p75: number;
  min_price: number;
  max_price: number;
  median_mileage: number;
  median_mpg: number;
  median_tax: number;
  zero_engine_count: number;
  fuel_types: string[];
  transmissions: string[];
  engine_sizes: number[];
  small_sample: boolean;
  holdout_risk: HoldoutRiskSegment | null;
  asset: VehicleAssetEntry | null;
}

export interface VehiclesCatalogResponse {
  total_models: number;
  registry_summary: {
    total_dataset_models?: number;
    linked_candidates_models?: number;
    verified_free_cc_by_models?: number;
    tier_a_verified_models?: number;
    tier_b_requires_clearance_models?: number;
    pending_acquisition_models?: number;
    downloaded_raw_models?: number;
    validated_glb_models?: number;
    local_glb_bundled?: number;
    final_accepted_models?: number;
    rigged_wheel_models?: number;
    conditional_glb_models?: number;
    rejected_glb_models?: number;
    dataset_listing_coverage_pct?: number;
    release_note?: string;
  };
  vehicles: VehicleCatalogItem[];
}

export interface ObservedSpecCombination {
  year: number;
  fuelType: string;
  transmission: string;
  engineSize: number;
  listings: number;
  median_price: number;
  median_mileage: number;
  median_mpg: number;
  median_tax: number;
}

export interface VehicleProfileResponse {
  model: string;
  summary: SummaryStats & {
    year_min: number;
    year_max: number;
    median_tax: number;
    zero_engine_count: number;
    small_sample: boolean;
  };
  typical_spec?: (VehiclePredictionInput & { asking_price: number }) | null;
  observed_years?: number[];
  observed_combinations?: ObservedSpecCombination[];
  inline_ml_estimate?: PredictResponse | null;
  inline_benchmark?: BenchmarkEvaluateResponse | null;
  price_histogram: { band: string; count: number }[];
  by_year: GroupedStat[];
  by_fuel: GroupedStat[];
  by_transmission: GroupedStat[];
  by_engine_size: GroupedStat[];
  by_mileage_band: GroupedStat[];
  holdout_risk: HoldoutRiskSegment | null;
  warnings: string[];
  asset: VehicleAssetEntry | null;
}

export interface VehiclePredictionInput {
  model: string;
  year: number;
  transmission: string;
  mileage: number;
  fuelType: string;
  tax: number;
  mpg: number;
  engineSize: number;
}

export interface PredictResponse {
  predicted_price: number;
  heuristic_band: { lower: number; upper: number };
  peer_segment: {
    listings: number;
    median_price: number;
    price_p25: number;
    price_p75: number;
  };
  selected_model: string;
  warnings: string[];
}

export interface PredictExplainResponse extends PredictResponse {
  model_baseline: {
    year: number;
    transmission: string;
    mileage: number;
    fuelType: string;
    tax: number;
    mpg: number;
    engineSize: number;
    predicted_price: number;
  };
  feature_sensitivities: Array<{
    feature: string;
    subject_value: string | number;
    baseline_value: string | number;
    price_delta_vs_baseline: number;
  }>;
  mileage_curve: Array<{ mileage: number; predicted_price: number }>;
  year_curve: Array<{ year: number; predicted_price: number }>;
  methodology_note: string;
}

export interface BatchPredictResponse {
  summary: {
    total: number;
    valid_rows: number;
    error_rows: number;
    eligible_benchmarks: number;
    classification_counts: Record<string, number>;
    priority_queue_summary?: Record<string, number>;
  };
  rows: Array<{
    row_id: string | number;
    status: "ok" | "error";
    model?: string;
    year?: number;
    transmission?: string;
    fuelType?: string;
    mileage?: number;
    engineSize?: number;
    asking_price?: number | null;
    predicted_price: number | null;
    heuristic_lower?: number;
    heuristic_upper?: number;
    peer_listings?: number;
    comparable_count?: number | null;
    eligible?: boolean | null;
    classification?: string | null;
    benchmark_median?: number | null;
    diff_pct?: number | null;
    ml_vs_cohort_diff?: number | null;
    action_priority?: "HIGH_ESCALATE" | "MEDIUM_CHECK" | "LOW_IN_BAND" | "ABSTAIN_SPARSE" | "REJECTED_INPUT";
    evidence_warning?: string | null;
    error: string | null;
  }>;
}

export interface CompareResponse {
  models: string[];
  profiles: Array<{
    model: string;
    listings: number;
    share_pct: number;
    year_min: number;
    year_max: number;
    median_price: number;
    mean_price: number;
    price_p25: number;
    price_p75: number;
    min_price: number;
    max_price: number;
    median_mileage: number;
    median_mpg: number;
    median_tax: number;
    engine_sizes: number[];
    fuel_breakdown: GroupedStat[];
    transmission_breakdown: GroupedStat[];
    small_sample: boolean;
    holdout_risk: HoldoutRiskSegment | null;
    asset: VehicleAssetEntry | null;
  }>;
  year_matrix: Array<Record<string, number>>;
  warnings: string[];
}

export interface HoldoutBenchmarkRow {
  listing_id: number;
  model: string;
  year: number;
  price: number;
  transmission: string;
  mileage: number;
  fuelType: string;
  tax: number;
  mpg: number;
  engineSize: number;
  mileage_band: string;
  ml_prediction: number;
  linear_prediction: number;
  n: number | null;
  median: number | null;
  p25: number | null;
  p75: number | null;
  eligible: boolean;
  benchmark_median: number | null;
  benchmark_p25: number | null;
  benchmark_p75: number | null;
  gap_pct: number | null;
  classification: string;
  ml_abs_error: number;
  cohort_abs_error: number | null;
  recommended_action: string;
}

export interface BenchmarkEvaluateResponse {
  subject: VehiclePredictionInput & {
    asking_price: number;
    reference_population: "train" | "all";
    exclude_listing_id: number | null;
  };
  mileage_band: string;
  reference_population: "train" | "all";
  reference_description: string;
  min_comparables_required: number;
  comparable_count: number;
  eligible: boolean;
  classification: string;
  benchmark_median: number | null;
  benchmark_p25: number | null;
  benchmark_p75: number | null;
  diff_amount: number | null;
  diff_pct: number | null;
  ml_estimate: PredictResponse | null;
  ml_unavailable_reason: string | null;
  recommended_action: string;
  warnings: string[];
  peer_listings_scope?: string;
  peer_listings?: Array<{
    listing_id: number;
    model: string;
    year: number;
    transmission: string;
    fuelType: string;
    mileage: number;
    engineSize: number;
    mpg: number;
    tax: number;
    price: number;
    mileage_gap: number;
  }>;
}

export interface CanonicalValuationResponse extends BenchmarkEvaluateResponse {
  valuation_mode: "asking_price_benchmark" | "ml_estimate_only";
  source_listing_id: number | null;
  asking_price: number | null;
  ml_vs_cohort_amount: number | null;
  ml_vs_cohort_pct: number | null;
  explain: PredictExplainResponse;
}

export interface EvaluationResponse {
  selected_model: string;
  train_rows: number;
  test_rows: number;
  seed: number;
  cv_folds: number;
  selection_metric: string;
  cv_results: Array<{
    model: string;
    cv_r2: number;
    cv_r2_sd: number;
    cv_mae: number;
    cv_rmse: number;
  }>;
  holdout: Record<
    string,
    {
      r2: number;
      mae: number;
      rmse: number;
      median_ae: number;
      bias_pred_minus_actual: number;
      encoded_features?: number;
      adjusted_r2?: number;
    }
  >;
  permutation_importance: Array<{
    feature: string;
    mean_r2_drop: number;
    sd: number;
  }>;
  approximate_error_band: {
    method: string;
    half_width: number;
    observed_holdout_coverage: number;
  };
}

export interface ResidualsResponse {
  data_mode?: "synthetic_demo" | "verified_local";
  rows: Array<{
    model: string;
    year: number;
    transmission: string;
    mileage: number;
    fuelType: string;
    tax: number;
    mpg: number;
    engineSize: number;
    actual_price: number;
    predicted_price: number;
    residual_actual_minus_predicted: number;
    absolute_error: number;
    baseline_prediction: number;
  }>;
  segments: Array<{
    dimension: string;
    segment: string;
    n: number;
    mae: number;
    bias_pred_minus_actual: number;
    rmse: number;
  }>;
  folds: Array<{
    model: string;
    fold: number;
    r2: number;
    mae: number;
    rmse: number;
  }>;
}

export interface QualityResponse {
  raw_rows: number;
  exact_duplicates_removed: number;
  invalid_year_rows_removed: number;
  clean_rows: number;
  missing_cells: number;
  zero_engine_size_retained: number;
  raw_model_labels: number;
  display_model_labels: number;
  source_sha256: string;
  year_cutoff: number;
}

export interface EvidenceSummaryResponse {
  summary: {
    source_sha256: string;
    overall: Record<string, number>;
    benchmark: {
      min_n: number;
      train_n: number;
      test_n: number;
      eligible_cohorts: number;
      all_cohorts: number;
      covered_n: number;
      coverage: number;
      classification: Record<string, number>;
      cohort: { n: number; mae: number; rmse: number; bias: number };
      ml_same_subset: { n: number; mae: number; rmse: number; bias: number };
      linear_same_subset: { n: number; mae: number; rmse: number; bias: number };
      ml_all: { n: number; mae: number; rmse: number; bias: number };
    };
    within_spec_mileage: {
      n: number;
      groups: number;
      pct_per_10k: number;
      ci95_pct: [number, number];
      p: number;
      within_r2: number;
    };
    matched_mileage: Array<{
      from_band: string;
      to_band: string;
      cohorts: number;
      median_pct: number;
      negative_share: number;
      p25: number;
      p75: number;
    }>;
    matched_year: {
      cohorts: number;
      median_pct: number;
      positive_share: number;
      p25: number;
      p75: number;
    };
    notes: string[];
  };
  matched_mileage_summary: Array<{
    from_band: string;
    to_band: string;
    cohorts: number;
    median_pct: number;
    negative_share: number;
    p25: number;
    p75: number;
  }>;
  matched_mileage_cohorts: Array<Record<string, string | number>>;
  matched_year_cohorts: Array<Record<string, string | number>>;
  model_risk_by_segment: HoldoutRiskSegment[];
  findings: Array<{
    id: string;
    theme: string;
    question: string;
    evidence: string;
    sample_size: number;
    population: string;
    interpretation: string;
    action: string;
    limitation: string;
  }>;
  ford_india_strategy: {
    title: string;
    subtitle: string;
    isolation_notice: string;
    source: { publisher: string; headline: string; date: string; url: string };
    sections: Array<{ heading: string; points: string[] }>;
  };
}
