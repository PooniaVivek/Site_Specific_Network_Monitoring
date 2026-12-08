import fs from "fs";
import path from "path";

export interface Station {
  location_id: number;
  location_name: string;
  city: string;
  country: string;
  country_code: string;
  latitude: number;
  longitude: number;
  timezone: string;
  owner: string;
  provider: string;
  is_monitor: boolean;
  is_mobile: boolean;
  parameters: string[];
  score: number;
}

export interface SiteAlertBand {
  location_id: number;
  parameter: string;
  hour: number;
  hourly_median: number;
  hourly_mad: number;
  hourly_p95: number;
  hourly_count: number;
  location_name: string;
  site_median: number;
  site_mad: number;
  site_p95: number;
  site_count: number;
  baseline_center: number;
  baseline_scale: number;
  local_upper_band: number;
  local_lower_band: number;
}

export interface GlobalBaselineParam {
  global_mean: number;
  global_std: number;
  global_threshold: number;
  quantile: number;
}

export type GlobalParamsMap = Record<string, GlobalBaselineParam>;

export interface ScoreResult {
  location_id: number;
  location_name: string;
  parameter: string;
  hour: number;
  value: number;
  baseline_center: number;
  baseline_scale: number;
  local_upper_band: number;
  local_lower_band: number;
  local_score: number;
  local_alarm: boolean;
  global_mean: number;
  global_std: number;
  global_threshold: number;
  global_score: number;
  global_alarm: boolean;
  verdict: "true_anomaly_agreement" | "global_false_alarm_prevented" | "localized_anomaly_caught" | "normal";
  explanation: string;
}

/**
 * Minimal RFC-4180 CSV parser supporting quoted fields and commas inside quotes.
 */
function parseCsv(content: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const next = content[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field);
        field = "";
      } else if (ch === "\r" && next === "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
        i++;
      } else if (ch === "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const records: Record<string, string>[] = [];

  for (let r = 1; r < rows.length; r++) {
    const values = rows[r];
    if (values.length === 1 && values[0].trim() === "") continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = values[c] ?? "";
    }
    records.push(obj);
  }

  return records;
}

let cachedStations: Station[] | null = null;
let cachedBands: SiteAlertBand[] | null = null;
let cachedGlobalParams: GlobalParamsMap | null = null;

function resolveRepoPath(...parts: string[]): string {
  return path.join(process.cwd(), ...parts);
}

export function getStations(): Station[] {
  if (cachedStations) return cachedStations;
  const csv = fs.readFileSync(resolveRepoPath("data", "selected_stations.csv"), "utf-8");
  const rows = parseCsv(csv);
  cachedStations = rows.map((r) => ({
    location_id: Number(r.location_id),
    location_name: r.location_name,
    city: r.city || r.location_name.split(",")[1]?.split("-")[0]?.trim() || "India",
    country: r.country,
    country_code: r.country_code,
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    timezone: r.timezone,
    owner: r.owner,
    provider: r.provider,
    is_monitor: r.is_monitor === "True",
    is_mobile: r.is_mobile === "True",
    parameters: (r.parameters || "")
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean),
    score: Number(r.score || 0),
  }));
  return cachedStations;
}

export function getAlertBands(): SiteAlertBand[] {
  if (cachedBands) return cachedBands;
  const csv = fs.readFileSync(resolveRepoPath("data", "site_alert_bands.csv"), "utf-8");
  const rows = parseCsv(csv);
  cachedBands = rows.map((r) => ({
    location_id: Number(r.location_id),
    parameter: r.parameter,
    hour: Number(r.hour),
    hourly_median: Number(r.hourly_median),
    hourly_mad: Number(r.hourly_mad),
    hourly_p95: Number(r.hourly_p95),
    hourly_count: Number(r.hourly_count),
    location_name: r.location_name,
    site_median: Number(r.site_median),
    site_mad: Number(r.site_mad),
    site_p95: Number(r.site_p95),
    site_count: Number(r.site_count),
    baseline_center: Number(r.baseline_center),
    baseline_scale: Number(r.baseline_scale),
    local_upper_band: Number(r.local_upper_band),
    local_lower_band: Number(r.local_lower_band),
  }));
  return cachedBands;
}

