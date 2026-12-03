// Verified authorship & core analytical takeaways synthesized for Ford Intelligence.

export const AUTHOR_PROFILE = {
  fullName: "Syed Tahir Ahamed R",
  shortName: "Syed Tahir Ahamed R",
  role: "Data Scientist · Automotive Market Intelligence & ML",
  roleShort: "Data Scientist",
  creditBadge: "Prepared & Built by Syed Tahir Ahamed R",
  creditWithRole: "Prepared & Built by Syed Tahir Ahamed R · Data Scientist",
  workstreamSummary:
    "Data Science & Machine Learning pipeline engineering, econometric decomposition, strict 6-key comparable benchmarking, Histogram Gradient Boosting valuation, 10-page Power BI Command Center, and 23-model 3D showcase.",
} as const;

export interface AnalystTakeaway {
  id: string;
  tag: string;
  title: string;
  detail: string;
}

export const ANALYST_TAKEAWAYS: readonly AnalystTakeaway[] = [
  {
    id: "T01",
    tag: "F01 · Portfolio Mix",
    title: "Volume Concentration Skews Naive Fleet Averages",
    detail:
      "Fiesta (6,508), Focus (4,556), and Kuga (2,208) account for 13,272 of all 17,811 clean listings (74.52%). Appraisers must benchmark within exact model bands (Fiesta median 9,995 vs Focus 12,725 vs Kuga 15,972.5) rather than relying on unweighted fleet averages.",
  },
  {
    id: "T02",
    tag: "F04–F05 · Snapshot Rigor",
    title: "Cross-Sectional Age Pattern vs True Mileage Slope",
    detail:
      "Holding model, year, fuel, transmission, and engine size constant reveals a -5.46% asking-price association per +10,000 recorded mileage units (95% CI: -5.67% to -5.25%; n=15,083) alongside +10.04% adjacent-year steps across 92 matched cohorts — avoiding false calendar depreciation claims.",
  },
  {
    id: "T03",
    tag: "F03 & F08 · Abstention Guardrail",
    title: "Strict 6-Key Peer Matching (n >= 30) & Honest Gaps",
    detail:
      "Requiring at least 30 identical train-split peers yields reliable quartiles on 58.32% (2,078/3,563) of holdout records while deliberately abstaining on sparse slices (Hybrid n=22, Electric n=2, 51 zero-engine rows, and single-year Ranger 2013).",
  },
  {
    id: "T04",
    tag: "F09 · ML + Human Escalation",
    title: "-36.3% Matched Error Lift Paired With Outlier Triage",
    detail:
      "Tuned Histogram Gradient Boosting achieves 0.9430 holdout R² and 817.82 MAE (-39.5% vs linear overall; -36.3% on covered peers). Premium outliers sitting above n>=30 cohort Q3 thresholds route to human trim/condition review rather than blind auto-repricing.",
  },
  {
    id: "T05",
    tag: "F10 · Deliverable Boundaries",
    title: "Strict Separation of India Strategy & Power BI BI Stack",
    detail:
      "Keeps dated Ford India restructuring context (9 Sept 2021) isolated from UK listing figures, and preserves the 10-page frozen Power BI Command Center independently from real-time Scikit-Learn FastAPI scoring.",
  },
] as const;
