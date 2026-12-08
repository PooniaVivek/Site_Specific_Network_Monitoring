"use client";

import React, { useState } from "react";

export interface BandPoint {
  hour: number;
  baseline_center: number;
  baseline_scale: number;
  local_upper_band: number;
  local_lower_band: number;
  hourly_p95: number;
  hourly_count: number;
}

interface DiurnalBandChartProps {
  bands: BandPoint[];
  globalThreshold: number | null;
  parameter: string;
  stationName: string;
}

export default function DiurnalBandChart({
  bands,
  globalThreshold,
  parameter,
  stationName,
}: DiurnalBandChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!bands || bands.length === 0) {
    return (
      <div className="flex h-72 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/50 text-sm text-slate-400">
        No diurnal baseline data available for {stationName} ({parameter}).
      </div>
    );
  }

  const width = 820;
  const height = 300;
  const pad = { top: 24, right: 24, bottom: 38, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxBand = Math.max(
    ...bands.map((b) => Math.max(b.local_upper_band, b.hourly_p95)),
    globalThreshold ?? 0,
    1
  );
  const yMax = maxBand * 1.12;

  const xFor = (idx: number) =>
    pad.left + (idx / Math.max(1, bands.length - 1)) * plotW;
  const yFor = (val: number) => pad.top + plotH - (val / yMax) * plotH;

  const upperPoints = bands.map((b, i) => `${xFor(i)},${yFor(b.local_upper_band)}`);
  const lowerPoints = [...bands]
    .reverse()
    .map((b, i) => `${xFor(bands.length - 1 - i)},${yFor(b.local_lower_band)}`);
  const areaPath = `M ${upperPoints.join(" L ")} L ${lowerPoints.join(" L ")} Z`;

  const medianLine = `M ${bands
    .map((b, i) => `${xFor(i)},${yFor(b.baseline_center)}`)
    .join(" L ")}`;
  const p95Line = `M ${bands
    .map((b, i) => `${xFor(i)},${yFor(b.hourly_p95)}`)
    .join(" L ")}`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * yMax);
  const hovered = hoverIdx !== null ? bands[hoverIdx] : null;

  return (
    <div className="relative rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            24-Hour Diurnal Baseline Profile — {stationName} ({parameter.toUpperCase()})
          </h3>
          <p className="text-xs text-slate-400">
            Hourly median ± Z×MAD normal operating band vs. static global threshold
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500/35 border border-emerald-400" />
            Site Normal Band
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-emerald-400" />
            Hourly Median
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-amber-400" />
            Hourly P95
          </span>
          {globalThreshold !== null && (
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-rose-500" />
              Global Threshold ({globalThreshold.toFixed(2)})
            </span>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto select-none overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        {yTicks.map((val, i) => {
          const y = yFor(val);
          return (
            <g key={i}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="#1e293b"
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 text-[10px]"
              >
                {val >= 100 ? val.toFixed(0) : val.toFixed(1)}
              </text>
            </g>
          );
        })}

        {bands.map((b, i) =>
          i % 3 === 0 ? (
            <text
              key={b.hour}
              x={xFor(i)}
              y={height - 12}
              textAnchor="middle"
              className="fill-slate-400 text-[10px]"
            >
              {String(b.hour).padStart(2, "0")}:00
            </text>
          ) : null
        )}

        <path d={areaPath} fill="rgba(16, 185, 129, 0.18)" />
        <path
          d={p95Line}
          fill="none"
          stroke="#fbbf24"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />
        <path d={medianLine} fill="none" stroke="#10b981" strokeWidth="2.2" />

        {globalThreshold !== null && (
          <line
            x1={pad.left}
            x2={width - pad.right}
            y1={yFor(globalThreshold)}
            y2={yFor(globalThreshold)}
            stroke="#f43f5e"
            strokeWidth="2"
            strokeDasharray="6 4"
          />
        )}

        {hoverIdx !== null && hovered && (
          <g>
            <line
              x1={xFor(hoverIdx)}
              x2={xFor(hoverIdx)}
              y1={pad.top}
              y2={height - pad.bottom}
              stroke="#64748b"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <circle
              cx={xFor(hoverIdx)}
              cy={yFor(hovered.baseline_center)}
              r="4.5"
              fill="#10b981"
              stroke="#0f172a"
              strokeWidth="1.5"
            />
            <circle
              cx={xFor(hoverIdx)}
              cy={yFor(hovered.local_upper_band)}
              r="3.5"
              fill="#34d399"
            />
          </g>
        )}

        {bands.map((_, i) => (
          <rect
            key={i}
            x={xFor(i) - plotW / (bands.length * 2)}
            y={pad.top}
            width={plotW / bands.length}
            height={plotH}
            fill="transparent"
            onMouseEnter={() => setHoverIdx(i)}
          />
        ))}
      </svg>

      {hovered && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs text-slate-300">
          <span className="font-semibold text-emerald-400">
            Hour {String(hovered.hour).padStart(2, "0")}:00 UTC
          </span>
          <span>Median: {hovered.baseline_center.toFixed(2)}</span>
          <span>MAD Scale: {hovered.baseline_scale.toFixed(2)}</span>
          <span>
            Normal Band: [{hovered.local_lower_band.toFixed(2)},{" "}
            {hovered.local_upper_band.toFixed(2)}]
          </span>
          <span>P95: {hovered.hourly_p95.toFixed(2)}</span>
          <span>Samples: {hovered.hourly_count}</span>
        </div>
      )}
    </div>
  );
}
