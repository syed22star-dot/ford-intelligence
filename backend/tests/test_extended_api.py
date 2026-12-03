import pytest
from fastapi.testclient import TestClient

import ford.api as api_mod
from ford.api import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_vehicles_catalog_23_models(client):
    from ford.data import PROCESSED
    r = client.get("/api/v1/vehicles")
    assert r.status_code == 200
    j = r.json()
    assert j["total_models"] == 23
    assert len(j["vehicles"]) == 23
    fiesta = next(v for v in j["vehicles"] if v["model"] == "Fiesta")
    if PROCESSED.exists():
        assert sum(v["listings"] for v in j["vehicles"]) == 17811
        assert fiesta["listings"] == 6508
    else:
        assert j.get("data_mode") == "synthetic_demo"
        assert sum(v["listings"] for v in j["vehicles"]) == 1800
        assert fiesta["listings"] >= 500
    assert fiesta["asset"]["verification_status"] == "verified_cc_by_4_0"
    assert fiesta["asset"]["final_accepted"] is True
    bmax = next(v for v in j["vehicles"] if v["model"] == "B-MAX")
    assert bmax["asset"]["verification_status"] == "verified_cc_by_4_0"
    assert bmax["asset"]["final_accepted"] is True


def test_vehicle_profile_ka_plus_and_404(client):
    from ford.data import PROCESSED
    r = client.get("/api/v1/vehicles/Ka+")
    assert r.status_code == 200
    j = r.json()
    assert j["model"] == "Ka+"
    if PROCESSED.exists():
        assert j["summary"]["listings"] == 523
    else:
        assert j.get("data_mode") == "synthetic_demo"
        assert j["summary"]["listings"] == 51
    assert client.get("/api/v1/vehicles/NonExistentModel").status_code == 404


def test_analytics_deep_and_extended_filters(client):
    r = client.post(
        "/api/v1/analytics/deep",
        json={"models": ["Fiesta", "Focus"], "engine_sizes": [1.0], "mpg_min": 40.0, "mpg_max": 70.0},
    )
    assert r.status_code == 200
    j = r.json()
    assert j["summary"]["listings"] > 0
    assert len(j["correlation_matrix"]) == 36
    assert {b["model"] for b in j["model_boxplots"]} <= {"Fiesta", "Focus"}
    assert client.post("/api/v1/analytics", json={"engine_sizes": [9.9]}).status_code == 422


def test_compare_vehicles(client):
    r = client.post("/api/v1/compare", json={"models": ["Fiesta", "Mustang"]})
    assert r.status_code == 200
    j = r.json()
    assert len(j["profiles"]) == 2
    assert any("imbalance" in w.lower() for w in j["warnings"])
    assert client.post("/api/v1/compare", json={"models": ["Fiesta"]}).status_code == 422


def test_worked_holdout_case_9840(client):
    from ford.data import PROCESSED
    if PROCESSED.exists():
        r = client.get("/api/v1/benchmark/holdout/9840")
        assert r.status_code == 200
        j = r.json()
        assert j["model"] == "Fiesta"
        assert j["year"] == 2018
        assert j["price"] == 16495
        assert j["n"] == 271
        assert j["benchmark_median"] == 11999.0
        assert j["benchmark_p25"] == 11000.0
        assert j["benchmark_p75"] == 12998.5
        assert j["ml_prediction"] == pytest.approx(13675.83, abs=0.05)
        assert j["classification"] == "Above cohort Q3"
    else:
        assert client.get("/api/v1/benchmark/holdout/9840").status_code == 404
        r = client.get("/api/v1/benchmark/holdout/910001")
        assert r.status_code == 200
        j = r.json()
        assert j["listing_id"] == 910001
        assert "no-store" in r.headers.get("cache-control", "")


