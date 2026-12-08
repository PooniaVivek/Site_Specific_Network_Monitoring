"use client";

import React, { useState } from "react";
import type { ScoreResult } from "@/lib/data";

export interface TelemetryPoint extends ScoreResult {
  timestamp: string;
  hourLabel: string;
}

interface TelemetryChartProps {
  points: TelemetryPoint[];
  globalThreshold: number | null;
  parameter: string;
}

export default function TelemetryChart({
  points,
  globalThreshold,
  parameter,
}: TelemetryChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!points || points.length === 0) {
    return (
      <div className="flex h-72 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/50 text-sm text-slate-400">
        No telemetry stream available.
      </div>
    );
  }

  const width = 820;
  const height = 290;
  const pad = { top: 24, right: 24, bottom: 38, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const yMax =
    Math.max(
      ...points.map((p) => Math.max(p.value, p.local_upper_band)),
      globalThreshold ?? 0,
      1
    ) * 1.12;

  const xFor = (i: number) =>
    pad.left + (i / Math.max(1, points.length - 1)) * plotW;
  const yFor = (v: number) => pad.top + plotH - (v / yMax) * plotH;

  const upperPts = points.map((p, i) => `${xFor(i)},${yFor(p.local_upper_band)}`);
  const lowerPts = [...points]
    .reverse()
    .map((p, i) => `${xFor(points.length - 1 - i)},${yFor(p.local_lower_band)}`);
  const bandPath = `M ${upperPts.join(" L ")} L ${lowerPts.join(" L ")} Z`;

  const valuePath = `M ${points
    .map((p, i) => `${xFor(i)},${yFor(p.value)}`)
    .join(" L ")}`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * yMax);
  const hovered = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            48-Hour Telemetry &amp; Anomaly Detection ({parameter.toUpperCase()})
          </h3>
          <p className="text-xs text-slate-400">
            Simulated hourly stream grounded in site diurnal Median/MAD with localized spike detection
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-sky-400" />
            Observed
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-orange-500" />
            Local Alarm
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-rose-500" />
            Global-Only False Alarm
          </span>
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

        {points.map((p, i) =>
          i % 8 === 0 ? (
            <text
              key={p.timestamp}
              x={xFor(i)}
              y={height - 12}
              textAnchor="middle"
              className="fill-slate-400 text-[10px]"
            >
              {p.hourLabel}
            </text>
          ) : null
        )}

        <path d={bandPath} fill="rgba(16, 185, 129, 0.14)" />

        {globalThreshold !== null && (
          <line
            x1={pad.left}
            x2={width - pad.right}
            y1={yFor(globalThreshold)}
            y2={yFor(globalThreshold)}
            stroke="#f43f5e"
            strokeWidth="1.7"
            strokeDasharray="6 4"
          />
        )}

        <path d={valuePath} fill="none" stroke="#38bdf8" strokeWidth="2" />

        {points.map((p, i) => {
          if (p.local_alarm) {
            return (
              <circle
                key={p.timestamp}
                cx={xFor(i)}
                cy={yFor(p.value)}
                r="4.5"
                fill="#f97316"
                stroke="#0f172a"
                strokeWidth="1.5"
              />
            );
          }
          if (p.global_alarm && !p.local_alarm) {
            return (
              <circle
                key={p.timestamp}
                cx={xFor(i)}
                cy={yFor(p.value)}
                r="4.5"
                fill="none"
                stroke="#f43f5e"
                strokeWidth="2"
              />
            );
          }
          return null;
        })}

        {hoverIdx !== null && hovered && (
          <line
            x1={xFor(hoverIdx)}
            x2={xFor(hoverIdx)}
            y1={pad.top}
            y2={height - pad.bottom}
            stroke="#64748b"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        )}

        {points.map((_, i) => (
          <rect
            key={i}
            x={xFor(i) - plotW / (points.length * 2)}
            y={pad.top}
            width={plotW / points.length}
            height={plotH}
            fill="transparent"
            onMouseEnter={() => setHoverIdx(i)}
          />
        ))}
      </svg>

      {hovered && (
        <div className="mt-2 rounded-lg border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs text-slate-300">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-sky-400">
              {new Date(hovered.timestamp).toUTCString().replace("GMT", "UTC")}
            </span>
            <span>Value: {hovered.value.toFixed(2)}</span>
            <span>Local Z-Score: {hovered.local_score.toFixed(2)}σ</span>
            <span
              className={
                hovered.local_alarm ? "font-semibold text-orange-400" : "text-emerald-400"
              }
            >
              Local: {hovered.local_alarm ? "ALARM" : "Normal"}
            </span>
            <span
              className={
                hovered.global_alarm ? "font-semibold text-rose-400" : "text-slate-400"
              }
            >
              Global: {hovered.global_alarm ? "ALARM" : "Normal"}
            </span>
          </div>
          <p className="mt-1 text-slate-400">{hovered.explanation}</p>
        </div>
      )}
    </div>
  );
}
