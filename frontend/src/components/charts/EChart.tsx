"use client";

import React, { useEffect, useRef } from "react";
import * as echarts from "echarts";
import { useIntelligence } from "@/context/IntelligenceContext";

export interface EChartProps {
  option: echarts.EChartsOption;
  height?: number | string;
  ariaLabel: string;
  onChartClick?: (params: unknown) => void;
  className?: string;
}

export function EChart({
  option,
  height = 320,
  ariaLabel,
  onChartClick,
  className = "",
}: EChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);
  const clickRef = useRef(onChartClick);
  const { darkMode } = useIntelligence();

  useEffect(() => {
    clickRef.current = onChartClick;
  }, [onChartClick]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const chart = echarts.init(el, undefined, { renderer: "canvas" });
    instanceRef.current = chart;

    const handleClick = (params: unknown) => {
      clickRef.current?.(params);
    };
    chart.on("click", handleClick);

    const observer = new ResizeObserver(() => {
      chart.resize();
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      el.removeAttribute("data-echart-ready");
      chart.off("click", handleClick);
      chart.dispose();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = instanceRef.current;
    if (!chart) return;
    const textColor = darkMode ? "#E2E8F0" : "#1E293B";
    const splitColor = darkMode ? "#244464" : "#CBD5E1";

    const merged: echarts.EChartsOption = {
      backgroundColor: "transparent",
      textStyle: {
        fontFamily: "var(--font-inter), Inter, system-ui, sans-serif",
        fontSize: 12,
        color: textColor,
      },
      ...option,
    };

    if (merged.tooltip && !Array.isArray(merged.tooltip)) {
      merged.tooltip = {
        backgroundColor: darkMode ? "#0B1D2E" : "#FFFFFF",
        borderColor: darkMode ? "#2E547A" : "#CBD5E1",
        textStyle: { color: textColor, fontSize: 12 },
        ...merged.tooltip,
      };
    }

    if (merged.xAxis && !Array.isArray(merged.xAxis)) {
      merged.xAxis = {
        axisLabel: { color: textColor, fontSize: 12 },
        nameTextStyle: { color: textColor, fontSize: 12, fontWeight: 600 },
        axisLine: { lineStyle: { color: splitColor } },
        splitLine: { lineStyle: { color: splitColor, type: "dashed" } },
        ...merged.xAxis,
      };
    }
    if (merged.yAxis && !Array.isArray(merged.yAxis)) {
      merged.yAxis = {
        axisLabel: { color: textColor, fontSize: 12 },
        nameTextStyle: { color: textColor, fontSize: 12, fontWeight: 600 },
        axisLine: { lineStyle: { color: splitColor } },
        splitLine: { lineStyle: { color: splitColor, type: "dashed" } },
        ...merged.yAxis,
      };
    }

    chart.setOption(merged, { notMerge: true });
    containerRef.current?.setAttribute("data-echart-ready", "true");
  }, [option, darkMode]);

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={ariaLabel}
      style={{ height: typeof height === "number" ? `${height}px` : height, width: "100%" }}
      className={className}
    />
  );
}
