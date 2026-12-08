import { NextResponse } from "next/server";
import { getAlertBands, getGlobalParams, getStations } from "@/lib/data";

export async function GET() {
  try {
    const stations = getStations();
    const bands = getAlertBands();
    const globalParams = getGlobalParams();

    const parameters = Object.keys(globalParams).sort();
    const totalHourlyProfiles = bands.length;

    return NextResponse.json({
      project: "Site-Specific Baselines for Resilient Environmental Monitoring",
      problemStatement: "SIH26178",
      stationCount: stations.length,
      parameterCount: parameters.length,
      totalHourlyProfiles,
      parameters,
      globalParams,
      benchmark: {
        targetDetectionRate: 0.8,
        globalFalseAlarms: 130087,
        localFalseAlarms: 21399,
        falseAlarmReductionPct: 83.55,
      },
    });
  } catch (error) {
    console.error("Overview API error:", error);
    return NextResponse.json({ error: "Failed to load network overview" }, { status: 500 });
  }
}
