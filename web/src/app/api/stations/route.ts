import { NextRequest, NextResponse } from "next/server";
import { getAlertBands, getGlobalParams, getStations } from "@/lib/data";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const parameter = searchParams.get("parameter") || "pm25";

    const stations = getStations();
    const bands = getAlertBands();
    const globalParams = getGlobalParams();
    const gParam = globalParams[parameter];

    const enriched = stations.map((station) => {
      const siteBands = bands
        .filter((b) => b.location_id === station.location_id && b.parameter === parameter)
        .sort((a, b) => a.hour - b.hour);

      const first = siteBands[0];
      const peakUpper = siteBands.reduce((m, b) => Math.max(m, b.local_upper_band), 0);
      const peakMedian = siteBands.reduce((m, b) => Math.max(m, b.baseline_center), 0);
      const hoursAboveGlobal = gParam
        ? siteBands.filter((b) => b.local_upper_band > gParam.global_threshold).length
        : 0;

      return {
        ...station,
        parameterStats: first
          ? {
              parameter,
              site_median: first.site_median,
              site_mad: first.site_mad,
              site_p95: first.site_p95,
              site_count: first.site_count,
              peak_median: peakMedian,
              peak_upper_band: peakUpper,
              hours_above_global_threshold: hoursAboveGlobal,
            }
          : null,
      };
    });

    return NextResponse.json({
      parameter,
      globalThreshold: gParam?.global_threshold ?? null,
      stations: enriched,
    });
  } catch (error) {
    console.error("Stations API error:", error);
    return NextResponse.json({ error: "Failed to load stations" }, { status: 500 });
  }
}