def test_benchmark_evaluate_eligible_and_insufficient(client):
    eligible_req = {
        "model": "Fiesta",
        "year": 2018,
        "transmission": "Manual",
        "mileage": 7675,
        "fuelType": "Petrol",
        "tax": 145,
        "mpg": 55.4,
        "engineSize": 1.0,
        "asking_price": 16495,
        "reference_population": "train",
    }
    r1 = client.post("/api/v1/benchmark/evaluate", json=eligible_req)
    assert r1.status_code == 200
    j1 = r1.json()
    assert j1["eligible"] is True
    assert j1["comparable_count"] == 271
    assert j1["benchmark_median"] == 11999.0
    assert j1["classification"] == "Above cohort Q3"
    assert j1["ml_estimate"]["predicted_price"] == pytest.approx(13675.83, abs=0.05)

    sparse_req = {
        "model": "Mustang",
        "year": 2019,
        "transmission": "Manual",
        "mileage": 5000,
        "fuelType": "Petrol",
        "tax": 145,
        "mpg": 22.8,
        "engineSize": 5.0,
        "asking_price": 34000,
        "reference_population": "train",
    }
    r2 = client.post("/api/v1/benchmark/evaluate", json=sparse_req)
    assert r2.status_code == 200
    j2 = r2.json()
    assert j2["eligible"] is False
    assert j2["classification"] == "Insufficient comparables"
    assert j2["benchmark_median"] is None
    assert j2["benchmark_p25"] is None

    zero_eng_req = {**eligible_req, "engineSize": 0.0}
    r3 = client.post("/api/v1/benchmark/evaluate", json=zero_eng_req)
    assert r3.status_code == 200
    assert r3.json()["eligible"] is False


def test_evidence_summary_parity(client):
    r = client.get("/api/v1/evidence/summary")
    assert r.status_code == 200
    j = r.json()
    assert j["summary"]["overall"]["clean"] == 17811
    assert j["summary"]["benchmark"]["covered_n"] == 2078
    assert j["summary"]["within_spec_mileage"]["pct_per_10k"] == pytest.approx(-5.4613897, abs=1e-4)
    assert j["summary"]["matched_year"]["cohorts"] == 92
    assert j["summary"]["matched_year"]["median_pct"] == pytest.approx(10.04112, abs=1e-4)
    assert len(j["findings"]) == 10
    assert j["ford_india_strategy"]["source"]["date"] == "2021-09-09"


def test_pdf_reports(client):
    for rtype in ["market_overview", "vehicle_comparison", "executive_findings", "model_evaluation"]:
        r = client.post("/api/v1/report.pdf", json={"report_type": rtype, "models": ["Fiesta", "Focus"]})
        assert r.status_code == 200
        assert r.headers["content-type"].startswith("application/pdf")
        assert r.content[:4] == b"%PDF"


def test_rate_limit_enforcement(client, monkeypatch):
    monkeypatch.setattr(api_mod, "RATE_LIMIT_PER_MIN", 2)
    api_mod._rate_buckets.clear()
    payload = {
        "model": "Fiesta",
        "year": 2018,
        "transmission": "Manual",
        "mileage": 20000,
        "fuelType": "Petrol",
        "tax": 145,
        "mpg": 55.4,
        "engineSize": 1.0,
    }
    assert client.post("/api/v1/predict", json=payload).status_code == 200
    assert client.post("/api/v1/predict", json=payload).status_code == 200
    assert client.post("/api/v1/predict", json=payload).status_code == 429
    api_mod._rate_buckets.clear()


def test_predict_explain_and_sweeps(client):
    payload = {
        "model": "Fiesta",
        "year": 2018,
        "transmission": "Manual",
        "mileage": 20000,
        "fuelType": "Petrol",
        "tax": 145,
        "mpg": 55.4,
        "engineSize": 1.0,
    }
    r = client.post("/api/v1/predict/explain", json=payload)
    assert r.status_code == 200
    j = r.json()
    assert j["predicted_price"] == pytest.approx(12445.82, abs=0.05)
    assert len(j["feature_sensitivities"]) == 7
    assert len(j["mileage_curve"]) == 9
    assert len(j["year_curve"]) > 0
    assert "model_baseline" in j


def test_batch_predict_valid_and_error_isolation(client):
    r = client.post(
        "/api/v1/predict/batch",
        json={
            "items": [
                {
                    "row_id": "R1",
                    "model": "Fiesta",
                    "year": 2018,
                    "transmission": "Manual",
                    "mileage": 7675,
                    "fuelType": "Petrol",
                    "tax": 145,
                    "mpg": 55.4,
                    "engineSize": 1.0,
                    "asking_price": 16495,
                },
                {
                    "row_id": "R2_BAD",
                    "model": "Fiesta",
                    "year": 2060,
                    "transmission": "Manual",
                    "mileage": 1000,
                    "fuelType": "Petrol",
                    "tax": 145,
                    "mpg": 55.4,
                    "engineSize": 1.0,
                },
            ]
        },
    )
    assert r.status_code == 200
    j = r.json()
    assert j["summary"]["valid_rows"] == 1
    assert j["summary"]["error_rows"] == 1
    assert j["summary"]["eligible_benchmarks"] == 1
    assert j["rows"][0]["classification"] == "Above cohort Q3"
    assert j["rows"][1]["status"] == "error"


