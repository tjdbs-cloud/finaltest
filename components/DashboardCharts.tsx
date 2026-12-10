"use client";

import React, { useState } from "react";

export interface ChartDatum {
  label: string;
  value: number;
  subValue?: number;
  unit?: string;
  subLabel?: string;
}

interface InteractiveBarChartProps {
  title: string;
  subtitle?: string;
  data: ChartDatum[];
  unit?: string;
  height?: number;
  horizontal?: boolean;
  accentColor?: string;
}

export function InteractiveBarChart({
  title,
  subtitle,
  data,
  unit = "개",
  horizontal = false,
  accentColor = "#1A1B23",
}: InteractiveBarChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxVal = Math.max(...data.map((d) => d.value), 1);
  const totalVal = data.reduce((acc, d) => acc + d.value, 0);

  return (
    <article className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-4 relative">
      <header className="flex flex-col gap-0.5">
        <h3 className="text-[15px] font-semibold text-on-surface">{title}</h3>
        {subtitle && (
          <p className="text-[12px] text-on-surface-variant">{subtitle}</p>
        )}
      </header>

      {data.length === 0 ? (
        <div className="h-44 flex items-center justify-center text-[13px] text-on-surface-variant">
          표시할 데이터가 없습니다.
        </div>
      ) : horizontal ? (
        <div className="flex flex-col gap-2.5">
          {data.map((item, idx) => {
            const pct = maxVal > 0 ? (item.value / maxVal) * 100 : 0;
            const share = totalVal > 0 ? (item.value / totalVal) * 100 : 0;
            const isHovered = hoveredIdx === idx;
            return (
              <div
                key={item.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="relative flex flex-col gap-1 p-1.5 -mx-1.5 rounded hover:bg-surface-container-low transition-colors cursor-default"
              >
                <div className="flex items-center justify-between text-[12px]">
                  <span className="font-medium text-on-surface truncate max-w-[65%]">
                    {item.label}
                  </span>
                  <span className="font-display text-on-surface tabular-nums">
                    {item.value.toLocaleString()}
                    {item.unit ?? unit}
                    <span className="text-on-surface-variant ml-1">
                      ({share.toFixed(1)}%)
                    </span>
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-surface-container overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{
                      width: `${Math.max(pct, 2)}%`,
                      backgroundColor: isHovered ? "#535F78" : accentColor,
                    }}
                  />
                </div>
                {isHovered && (
                  <div className="absolute right-2 -top-7 z-20 px-2.5 py-1 rounded bg-primary text-on-primary text-[11px] font-medium shadow-sm pointer-events-none whitespace-nowrap">
                    {item.label}: {item.value.toLocaleString()}
                    {item.unit ?? unit} ({share.toFixed(1)}%)
                    {item.subLabel ? ` · ${item.subLabel}` : ""}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="relative pt-6">
          <div className="flex items-end gap-2 h-44 border-b border-outline-variant pb-1">
            {data.map((item, idx) => {
              const pct = maxVal > 0 ? (item.value / maxVal) * 100 : 0;
              const share = totalVal > 0 ? (item.value / totalVal) * 100 : 0;
              const isHovered = hoveredIdx === idx;
              return (
                <div
                  key={item.label}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="relative flex-1 h-full flex flex-col justify-end items-center group cursor-default"
                >
                  {isHovered && (
                    <div className="absolute -top-8 z-20 px-2.5 py-1 rounded bg-primary text-on-primary text-[11px] font-medium shadow-sm pointer-events-none whitespace-nowrap">
                      {item.label}: {item.value.toLocaleString()}
                      {item.unit ?? unit} ({share.toFixed(1)}%)
                    </div>
                  )}
                  <div
                    className="w-full max-w-[36px] rounded-t transition-all duration-200"
                    style={{
                      height: `${Math.max(pct, 4)}%`,
                      backgroundColor: isHovered ? "#535F78" : accentColor,
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-2 pt-2">
            {data.map((item) => (
              <div
                key={item.label}
                className="flex-1 text-center text-[11px] text-on-surface-variant truncate"
                title={item.label}
              >
                {item.label}
              </div>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}