export function getGlobalParams(): GlobalParamsMap {
  if (cachedGlobalParams) return cachedGlobalParams;
  const raw = fs.readFileSync(resolveRepoPath("data", "global_baseline_params.json"), "utf-8");
  cachedGlobalParams = JSON.parse(raw) as GlobalParamsMap;
  return cachedGlobalParams;
}

export function scoreReading(
  locationId: number,
  parameter: string,
  hour: number,
  value: number,
  zThreshold = 3.0
): ScoreResult | null {
  const bands = getAlertBands();
  const globalParams = getGlobalParams();
  const normalizedHour = ((Math.floor(hour) % 24) + 24) % 24;

  const siteBands = bands.filter(
    (b) => b.location_id === locationId && b.parameter === parameter
  );
  if (siteBands.length === 0) return null;

  const hourBand = siteBands.find((b) => b.hour === normalizedHour) ?? siteBands[0];
  const gParam = globalParams[parameter];
  if (!gParam) return null;

  const baselineCenter = hourBand.baseline_center;
  const baselineScale = hourBand.baseline_scale > 0 ? hourBand.baseline_scale : 1e-8;
  const localUpperBand = baselineCenter + zThreshold * baselineScale;
  const localLowerBand = Math.max(0, baselineCenter - zThreshold * baselineScale);

  const localScore = (value - baselineCenter) / baselineScale;
  const localAlarm = value > localUpperBand;
  const globalScore = (value - gParam.global_mean) / (gParam.global_std || 1e-8);
  const globalAlarm = value > gParam.global_threshold;

  let verdict: ScoreResult["verdict"] = "normal";
  let explanation = "";

  if (localAlarm && globalAlarm) {
    verdict = "true_anomaly_agreement";
    explanation = `Reading ${value.toFixed(2)} exceeds both the site-specific ${normalizedHour}:00 UTC upper band (${localUpperBand.toFixed(2)}) and global threshold (${gParam.global_threshold.toFixed(2)}). Robust z-score: ${localScore.toFixed(2)}σ.`;
  } else if (!localAlarm && globalAlarm) {
    verdict = "global_false_alarm_prevented";
    explanation = `Global threshold (${gParam.global_threshold.toFixed(2)}) would fire a false alarm, but ${value.toFixed(2)} is within ${hourBand.location_name}'s normal ${normalizedHour}:00 UTC band (median ${baselineCenter.toFixed(2)}, upper ${localUpperBand.toFixed(2)}, z=${localScore.toFixed(2)}σ).`;
  } else if (localAlarm && !globalAlarm) {
    verdict = "localized_anomaly_caught";
    explanation = `Localized anomaly caught! ${value.toFixed(2)} is ${localScore.toFixed(2)}σ above ${hourBand.location_name}'s typical ${normalizedHour}:00 UTC value (${baselineCenter.toFixed(2)}), even though it remains below the global threshold (${gParam.global_threshold.toFixed(2)}).`;
  } else {
    verdict = "normal";
    explanation = `Normal reading for ${hourBand.location_name} at ${normalizedHour}:00 UTC (median ${baselineCenter.toFixed(2)}, z=${localScore.toFixed(2)}σ). Both detectors agree: no alarm.`;
  }

  return {
    location_id: locationId,
    location_name: hourBand.location_name,
    parameter,
    hour: normalizedHour,
    value,
    baseline_center: baselineCenter,
    baseline_scale: baselineScale,
    local_upper_band: localUpperBand,
    local_lower_band: localLowerBand,
    local_score: Number(localScore.toFixed(3)),
    local_alarm: localAlarm,
    global_mean: gParam.global_mean,
    global_std: gParam.global_std,
    global_threshold: gParam.global_threshold,
    global_score: Number(globalScore.toFixed(3)),
    global_alarm: globalAlarm,
    verdict,
    explanation,
  };
}
