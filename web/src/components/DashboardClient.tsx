"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Radio,
  ShieldCheck,
  Sliders,
} from "lucide-react";
import DiurnalBandChart, { type BandPoint } from "./DiurnalBandChart";
import TelemetryChart, { type TelemetryPoint } from "./TelemetryChart";
import type { ScoreResult } from "@/lib/data";

interface OverviewData {
  project: string;
  problemStatement: string;
  stationCount: number;
  parameterCount: number;
  totalHourlyProfiles: number;
  parameters: string[];
  benchmark: {
    targetDetectionRate: number;
    globalFalseAlarms: number;
    localFalseAlarms: number;
    falseAlarmReductionPct: number;
  };
}

interface EnrichedStation {
  location_id: number;
  location_name: string;
  city: string;
  latitude: number;
  longitude: number;
  owner: string;
  timezone: string;
  parameters: string[];
  parameterStats: {
    parameter: string;
    site_median: number;
    site_mad: number;
    site_p95: number;
    site_count: number;
    peak_median: number;
    peak_upper_band: number;
    hours_above_global_threshold: number;
  } | null;
}

export default function DashboardClient() {
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [stations, setStations] = useState<EnrichedStation[]>([]);
  const [selectedStationId, setSelectedStationId] = useState<number>(17);
  const [selectedParameter, setSelectedParameter] = useState<string>("pm25");
  const [zThreshold, setZThreshold] = useState<number>(3.0);

  const [bands, setBands] = useState<BandPoint[]>([]);
  const [globalThreshold, setGlobalThreshold] = useState<number | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetryPoint[]>([]);
  const [telemetrySummary, setTelemetrySummary] = useState({
    localAlarms: 0,
    globalAlarms: 0,
    falseAlarmsPrevented: 0,
  });

  // Live scorer state
  const [testHour, setTestHour] = useState<number>(14);
  const [testValue, setTestValue] = useState<string>("180");
  const [scoreResult, setScoreResult] = useState<ScoreResult | null>(null);
  const [scoring, setScoring] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    fetch("/api/overview")
      .then((r) => r.json())
      .then((data: OverviewData) => setOverview(data))
      .catch(console.error);
  }, []);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      fetch(`/api/stations?parameter=${encodeURIComponent(selectedParameter)}`).then((r) =>
        r.json()
      ),
      fetch(
        `/api/baselines?location_id=${selectedStationId}&parameter=${encodeURIComponent(
          selectedParameter
        )}&z=${zThreshold}`
      ).then((r) => r.json()),
      fetch(
        `/api/telemetry?location_id=${selectedStationId}&parameter=${encodeURIComponent(
          selectedParameter
        )}&z=${zThreshold}&hours=48`
      ).then((r) => r.json()),
    ])
      .then(([stationsRes, baselinesRes, telemetryRes]) => {
        if (stationsRes.stations) setStations(stationsRes.stations);
        if (baselinesRes.bands) {
          setBands(baselinesRes.bands);
          setGlobalThreshold(baselinesRes.globalParam?.global_threshold ?? null);
        }
        if (telemetryRes.points) {
          setTelemetry(telemetryRes.points);
          setTelemetrySummary(
            telemetryRes.summary || {
              localAlarms: 0,
              globalAlarms: 0,
              falseAlarmsPrevented: 0,
            }
          );
        }
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [selectedStationId, selectedParameter, zThreshold]);

  const handleScore = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const numericVal = Number(testValue);
      if (Number.isNaN(numericVal)) return;
      setScoring(true);
      try {
        const res = await fetch("/api/score", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            location_id: selectedStationId,
            parameter: selectedParameter,
            hour: testHour,
            value: numericVal,
            z_threshold: zThreshold,
          }),
        });
        if (res.ok) {
          const data: ScoreResult = await res.json();
          setScoreResult(data);
        }
      } finally {
        setScoring(false);
      }
    },
    [selectedStationId, selectedParameter, testHour, testValue, zThreshold]
  );

  useEffect(() => {
    handleScore();
  }, [handleScore]);

  const currentStation =
    stations.find((s) => s.location_id === selectedStationId) ?? stations[0];

  const verdictBadge = (verdict: ScoreResult["verdict"]) => {
    switch (verdict) {
      case "true_anomaly_agreement":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 px-3 py-1 text-xs font-semibold text-rose-300 border border-rose-500/40">
            <AlertTriangle className="h-3.5 w-3.5" /> True Anomaly (Both Agree)
          </span>
        );
      case "global_false_alarm_prevented":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300 border border-emerald-500/40">
            <ShieldCheck className="h-3.5 w-3.5" /> Global False Alarm Prevented
          </span>
        );
      case "localized_anomaly_caught":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/20 px-3 py-1 text-xs font-semibold text-orange-300 border border-orange-500/40">
            <Activity className="h-3.5 w-3.5" /> Localized Anomaly Caught
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold text-slate-300 border border-slate-700">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Normal Operating Range
          </span>
        );
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="mb-6 flex flex-col gap-4 border-b border-slate-800 pb-6 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="mb-1.5 flex items-center gap-2">
            <span className="rounded-md bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-400 border border-emerald-500/30">
              SIH 2026 · SIH26178
            </span>
            <span className="rounded-md bg-sky-500/15 px-2.5 py-0.5 text-xs font-semibold text-sky-400 border border-sky-500/30">
              OpenAQ v3 Telemetry
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Site-Specific Environmental Monitoring
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Diurnal Median/MAD baseline anomaly detection across Indian CPCB/SPCB stations.
          </p>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
          <div>
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Monitoring Site
            </label>
            <select
              value={selectedStationId}
              onChange={(e) => setSelectedStationId(Number(e.target.value))}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              {stations.map((s) => (
                <option key={s.location_id} value={s.location_id}>
                  {s.location_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Parameter
            </label>
            <select
              value={selectedParameter}
              onChange={(e) => setSelectedParameter(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              {(overview?.parameters || ["pm25", "pm10", "no2", "co", "so2", "o3"]).map(
                (p) => (
                  <option key={p} value={p}>
                    {p.toUpperCase()}
                  </option>
                )
              )}
            </select>
          </div>

          <div className="min-w-[140px]">
            <label className="mb-1 flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-slate-400">
              <span className="flex items-center gap-1">
                <Sliders className="h-3 w-3" /> Z-Band
              </span>
              <span className="font-mono text-emerald-400">{zThreshold.toFixed(1)}σ</span>
            </label>
            <input
              type="range"
              min="2.0"
              max="4.5"
              step="0.5"
              value={zThreshold}
              onChange={(e) => setZThreshold(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </div>
        </div>
      </header>

      {/* KPI Cards */}
      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>False Alarm Reduction</span>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-400">
            -{overview?.benchmark.falseAlarmReductionPct ?? 83.55}%
          </div>
          <p className="mt-1 text-xs text-slate-400">
            At 80% matched true-event detection
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Test-Split False Alarms</span>
            <AlertTriangle className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white">
              {(overview?.benchmark.localFalseAlarms ?? 21399).toLocaleString()}
            </span>
            <span className="text-xs text-rose-400 line-through">
              {(overview?.benchmark.globalFalseAlarms ?? 130087).toLocaleString()} global
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            108,688 false alarms eliminated
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Network Coverage</span>
            <Radio className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-white">
            {overview?.stationCount ?? 15} Stations
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {overview?.parameterCount ?? 12} parameters ·{" "}
            {(overview?.totalHourlyProfiles ?? 4002).toLocaleString()} hourly profiles
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>48h Stream Summary</span>
            <Activity className="h-4 w-4 text-orange-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-orange-400">
              {telemetrySummary.localAlarms} Local
            </span>
            <span className="text-xs text-slate-400">
              vs. {telemetrySummary.globalAlarms} Global
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {telemetrySummary.falseAlarmsPrevented} global false alarms avoided
          </p>
        </div>
      </section>

      {/* Main Charts */}
      <section className="mb-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className={loading ? "opacity-60 transition-opacity" : ""}>
          <DiurnalBandChart
            bands={bands}
            globalThreshold={globalThreshold}
            parameter={selectedParameter}
            stationName={currentStation?.location_name || `Station ${selectedStationId}`}
          />
        </div>

        <div className={loading ? "opacity-60 transition-opacity" : ""}>
          <TelemetryChart
            points={telemetry}
            globalThreshold={globalThreshold}
            parameter={selectedParameter}
          />
        </div>
      </section>

      {/* Real-Time Anomaly Scorer */}
      <section className="mb-6 rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">
              Real-Time Anomaly Scorer (<code className="text-emerald-400">POST /api/score</code>)
            </h2>
            <p className="text-xs text-slate-400">
              Test any sensor reading at a specific hour against the site&apos;s diurnal baseline vs. global threshold.
            </p>
          </div>
          {scoreResult && verdictBadge(scoreResult.verdict)}
        </div>

        <form
          onSubmit={handleScore}
          className="grid grid-cols-1 gap-4 sm:grid-cols-4 items-end"
        >
          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Hour of Day (UTC 0–23)
            </label>
            <input
              type="number"
              min={0}
              max={23}
              value={testHour}
              onChange={(e) => setTestHour(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">
              Observed {selectedParameter.toUpperCase()} Value
            </label>
            <input
              type="number"
              step="any"
              value={testValue}
              onChange={(e) => setTestValue(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <button
              type="submit"
              disabled={scoring}
              className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              {scoring ? "Scoring..." : "Evaluate Reading"}
            </button>
          </div>

          {scoreResult && (
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs">
              <div className="flex justify-between text-slate-400">
                <span>Local Z-Score:</span>
                <span className="font-mono font-semibold text-emerald-400">
                  {scoreResult.local_score.toFixed(2)}σ
                </span>
              </div>
              <div className="flex justify-between text-slate-400 mt-0.5">
                <span>Site Upper Band:</span>
                <span className="font-mono text-slate-200">
                  {scoreResult.local_upper_band.toFixed(2)}
                </span>
              </div>
            </div>
          )}
        </form>

        {scoreResult && (
          <p className="mt-4 rounded-lg border border-slate-800 bg-slate-950/60 px-4 py-3 text-sm text-slate-300">
            {scoreResult.explanation}
          </p>
        )}
      </section>

      {/* Cross-Site Comparison Table */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">
              Cross-Site Baseline Comparison ({selectedParameter.toUpperCase()})
            </h2>
            <p className="text-xs text-slate-400">
              Click any station row to inspect its diurnal profile. Global threshold:{" "}
              <span className="font-mono text-rose-400">
                {globalThreshold !== null ? globalThreshold.toFixed(2) : "—"}
              </span>
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-4">Monitoring Station</th>
                <th className="py-2.5 px-3">Owner</th>
                <th className="py-2.5 px-3 text-right">Site Median</th>
                <th className="py-2.5 px-3 text-right">Site MAD</th>
                <th className="py-2.5 px-3 text-right">Peak Upper Band</th>
                <th className="py-2.5 px-3 text-right">Hours &gt; Global</th>
                <th className="py-2.5 pl-3 text-right">Samples</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {stations.map((s) => {
                const active = s.location_id === selectedStationId;
                const st = s.parameterStats;
                return (
                  <tr
                    key={s.location_id}
                    onClick={() => setSelectedStationId(s.location_id)}
                    className={`cursor-pointer transition hover:bg-slate-800/50 ${
                      active ? "bg-emerald-950/30" : ""
                    }`}
                  >
                    <td className="py-2.5 pr-4 font-medium text-slate-100">
                      <div className="flex items-center gap-2">
                        <MapPin
                          className={`h-3.5 w-3.5 shrink-0 ${
                            active ? "text-emerald-400" : "text-slate-500"
                          }`}
                        />
                        <span>{s.location_name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-400">{s.owner}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-200">
                      {st ? st.site_median.toFixed(2) : "—"}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-300">
                      {st ? st.site_mad.toFixed(2) : "—"}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-400">
                      {st ? st.peak_upper_band.toFixed(2) : "—"}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      {st ? (
                        <span
                          className={
                            st.hours_above_global_threshold > 0
                              ? "text-rose-400"
                              : "text-slate-400"
                          }
                        >
                          {st.hours_above_global_threshold} / 24h
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono text-slate-400">
                      {st ? st.site_count.toLocaleString() : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
