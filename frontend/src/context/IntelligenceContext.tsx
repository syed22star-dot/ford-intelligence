"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { EMPTY_FILTERS, type Filters, type VehiclePredictionInput } from "@/lib/types";

export const SAMPLE_ESTIMATOR_INPUT: VehiclePredictionInput = {
  model: "Fiesta",
  year: 2018,
  transmission: "Manual",
  mileage: 20000,
  fuelType: "Petrol",
  tax: 145,
  mpg: 55.4,
  engineSize: 1.0,
};

interface IntelligenceContextValue {
  filters: Filters;
  setFilters: React.Dispatch<React.SetStateAction<Filters>>;
  resetFilters: () => void;
  activeFilterCount: number;
  selectedModel: string;
  setSelectedModel: (model: string) => void;
  compareModels: string[];
  toggleCompareModel: (model: string) => void;
  setCompareModels: (models: string[]) => void;
  estimatorInput: VehiclePredictionInput;
  setEstimatorInput: (input: VehiclePredictionInput) => void;
  darkMode: boolean;
  toggleDarkMode: () => void;
  lightweightMode: boolean;
  lightweightReason: string | null;
  modeResolved: boolean;
  toggleLightweightMode: () => void;
  backendStatus: "ready" | "waking" | "error";
  retryBackendWarmup: () => void;
}

const IntelligenceContext = createContext<IntelligenceContextValue | null>(null);

export function IntelligenceProvider({ children }: { children: React.ReactNode }) {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [selectedModel, setSelectedModel] = useState<string>("Fiesta");
  const [compareModels, setCompareModels] = useState<string[]>(["Fiesta", "Focus", "Kuga"]);
  const [estimatorInput, setEstimatorInput] = useState<VehiclePredictionInput>(SAMPLE_ESTIMATOR_INPUT);
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [lightweightMode, setLightweightMode] = useState<boolean>(false);
  const [lightweightReason, setLightweightReason] = useState<string | null>(null);
  const [modeResolved, setModeResolved] = useState<boolean>(false);
  const [backendStatus, setBackendStatus] = useState<"ready" | "waking" | "error">("ready");
  const [warmupNonce, setWarmupNonce] = useState<number>(0);

  const retryBackendWarmup = useCallback(() => {
    setWarmupNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    const saved = window.localStorage.getItem("ford_intel_theme");
    if (saved === "dark") {
      setDarkMode(true);
      document.documentElement.classList.add("dark");
    }
    const savedLite = window.localStorage.getItem("ford_intel_lightweight_mode");
    if (savedLite === "light") {
      setLightweightMode(true);
      setLightweightReason("User preference (Lite 3D)");
    } else if (savedLite === "full") {
      setLightweightMode(false);
      setLightweightReason(null);
    } else {
      const nav = navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      };
      const conn = nav.connection;
      const slowConn =
        Boolean(conn?.saveData) ||
        /^(slow-2g|2g|3g)$/i.test(conn?.effectiveType ?? "");
      const narrowMobile = window.innerWidth < 768;
      if (slowConn || narrowMobile) {
        setLightweightMode(true);
        setLightweightReason(
          conn?.saveData
            ? "Auto-enabled (Save-Data)"
            : slowConn
              ? `Auto-enabled (${conn?.effectiveType ?? "slow"} connection)`
              : "Auto-enabled (mobile viewport)"
        );
      }
    }
    setModeResolved(true);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const slowTimer = setTimeout(() => {
      if (active) setBackendStatus("waking");
    }, 1800);

    api
      .health({ timeoutMs: 30000, maxAttempts: 4, signal: controller.signal })
      .then(() => {
        clearTimeout(slowTimer);
        if (active) setBackendStatus("ready");
      })
      .catch(() => {
        clearTimeout(slowTimer);
        if (active && !controller.signal.aborted) {
          setBackendStatus("error");
        }
      });

    return () => {
      active = false;
      clearTimeout(slowTimer);
      controller.abort();
    };
  }, [warmupNonce]);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      window.localStorage.setItem("ford_intel_theme", next ? "dark" : "light");
      return next;
    });
  }, []);

  const toggleLightweightMode = useCallback(() => {
    setLightweightMode((prev) => {
      const next = !prev;
      window.localStorage.setItem("ford_intel_lightweight_mode", next ? "light" : "full");
      setLightweightReason(next ? "User preference (Lite 3D)" : null);
      return next;
    });
  }, []);

  const resetFilters = useCallback(() => {
    setFilters(EMPTY_FILTERS);
  }, []);

  const toggleCompareModel = useCallback((model: string) => {
    setCompareModels((prev) => {
      if (prev.includes(model)) {
        return prev.length > 2 ? prev.filter((m) => m !== model) : prev;
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), model];
      }
      return [...prev, model];
    });
  }, []);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.models.length) count += filters.models.length;
    if (filters.fuel_types.length) count += filters.fuel_types.length;
    if (filters.transmissions.length) count += filters.transmissions.length;
    if (filters.engine_sizes.length) count += filters.engine_sizes.length;
    if (filters.year_min !== null || filters.year_max !== null) count += 1;
    if (filters.price_min !== null || filters.price_max !== null) count += 1;
    if (filters.mileage_min !== null || filters.mileage_max !== null) count += 1;
    if (filters.mpg_min !== null || filters.mpg_max !== null) count += 1;
    return count;
  }, [filters]);

  const value = useMemo(
    () => ({
      filters,
      setFilters,
      resetFilters,
      activeFilterCount,
      selectedModel,
      setSelectedModel,
      compareModels,
      toggleCompareModel,
      setCompareModels,
      estimatorInput,
      setEstimatorInput,
      darkMode,
      toggleDarkMode,
      lightweightMode,
      lightweightReason,
      modeResolved,
      toggleLightweightMode,
      backendStatus,
      retryBackendWarmup,
    }),
    [
      filters,
      resetFilters,
      activeFilterCount,
      selectedModel,
      compareModels,
      toggleCompareModel,
      estimatorInput,
      darkMode,
      toggleDarkMode,
      lightweightMode,
      lightweightReason,
      modeResolved,
      toggleLightweightMode,
      backendStatus,
      retryBackendWarmup,
    ]
  );

  return <IntelligenceContext.Provider value={value}>{children}</IntelligenceContext.Provider>;
}

export function useIntelligence(): IntelligenceContextValue {
  const ctx = useContext(IntelligenceContext);
  if (!ctx) throw new Error("useIntelligence must be used inside IntelligenceProvider");
  return ctx;
}
