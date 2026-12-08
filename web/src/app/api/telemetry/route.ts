import { NextRequest, NextResponse } from "next/server";
import { getAlertBands, getGlobalParams, scoreReading } from "@/lib/data";

/**
 * Deterministic pseudo-random generator seeded by station/parameter/hour index
 * so telemetry profiles remain consistent across refreshes.
 */
function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const locationId = Number(searchParams.get("location_id") || "17");
    const parameter = searchParams.get("parameter") || "pm25";
    const zThreshold = Number(searchParams.get("z") || "3.0");
    const hours = Math.min(72, Math.max(12, Number(searchParams.get("hours") || "48")));

    const bands = getAlertBands()
      .filter((b) => b.location_id === locationId && b.parameter === parameter)
      .sort((a, b) => a.hour - b.hour);

    const globalParam = getGlobalParams()[parameter];
    if (bands.length === 0 || !globalParam) {
      return NextResponse.json(
        { error: "No baseline data available for this station and parameter" },
        { status: 404 }
      );
    }

    const now = new Date();
    now.setMinutes(0, 0, 0);

    const points = [];
    for (let i = hours - 1; i >= 0; i--) {
      const ts = new Date(now.getTime() - i * 3600 * 1000);
      const hour = ts.getUTCHours();
      const band = bands.find((b) => b.hour === hour) ?? bands[0];

      const u1 = seededNoise(locationId * 1000 + i * 7 + parameter.charCodeAt(0));
      const u2 = seededNoise(locationId * 2000 + i * 13 + parameter.charCodeAt(0));
      const zNoise = (u1 + u2 - 1.0) * 1.35;

      // Inject 1 realistic localized spike and 1 rush-hour elevated reading in 48h
      let spikeOffset = 0;
      if (i === 9) {
        spikeOffset = (zThreshold + 1.1) * band.baseline_scale;
      } else if (i === 27) {
        spikeOffset = 1.65 * band.baseline_scale;
      }

      const rawValue = Math.max(0, band.baseline_center + zNoise * band.baseline_scale * 0.55 + spikeOffset);
      const value = Number(rawValue.toFixed(2));
      const scored = scoreReading(locationId, parameter, hour, value, zThreshold);

      if (scored) {
        points.push({
          timestamp: ts.toISOString(),
          hourLabel: `${String(hour).padStart(2, "0")}:00`,
          ...scored,
        });
      }
    }

    const localAlarmCount = points.filter((p) => p.local_alarm).length;
    const globalAlarmCount = points.filter((p) => p.global_alarm).length;

    return NextResponse.json({
      source: "diurnal_model_simulation",
      location_id: locationId,
      parameter,
      hours,
      globalThreshold: globalParam.global_threshold,
      summary: {
        localAlarms: localAlarmCount,
        globalAlarms: globalAlarmCount,
        falseAlarmsPrevented: Math.max(0, globalAlarmCount - localAlarmCount),
      },
      points,
    });
  } catch (error) {
    console.error("Telemetry API error:", error);
    return NextResponse.json({ error: "Failed to generate telemetry" }, { status: 500 });
  }
}
