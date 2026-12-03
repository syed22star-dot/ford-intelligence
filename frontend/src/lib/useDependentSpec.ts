"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api, ApiError } from "./api";
import type { MetadataResponse, VehiclePredictionInput, VehicleProfileResponse } from "./types";
import {
  formatValuationErrorMessage,
  getDependentSpecOptions,
  pickSuggestedValidSpec,
  precheckVehicleSpec,
  serializeSpecFingerprint,
  type DependentSpecOptions,
  type ValuationMachineStatus,
  type ValuationPrecheck,
} from "./valuationState";

export function getCachedVehicleProfile(modelName: string): Promise<VehicleProfileResponse> {
  return api.vehicleProfile(modelName);
}

export interface UseValuationControllerOptions<TForm extends VehiclePredictionInput, TResult> {
  form: TForm;
  setForm: React.Dispatch<React.SetStateAction<TForm>>;
  meta: MetadataResponse | null;
  askingPrice?: number | null;
  referencePopulation?: "train" | "all";
  onModelSync?: (modelName: string) => void;
  fetcher: (payload: TForm, signal: AbortSignal) => Promise<TResult>;
  isSparseResult?: (res: TResult) => boolean;
}

export function useValuationController<TForm extends VehiclePredictionInput, TResult>({
  form,
  setForm,
  meta,
  askingPrice,
  referencePopulation = "train",
  onModelSync,
  fetcher,
  isSparseResult,
}: UseValuationControllerOptions<TForm, TResult>) {
  const [profile, setProfile] = useState<VehicleProfileResponse | null>(null);
  const [status, setStatus] = useState<ValuationMachineStatus>("idle");
  const [result, setResult] = useState<TResult | null>(null);
  const [evaluatedFingerprint, setEvaluatedFingerprint] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hydratingModel, setHydratingModel] = useState(false);

  const requestSeqRef = useRef(0);
  const profileSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const latestProfileRef = useRef(profile);
  const latestMetaRef = useRef(meta);
  const latestAskingPriceRef = useRef(askingPrice);
  const latestRefPopRef = useRef(referencePopulation);
  const latestFetcherRef = useRef(fetcher);
  const latestIsSparseRef = useRef(isSparseResult);
  const latestOnModelSyncRef = useRef(onModelSync);
  const latestFormRef = useRef(form);

  useLayoutEffect(() => {
    latestProfileRef.current = profile;
    latestMetaRef.current = meta;
    latestAskingPriceRef.current = askingPrice;
    latestRefPopRef.current = referencePopulation;
    latestFetcherRef.current = fetcher;
    latestIsSparseRef.current = isSparseResult;
    latestOnModelSyncRef.current = onModelSync;
    latestFormRef.current = form;
  });

  const currentFingerprint = useMemo(
    () =>
      serializeSpecFingerprint({
        ...form,
        asking_price: askingPrice ?? null,
        reference_population: referencePopulation,
      }),
    [form, askingPrice, referencePopulation]
  );

  const isDirty = evaluatedFingerprint !== null && evaluatedFingerprint !== currentFingerprint;

  const dependentOptions: DependentSpecOptions = useMemo(
    () => getDependentSpecOptions(profile, form, meta),
    [profile, form, meta]
  );

  const precheck: ValuationPrecheck = useMemo(
    () => precheckVehicleSpec(form, profile, meta, askingPrice),
    [form, profile, meta, askingPrice]
  );

  // Clear abort controllers on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  // Load cached profile whenever form.model changes
  useEffect(() => {
    if (!form.model?.trim()) return;
    const seq = ++profileSeqRef.current;
    getCachedVehicleProfile(form.model)
      .then((prof) => {
        if (seq !== profileSeqRef.current) return;
        setProfile(prof);
      })
      .catch(() => {
        // Keep current profile null safely without blocking manual API fallback
      });
  }, [form.model]);

  const invalidateOutputs = useCallback((nextStatus: ValuationMachineStatus = "idle") => {
    abortRef.current?.abort();
    requestSeqRef.current += 1;
    setResult(null);
    setEvaluatedFingerprint(null);
    setStatus(nextStatus);
  }, []);

  const executeValuation = useCallback(
    async (payload: TForm, profileOverride?: VehicleProfileResponse | null) => {
      const seq = ++requestSeqRef.current;
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      let activeProf = profileOverride !== undefined ? profileOverride : latestProfileRef.current;
      if (
        payload.model?.trim() &&
        (!activeProf || activeProf.model.trim().toLowerCase() !== payload.model.trim().toLowerCase())
      ) {
        try {
          const loadedProf = await getCachedVehicleProfile(payload.model);
          if (seq !== requestSeqRef.current || ctrl.signal.aborted) return null;
          latestProfileRef.current = loadedProf;
          setProfile(loadedProf);
          activeProf = loadedProf;
        } catch {
          // Proceed cleanly to backend API validation if profile endpoint unavailable
        }
      }
      if (payload.model?.trim()) {
        latestOnModelSyncRef.current?.(payload.model);
      }
      const askVal = latestAskingPriceRef.current;
      const refPopVal = latestRefPopRef.current;
      const specFp = serializeSpecFingerprint({
        ...payload,
        asking_price:
          askVal !== undefined
            ? askVal
            : "asking_price" in payload && typeof (payload as Record<string, unknown>).asking_price === "number"
            ? ((payload as Record<string, unknown>).asking_price as number)
            : null,
        reference_population:
          "reference_population" in payload &&
          ((payload as Record<string, unknown>).reference_population === "train" ||
            (payload as Record<string, unknown>).reference_population === "all")
            ? ((payload as Record<string, unknown>).reference_population as "train" | "all")
            : refPopVal,
      });

      const localCheck = precheckVehicleSpec(
        payload,
        activeProf,
        latestMetaRef.current,
        "asking_price" in payload && typeof (payload as Record<string, unknown>).asking_price === "number"
          ? ((payload as Record<string, unknown>).asking_price as number)
          : askVal
      );

      if (!localCheck.valid && localCheck.reason) {
        setResult(null);
        setEvaluatedFingerprint(null);
        setErrorMsg(localCheck.reason);
        setStatus("unsupported");
        return null;
      }

      setStatus("loading");
      setErrorMsg(null);

      try {
        const res = await latestFetcherRef.current(payload, ctrl.signal);
        if (seq !== requestSeqRef.current || ctrl.signal.aborted) return null;
        setResult(res);
        setEvaluatedFingerprint(specFp);
        setErrorMsg(null);
        setStatus(latestIsSparseRef.current?.(res) ? "sparse" : "success");
        return res;
      } catch (err) {
        if ((err as Error)?.name === "AbortError" || seq !== requestSeqRef.current) {
          return null;
        }
        // CRITICAL: Never retain stale estimates, benchmarks, or charts after an invalid/error response.
        setResult(null);
        setEvaluatedFingerprint(null);
        const raw = err instanceof ApiError || err instanceof Error ? err.message : "Valuation request failed.";
        const formatted = formatValuationErrorMessage(raw, payload, activeProf);
        setErrorMsg(formatted);
        const isUnsupported = err instanceof ApiError && err.status === 422;
        setStatus(isUnsupported ? "unsupported" : "error");
        return null;
      }
    },
    []
  );

  const selectModelAndHydrate = useCallback(
    async (
      modelName: string,
      buildPayload: (typical: NonNullable<VehicleProfileResponse["typical_spec"]>, prof: VehicleProfileResponse) => TForm,
      autoRun = true
    ) => {
      latestOnModelSyncRef.current?.(modelName);
      setHydratingModel(true);
      setErrorMsg(null);
      // Clear prior model's estimate immediately while switching so stale numbers never masquerade as new model
      invalidateOutputs("validating");

      try {
        const prof = await getCachedVehicleProfile(modelName);
        latestProfileRef.current = prof;
        setProfile(prof);
        const validSpec = prof.typical_spec ?? pickSuggestedValidSpec(prof, { model: prof.model }, true);
        if (validSpec) {
          const hydrated = buildPayload(
            { ...validSpec, asking_price: validSpec.asking_price ?? Math.round(prof.summary.median_price ?? 12000) },
            prof
          );
          setForm(hydrated);
          if (autoRun) {
            await executeValuation(hydrated, prof);
          } else {
            setStatus("idle");
          }
          return prof;
        }
      } catch (err) {
        setResult(null);
        setStatus("error");
        setErrorMsg(err instanceof Error ? err.message : `Failed to load specification profile for ${modelName}.`);
      } finally {
        setHydratingModel(false);
      }
      return null;
    },
    [executeValuation, invalidateOutputs, setForm]
  );

  const applySuggestedValidSpec = useCallback(
    async (
      buildPayload: (suggested: VehiclePredictionInput & { asking_price?: number }) => TForm,
      autoRun = true
    ) => {
      const curProf = latestProfileRef.current;
      const curForm = latestFormRef.current;
      const suggested =
        precheckVehicleSpec(curForm, curProf, latestMetaRef.current, latestAskingPriceRef.current).suggestedSpec ??
        pickSuggestedValidSpec(curProf, curForm, false);
      if (!suggested) return;
      const next = buildPayload(suggested);
      setForm(next);
      latestOnModelSyncRef.current?.(suggested.model);
      if (autoRun) {
        await executeValuation(next, curProf);
      } else {
        setStatus("idle");
        setErrorMsg(null);
      }
    },
    [executeValuation, setForm]
  );

  // Immediately clear visible valid state if local inputs become pre-check invalid
  useEffect(() => {
    if (!profile) return;
    if (!precheck.valid && (result !== null || status === "success" || status === "sparse")) {
      setResult(null);
      setEvaluatedFingerprint(null);
      setStatus("unsupported");
      setErrorMsg(precheck.reason);
    }
  }, [precheck.valid, precheck.reason, profile, result, status]);

  return {
    profile,
    setProfile,
    status,
    result,
    setResult,
    errorMsg,
    setErrorMsg,
    isDirty,
    hydratingModel,
    dependentOptions,
    precheck,
    invalidateOutputs,
    executeValuation,
    selectModelAndHydrate,
    applySuggestedValidSpec,
  };
}