def test_holdout_anomaly_presets_and_asset_quarantine(client):
    r = client.get("/api/v1/benchmark/holdout?priority_preset=extreme_above_q3&page_size=10")
    assert r.status_code == 200
    j = r.json()
    assert j["anomaly_summary"]["extreme_above_q3_gt20pct"] > 0
    assert all(row["classification"] == "Above cohort Q3" and row["gap_pct"] > 20.0 for row in j["rows"])

    cat = client.get("/api/v1/vehicles").json()
    tt = next(v for v in cat["vehicles"] if v["model"] == "Transit Tourneo")
    assert tt["asset"]["provenance_tier"] == "tier_a_verified"
    assert tt["asset"]["final_acceptance_status"] == "stylized_representative_reconstruction"
    assert tt["asset"]["final_accepted"] is True
    edge = next(v for v in cat["vehicles"] if v["model"] == "Edge")
    assert edge["asset"]["provenance_tier"] == "tier_a_verified"
    assert edge["asset"]["sketchfab_uid"] == "a4335a8ef6714330a8d5e3ae62920b61"
    fiesta_prof = client.get("/api/v1/vehicles/Fiesta").json()
    assert fiesta_prof["typical_spec"]["model"] == "Fiesta"
    assert fiesta_prof["inline_ml_estimate"] is not None
    escort = next(v for v in cat["vehicles"] if v["model"] == "Escort")
    assert escort["asset"]["provenance_tier"] == "tier_a_verified"
    assert escort["asset"]["final_acceptance_status"] == "stylized_representative_reconstruction"
    assert escort["asset"]["final_accepted"] is True
    galaxy = next(v for v in cat["vehicles"] if v["model"] == "Galaxy")
    assert galaxy["asset"]["provenance_tier"] == "tier_a_verified"
    assert galaxy["asset"]["sketchfab_uid"] == "506f0da0417e4fafb66ce9b96b462e87"
    mustang = next(v for v in cat["vehicles"] if v["model"] == "Mustang")
    assert mustang["asset"]["provenance_tier"] == "tier_a_verified"
    assert mustang["asset"]["sketchfab_uid"] == "dd4365565b6b4e0ea6c06a1ca4113e3e"
    assert mustang["asset"]["final_acceptance_status"] == "accepted_luxury_benchmark"
    assert mustang["asset"]["final_accepted"] is True
    ecosport = next(v for v in cat["vehicles"] if v["model"] == "EcoSport")
    assert ecosport["asset"]["final_acceptance_status"] == "accepted_pbr_reconstructed"
    assert ecosport["asset"]["final_accepted"] is True
    kuga = next(v for v in cat["vehicles"] if v["model"] == "Kuga")
    assert kuga["asset"]["final_acceptance_status"] == "stylized_representative_reconstruction"
    assert kuga["asset"]["final_accepted"] is True
    gcmax = next(v for v in cat["vehicles"] if v["model"] == "Grand C-MAX")
    assert gcmax["asset"]["final_acceptance_status"] == "accepted_pbr_reconstructed"
    assert gcmax["asset"]["final_accepted"] is True
    rs = cat["registry_summary"]
    assert rs["tier_a_verified_models"] == 23
    assert rs["downloaded_raw_models"] == 23
    assert rs["validated_glb_models"] == 23
    assert rs["final_accepted_models"] == 23
    assert rs["rigged_wheel_models"] == 21
    assert rs["conditional_glb_models"] == 0
    assert rs["rejected_glb_models"] == 0
    assert all(v["asset"]["asset_path"].startswith("/assets/vehicles/ford-") for v in cat["vehicles"])


