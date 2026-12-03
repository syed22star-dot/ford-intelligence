# Zero-Cost Cloud Deployment Guide (GitHub Free + Render Free + Vercel Hobby)

**Strict Constraints:** Zero Hostinger, zero `arcile.shop`, zero custom domains/DNS, zero database add-ons, and **₹0** total infrastructure cost using platform-provided `.onrender.com` and `.vercel.app` HTTPS URLs.

---

## 1. Public-Release Blocker Resolution Summary

| Area | Finding | Resolution Applied in Deploy Repo |
|---|---|---|
| **Dataset Redistribution** | Kaggle UK dataset matches third-party scraped classifieds lacking redistribution clearance | Purged `listings.csv`, `holdout_predictions.csv`, `holdout_benchmark_evaluation.csv`, and `ford.sqlite`; kept only `n >= 30` cohorts + labeled Synthetic Demo CSVs + `HTTP 403` CSV export gate |
| **Row Caching & Previews** | CDN caching or screenshots of scraped holdout rows | Enforced `Cache-Control: no-store, private` on all row/demo routes; excluded Power BI row-table captures (`Pages 01 & 06`) and `15` unverified `assets/previews/` JPGs |
| **Ford Trademark Logo** | Italic `"Ford"` oval emblem risked trade-dress confusion on a public site | Replaced with neutral geometric `FI` emblem (`FordBrandEmblem.tsx`, `reports.py`) while preserving descriptive vehicle references & non-affiliation disclosures |
| **Dependency Vulnerabilities** | `pydantic 2.13.5` fell within `CVE-2026-133429` (`< 2.14.2`) window | Upgraded `backend/requirements.txt` to **`pydantic==2.14.4`** alongside `starlette==1.10.0`, `fastapi==0.165.0`, `pillow>=13.0.0`, `reportlab>=4.2.0`; `npm audit --omit=dev` shows `0` issues |

---

## 2. Browser Authentication Steps Required From Owner

Because `gh`, `vercel`, and `render` CLIs/credentials are not configured locally (and private tokens must never be pasted into chat), sign in via your personal browser accounts:

1. **GitHub Free (Personal Account `SyedAhamed-Eng`):**
   - Go to https://github.com/new and create a **Private** repository (e.g., `ford-intelligence-public-demo`).
   - Run `git remote add origin https://github.com/SyedAhamed-Eng/<repo>.git` inside `ford-intelligence-deploy/` and authenticate through Git Credential Manager / browser OAuth on `git push -u origin main`.
2. **Render Free (`dashboard.render.com`):**
   - Sign in with GitHub -> **New + -> Blueprint** (or **Web Service**) -> select the private repo (`plan: Free`, `runtime: Docker`, `./deployment/Dockerfile.backend`).
   - Note the live backend URL (e.g., `https://ford-intelligence-api.onrender.com`).
3. **Vercel Hobby (`vercel.com`):**
   - Sign in with your **personal** GitHub account -> **Add New Project** -> import the repo -> set **Root Directory** to `frontend`.
   - Add environment variable `NEXT_PUBLIC_API_BASE_URL=https://<your-render-service>.onrender.com`.
   - Deploy and note `https://<your-project>.vercel.app`.
4. **Finalize CORS Origin on Render:**
   - In Render → **Environment**, set `ALLOWED_ORIGINS` to your exact `https://<your-project>.vercel.app` URL and adjust `ALLOWED_ORIGIN_REGEX` if your slug differs from `ford-intelligence`, then redeploy once.

---

## 3. Known Limitations & Rollback Procedure

- **Limitations:** Render Free sleeps after `15` minutes idle (`30–60s` cold start; handled by the UI warmup banner & retries), caps egress at `5 GB/mo`, and Vercel Hobby allows non-commercial portfolio projects only (`100 GB/mo`).
- **Rollback:** Original frozen local workspace (`ford-intelligence/`), `Ford_Intelligence_Final_Freeze_20261203.zip`, `ford-bi-showcase-deploy/`, and `Ford_Command_Center_Frozen_20261128.pbix` remain untouched. In the cloud, rollback instantaneously via Vercel **Deployments → Instant Rollback**, Render **Manual Deploy → Earlier Commit**, or disable public traffic by pausing the Render service and deleting the Vercel deployment.
