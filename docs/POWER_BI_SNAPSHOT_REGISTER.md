# Ford Intelligence — Power BI Native Snapshot Register

**Authoritative Frozen Source:** `C:\Users\Syed Tahir Ahamed R\Downloads\FORD\Ford_Pricing_Intelligence_Decision_System_20261127\Ford_Command_Center_Frozen_20261128.pbix`  
**Verified Frozen PBIX SHA-256:** `8DF81F5E0CB4D69E2031A3226EDCE8C9E34EC98EAA362057F4947DEBB0EDB4C4` (Byte-Identical / Unmodified)  
**Editable Reference:** `Ford_Native_Reference.pbip` (Untouched)  
**Capture Pipeline:** Live Power BI Desktop (`PBIDesktop.exe`) WebView2 Chromium compositor (`Page.captureScreenshot` at `2.0x` DPR, exact `1920px` native PBIX canvas width, recovery notification banner dismissed, mouse/focus cleared, lossless PNG full-res + Lanczos `640px`-wide WebP thumbnails).

## Snapshot Inventory (Exact Order 1–10)

| # | Report Page Title | Full-Res Lossless Filename | Full Dimensions | Full Size | Thumbnail Filename | Thumb Size | Content Version (`?v=`) | Aspect Ratio |
|---:|---|---|---|---:|---|---:|---|---|
| 1 | **Ford Command Center** (`Automotive Intelligence — Command Center`) | `01-ford-command-center.ce319618d1.png` | `3840 × 4600` | `1,059,713 B` | `01-ford-command-center.ce319618d1.webp` (`640×767`) | `57,324 B` | `ce319618d1` | Exact `1920:2300` tall canvas (`2x`) |
| 2 | **Executive Overview** | `02-executive-overview.b04ca77e90.png` | `3842 × 2161` | `421,069 B` | `02-executive-overview.b04ca77e90.webp` (`640×360`) | `21,314 B` | `b04ca77e90` | Exact `16:9` Native Landscape (4K UHD) |
| 3 | **Pricing Intelligence** | `03-pricing-intelligence.fcf4039f06.png` | `3842 × 2161` | `344,590 B` | `03-pricing-intelligence.fcf4039f06.webp` (`640×360`) | `16,510 B` | `fcf4039f06` | Exact `16:9` Native Landscape (4K UHD) |
| 4 | **Year and Mileage** | `04-year-and-mileage.9f53629fac.png` | `3842 × 2161` | `349,807 B` | `04-year-and-mileage.9f53629fac.webp` (`640×360`) | `16,376 B` | `9f53629fac` | Exact `16:9` Native Landscape (4K UHD) |
| 5 | **Segment Intelligence** | `05-segment-intelligence.0c168432c2.png` | `3842 × 2161` | `340,472 B` | `05-segment-intelligence.0c168432c2.webp` (`640×360`) | `16,806 B` | `0c168432c2` | Exact `16:9` Native Landscape (4K UHD) |
| 6 | **Holdout Listing Review** | `06-holdout-listing-review.155183ce58.png` | `3842 × 2161` | `398,117 B` | `06-holdout-listing-review.155183ce58.webp` (`640×360`) | `20,198 B` | `155183ce58` | Exact `16:9` Native Landscape (4K UHD) |
| 7 | **Model Validation** | `07-model-validation.7626cb7ed2.png` | `3842 × 2161` | `309,847 B` | `07-model-validation.7626cb7ed2.webp` (`640×360`) | `14,814 B` | `7626cb7ed2` | Exact `16:9` Native Landscape (4K UHD) |
| 8 | **Model Risk Diagnostics** | `08-model-risk-diagnostics.b665a92d04.png` | `3842 × 2161` | `349,310 B` | `08-model-risk-diagnostics.b665a92d04.webp` (`640×360`) | `15,606 B` | `b665a92d04` | Exact `16:9` Native Landscape (4K UHD) |
| 9 | **Data Quality and Governance** | `09-data-quality-and-governance.11676e1f0b.png` | `3842 × 2161` | `257,620 B` | `09-data-quality-and-governance.11676e1f0b.webp` (`640×360`) | `12,468 B` | `11676e1f0b` | Exact `16:9` Native Landscape (4K UHD) |
| 10 | **Ford India Strategy Context** | `10-ford-india-strategy-context.75a5cc3d10.png` | `3842 × 2161` | `388,629 B` | `10-ford-india-strategy-context.75a5cc3d10.webp` (`640×360`) | `18,684 B` | `75a5cc3d10` | Exact `16:9` Native Landscape (4K UHD) |

## Defect Remediation Summary

1. **Replaced Blurry Legacy Assets:** Removed legacy `frontend/public/assets/pbi-clean/` (`960×504` downscaled crops + partial Command Center slice with mouse pointers) and `frontend/public/assets/pbi/` (`1363×710` JPEGs). Zero legacy blurry paths remain in active code.
2. **True Native 4K UHD & Full Command Center Canvas:** Every `16:9` page renders unscaled at `3842×2161` lossless PNG (`4K` class), while `Ford Command Center` captures the full un-cropped `1920×2300` scrolling layout at `3840×4600` (all sections `01`–`06` plus disclaimers).
3. **Immutable Versioned Caching & On-Demand Loading:** All URLs combine content-hashed filenames with `?v=<sha10>` matching `next.config.ts` (`Cache-Control: public, max-age=31536000, immutable`). On initial load of `/bi-reports`, only lightweight WebP thumbnails (`210 KB` combined across all 10 pages) plus the single currently selected page's full-res PNG load; remaining full-res PNGs load lazily when selected or expanded.
4. **Upgraded `/bi-reports` Interactive Viewer:** Added Previous/Next buttons, page selector, scrollable thumbnail strip, click-to-expand lightbox, Zoom In/Out, pointer-drag Pan, Fit-to-Screen, Original Resolution (`1:1`), Keyboard Shortcuts (`ArrowLeft`, `ArrowRight`, `+`, `-`, `0`, `1`, `Escape`), full-res PNG download, mobile layout responsiveness (`390×844`), and explicit disclosure separating static Power BI previews from live web analytics and ML predictions.