def test_fleet_batch_pdf_and_priorities(client):
    batch = client.post(
        "/api/v1/predict/batch",
        json={
            "items": [
                {
                    "row_id": "FLT-01",
                    "model": "Fiesta",
                    "year": 2018,
                    "transmission": "Manual",
                    "mileage": 7675,
                    "fuelType": "Petrol",
                    "tax": 145,
                    "mpg": 55.4,
                    "engineSize": 1.0,
                    "asking_price": 16495,
                }
            ]
        },
    ).json()
    assert batch["rows"][0]["action_priority"] == "HIGH_ESCALATE"
    assert batch["summary"]["priority_queue_summary"]["HIGH_ESCALATE"] == 1
    pdf = client.post(
        "/api/v1/report.pdf",
        json={"report_type": "fleet_batch", "batch_summary": batch["summary"], "batch_rows": batch["rows"]},
    )
    assert pdf.status_code == 200
    assert pdf.headers["content-type"] == "application/pdf"
    assert pdf.content[:4] == b"%PDF"


def test_phase5_pdf_quality_and_peer_listings(client):
    import io
    from pypdf import PdfReader

    # 1. Peer listings in strict eligible benchmark and fallback sparse cohort
    r_el = client.post(
        "/api/v1/benchmark/evaluate",
        json={
            "model": "Fiesta",
            "year": 2018,
            "transmission": "Manual",
            "mileage": 7675,
            "fuelType": "Petrol",
            "tax": 145,
            "mpg": 55.4,
            "engineSize": 1.0,
            "asking_price": 16495,
            "reference_population": "train",
        },
    ).json()
    assert r_el["peer_listings_scope"] == "exact_6_feature_cohort"
    assert len(r_el["peer_listings"]) == 12
    assert all(p["model"] == "Fiesta" and p["year"] == 2018 for p in r_el["peer_listings"])

    # 2. Benchmark deal PDF includes explicit Q1-Q3, peer n, and reviewer action without clipping
    b_pdf = client.post(
        "/api/v1/report.pdf",
        json={"report_type": "benchmark_deal", "benchmark": r_el},
    )
    assert b_pdf.status_code == 200
    b_reader = PdfReader(io.BytesIO(b_pdf.content))
    b_text = "\n".join(page.extract_text() or "" for page in b_reader.pages)
    assert "11,000" in b_text and ("12,998" in b_text or "12,999" in b_text)
    assert "Recommended Reviewer Action" in b_text
    assert "Page 1 of" in b_text

    # 3. Vehicle valuation PDF computes sensitivity + Q1-Q3 server-side even with partial payload
    v_pdf = client.post(
        "/api/v1/report.pdf",
        json={
            "report_type": "vehicle_valuation",
            "valuation": {
                "model": "Focus",
                "year": 2018,
                "transmission": "Manual",
                "mileage": 18000,
                "fuelType": "Petrol",
                "tax": 145,
                "mpg": 55.4,
                "engineSize": 1.0,
            },
        },
    )
    assert v_pdf.status_code == 200
    v_text = "\n".join(page.extract_text() or "" for page in PdfReader(io.BytesIO(v_pdf.content)).pages)
    assert "Focus" in v_text
    assert "Local Feature Sensitivity" in v_text

    # 4. Multi-page 75-row fleet batch PDF does NOT truncate at 40 rows
    big_items = [
        {
            "row_id": f"F-{idx:03d}",
            "model": "Fiesta" if idx % 2 == 0 else "Focus",
            "year": 2018,
            "transmission": "Manual",
            "mileage": 10000 + idx * 150,
            "fuelType": "Petrol",
            "tax": 145,
            "mpg": 55.4,
            "engineSize": 1.0,
            "asking_price": 12000 + (idx % 5) * 900,
        }
        for idx in range(1, 76)
    ]
    big_batch = client.post("/api/v1/predict/batch", json={"items": big_items}).json()
    big_pdf = client.post(
        "/api/v1/report.pdf",
        json={"report_type": "fleet_batch", "batch_summary": big_batch["summary"], "batch_rows": big_batch["rows"]},
    )
    assert big_pdf.status_code == 200
    big_reader = PdfReader(io.BytesIO(big_pdf.content))
    big_text = "\n".join(page.extract_text() or "" for page in big_reader.pages)
    assert len(big_reader.pages) >= 2
    assert "F-075" in big_text

    # 5. Executive findings PDF fits cleanly within margins with Page X of Y chrome
    ef_pdf = client.post("/api/v1/report.pdf", json={"report_type": "executive_findings"})
    assert ef_pdf.status_code == 200
    ef_reader = PdfReader(io.BytesIO(ef_pdf.content))
    ef_text = "\n".join(page.extract_text() or "" for page in ef_reader.pages)
    assert "F10" in ef_text
    assert f"Page {len(ef_reader.pages)} of {len(ef_reader.pages)}" in ef_text


def test_p0_canonical_valuation_contract_and_pdf_parity(client):
    import io
    from decimal import Decimal, ROUND_HALF_UP
    from pypdf import PdfReader

    def fmt_hu(v: float) -> str:
        return f"{int(Decimal(str(float(v))).quantize(Decimal('1'), rounding=ROUND_HALF_UP)):,}"

    # 1. Incomplete partial payload MUST return 422 (no silent mileage=20000 fallback)
    r_incomplete = client.post(
        "/api/v1/report.pdf",
        json={
            "report_type": "benchmark_deal",
            "benchmark": {"model": "Fiesta", "year": 2018, "asking_price": 16495},
        },
    )
    assert r_incomplete.status_code == 422

    # 2. Stale/mixed snapshot metrics contradicting recomputed specs MUST return 422
    r_stale = client.post(
        "/api/v1/report.pdf",
        json={
            "report_type": "benchmark_deal",
            "benchmark": {
                "model": "Fiesta",
                "year": 2018,
                "transmission": "Manual",
                "mileage": 20000,
                "fuelType": "Petrol",
                "tax": 145,
                "mpg": 55.4,
                "engineSize": 1.0,
                "asking_price": 16495,
                "predicted_price": 13675.83,
            },
        },
    )
    assert r_stale.status_code == 422

    from ford.data import PROCESSED
    if PROCESSED.exists():
        # 3. Contradictory listing_id + mileage MUST return 422
        r_contra = client.post(
            "/api/v1/report.pdf",
            json={"report_type": "benchmark_deal", "benchmark": {"listing_id": 9840, "mileage": 20000}},
        )
        assert r_contra.status_code == 422

        # 4. Canonical listing #9840 API + PDF exact parity
        c_9840 = client.post("/api/v1/valuation/evaluate", json={"listing_id": 9840})
        assert c_9840.status_code == 200
        j_9840 = c_9840.json()
        assert j_9840["valuation_mode"] == "asking_price_benchmark"
        assert j_9840["subject"]["mileage"] == 7675
        assert j_9840["asking_price"] == 16495.0
        assert j_9840["ml_estimate"]["predicted_price"] == pytest.approx(13675.83, abs=0.05)
        assert j_9840["comparable_count"] == 271
        assert j_9840["benchmark_median"] == 11999.0
        assert j_9840["benchmark_p25"] == 11000.0
        assert j_9840["benchmark_p75"] == 12998.5
        assert j_9840["diff_pct"] == pytest.approx(37.47, abs=0.02)

        pdf_9840 = client.post(
            "/api/v1/report.pdf",
            json={"report_type": "benchmark_deal", "benchmark": {"listing_id": 9840}},
        )
        assert pdf_9840.status_code == 200
        text_9840 = "\n".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(pdf_9840.content)).pages)
        for token in [
            "7,675",
            "16,495",
            "13,675.83",
            f"{fmt_hu(j_9840['ml_estimate']['heuristic_band']['lower'])} – {fmt_hu(j_9840['ml_estimate']['heuristic_band']['upper'])}",
            "271",
            "11,999",
            "11,000 – 12,999",
            "+37.47%",
        ]:
            assert token in text_9840, f"Missing expected Case #9840 token: {token}"
        for stale_token in ["20,000", "308", "10,600", "10,707", "14,184", "55.6%"]:
            assert stale_token not in text_9840, f"Found stale default token in Case #9840 PDF: {stale_token}"
        norm_9840 = " ".join(text_9840.split())
        assert "90th percentile of absolute training out-of-fold (OOF) errors" in norm_9840
        assert "assessed separately on the 3,563-row historical holdout" in norm_9840
        assert "1996–2020 vehicle model years" in norm_9840
        assert "Strict 6-feature comparable benchmarks" in norm_9840
        assert "broad 4-feature descriptive peer distributions" in norm_9840
    else:
        # Public synthetic demo parity check against permitted k>=30 Fiesta 2018 benchmark cohort
        r_contra = client.post(
            "/api/v1/report.pdf",
            json={"report_type": "benchmark_deal", "benchmark": {"listing_id": 900001, "mileage": 250000}},
        )
        assert r_contra.status_code == 422
        demo_spec = {
            "model": "Fiesta",
            "year": 2018,
            "transmission": "Manual",
            "mileage": 7675,
            "fuelType": "Petrol",
            "tax": 145,
            "mpg": 55.4,
            "engineSize": 1.0,
            "asking_price": 16495,
            "reference_population": "train",
        }
        c_demo = client.post("/api/v1/valuation/evaluate", json=demo_spec)
        assert c_demo.status_code == 200
        j_demo = c_demo.json()
        assert j_demo["comparable_count"] == 271
        assert j_demo["benchmark_median"] == 11999.0
        pdf_demo = client.post("/api/v1/report.pdf", json={"report_type": "benchmark_deal", "benchmark": demo_spec})
        assert pdf_demo.status_code == 200
        text_demo = " ".join(" ".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(pdf_demo.content)).pages).split())
        assert "11,999" in text_demo
        assert "271" in text_demo

    # 5. Vehicle valuation WITHOUT asking_price uses distinct ML-only label & same cohort as API
    spec_20k = {
        "model": "Fiesta",
        "year": 2018,
        "transmission": "Manual",
        "mileage": 20000,
        "fuelType": "Petrol",
        "tax": 145,
        "mpg": 55.4,
        "engineSize": 1.0,
    }
    c_20k = client.post("/api/v1/valuation/evaluate", json=spec_20k)
    assert c_20k.status_code == 200
    j_20k = c_20k.json()
    assert j_20k["valuation_mode"] == "ml_estimate_only"
    assert j_20k["asking_price"] is None
    assert "(No Asking Price)" in j_20k["classification"]
    assert j_20k["ml_estimate"]["predicted_price"] == pytest.approx(12445.82, abs=0.05)

    pdf_20k = client.post("/api/v1/report.pdf", json={"report_type": "vehicle_valuation", "valuation": spec_20k})
    assert pdf_20k.status_code == 200
    text_20k = " ".join(" ".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(pdf_20k.content)).pages).split())
    assert "(No Asking Price)" in text_20k
    assert "Not Supplied" in text_20k
    assert "12,445.82" in text_20k
    assert f"{fmt_hu(j_20k['benchmark_p25'])} – {fmt_hu(j_20k['benchmark_p75'])}" in text_20k
    assert f"{j_20k['comparable_count']:,}" in text_20k

    # 6. Multi-model parity check: Focus + sparse Mustang
    focus_spec = {
        "model": "Focus",
        "year": 2018,
        "transmission": "Manual",
        "mileage": 18000,
        "fuelType": "Petrol",
        "tax": 145,
        "mpg": 55.4,
        "engineSize": 1.0,
        "asking_price": 14500,
        "reference_population": "train",
    }
    c_focus = client.post("/api/v1/valuation/evaluate", json=focus_spec).json()
    pdf_focus = client.post("/api/v1/report.pdf", json={"report_type": "benchmark_deal", "benchmark": focus_spec})
    assert pdf_focus.status_code == 200
    text_focus = "\n".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(pdf_focus.content)).pages)
    assert "18,000" in text_focus
    assert "14,500" in text_focus
    assert f"{c_focus['ml_estimate']['predicted_price']:,.2f}" in text_focus
    assert f"{c_focus['diff_pct']:+.2f}%" in text_focus
    assert f"{fmt_hu(c_focus['benchmark_p25'])} – {fmt_hu(c_focus['benchmark_p75'])}" in text_focus

    sparse_spec = {
        "model": "Mustang",
        "year": 2019,
        "transmission": "Manual",
        "mileage": 5000,
        "fuelType": "Petrol",
        "tax": 145,
        "mpg": 22.8,
        "engineSize": 5.0,
    }
    c_mustang = client.post("/api/v1/valuation/evaluate", json=sparse_spec).json()
    assert c_mustang["eligible"] is False
    pdf_mustang = client.post("/api/v1/report.pdf", json={"report_type": "vehicle_valuation", "valuation": sparse_spec})
    assert pdf_mustang.status_code == 200
    text_mustang = " ".join(" ".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(pdf_mustang.content)).pages).split())
    assert "Insufficient" in text_mustang
    assert "Broad 4-Feature Descriptive Peer Spread (Strict Benchmark Abstained)" in text_mustang
    assert "Strict 6-feature benchmark ABSTAINED" in text_mustang
    assert "90th percentile of absolute training out-of-fold (OOF) errors" in text_mustang
    assert f"{c_mustang['ml_estimate']['predicted_price']:,.2f}" in text_mustang


def test_vehicle_capabilities_and_registry_v130(client):
    r = client.get("/api/v1/vehicles")
    assert r.status_code == 200
    j = r.json()
    summary = j["registry_summary"]
    assert summary["validated_glb_models"] == 23
    assert summary["final_accepted_models"] == 23
    assert summary["rigged_wheel_models"] == 21

    by_model = {v["model"]: v for v in j["vehicles"]}
    disclosed_scans = {"Galaxy", "Edge"}
    for model_name, item in by_model.items():
        if model_name in disclosed_scans:
            continue
        caps = item["asset"]["capabilities"]
        assert caps["nativeGlb"] is True, model_name
        assert caps["paintCustomization"] is True, model_name
        assert caps["wheelRotation"] is True, model_name
        assert caps["frontSteering"] is True, model_name
        assert caps["lightAnimation"] is True, model_name
        assert caps["doorsOpenable"] is False, model_name
        assert caps["wheelNodeNames"] == ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"], model_name

    assert by_model["Mustang"]["asset"]["capabilities"]["steeringWheelRotation"] is True

    for scan_name in ["Galaxy", "Edge"]:
        caps = by_model[scan_name]["asset"]["capabilities"]
        assert caps["nativeGlb"] is True
        assert caps["paintCustomization"] is False
        assert caps["paintMethod"] == "baked_scan_fixed"
        assert caps["wheelRotation"] is False
        assert caps["doorsOpenable"] is False

    for built_name in ["B-MAX", "Fiesta", "Kuga", "Ranger", "Streetka", "Grand C-MAX", "Transit Tourneo"]:
        caps = by_model[built_name]["asset"]["capabilities"]
        assert caps["nativeGlb"] is True, built_name
        assert caps["wheelRotation"] is True, built_name
        assert caps["paintCustomization"] is True, built_name
        assert caps["doorsOpenable"] is False, built_name


def test_v21_observed_combinations_and_validation_consistency(client):
    cat = client.get("/api/v1/vehicles").json()
    assert len(cat["vehicles"]) == 23

    # Edge: Diesel 2016-2019 only; Petrol Edge must return 422 while typical_spec succeeds
    edge = client.get("/api/v1/vehicles/Edge").json()
    assert edge["observed_years"] == [2016, 2017, 2018, 2019]
    assert all(c["fuelType"] == "Diesel" for c in edge["observed_combinations"])
    assert edge["typical_spec"]["fuelType"] == "Diesel"
    assert client.post("/api/v1/valuation/evaluate", json={**edge["typical_spec"], "reference_population": "train"}).status_code == 200
    invalid_edge = {**edge["typical_spec"], "fuelType": "Petrol", "transmission": "Manual", "engineSize": 1.0}
    assert client.post("/api/v1/valuation/evaluate", json=invalid_edge).status_code == 422

    # Ranger: 2013 Diesel Manual 3.2L only; 2012 must return 422 while 2013 succeeds
    ranger = client.get("/api/v1/vehicles/Ranger").json()
    assert ranger["observed_years"] == [2013]
    assert ranger["typical_spec"]["year"] == 2013
    assert client.post("/api/v1/valuation/evaluate", json={**ranger["typical_spec"], "reference_population": "train"}).status_code == 200
    assert client.post("/api/v1/valuation/evaluate", json={**ranger["typical_spec"], "year": 2012}).status_code == 422

    # Every one of all 23 models exposes valid observed_combinations and a typical_spec that passes valuation
    for item in cat["vehicles"]:
        prof = client.get(f"/api/v1/vehicles/{item['model']}").json()
        assert len(prof["observed_years"]) >= 1
        assert len(prof["observed_combinations"]) >= 1
        ts = prof["typical_spec"]
        assert ts is not None
        assert ts["year"] in prof["observed_years"]
        r = client.post("/api/v1/valuation/evaluate", json={**ts, "reference_population": "train"})
        assert r.status_code == 200, f"{item['model']} failed typical_spec valuation: {r.text}"
