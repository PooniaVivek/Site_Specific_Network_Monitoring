import { NextRequest, NextResponse } from "next/server";
import { getAlertBands, getGlobalParams, getStations } from "@/lib/data";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const locationId = Number(searchParams.get("location_id") || "17");
    const parameter = searchParams.get("parameter") || "pm25";
    const zThreshold = Number(searchParams.get("z") || "3.0");

    const stations = getStations();
    const station = stations.find((s) => s.location_id === locationId);
    if (!station) {
      return NextResponse.json({ error: "Station not found" }, { status: 404 });
    }

    const bands = getAlertBands()
      .filter((b) => b.location_id === locationId && b.parameter === parameter)
      .sort((a, b) => a.hour - b.hour)
      .map((b) => {
        const upper = b.baseline_center + zThreshold * b.baseline_scale;
        const lower = Math.max(0, b.baseline_center - zThreshold * b.baseline_scale);
        return {
          ...b,
          local_upper_band: Number(upper.toFixed(4)),
          local_lower_band: Number(lower.toFixed(4)),
        };
      });

    const globalParams = getGlobalParams();
    const globalParam = globalParams[parameter] ?? null;

    return NextResponse.json({
      station,
      parameter,
      zThreshold,
      globalParam,
      bands,
    });
  } catch (error) {
    console.error("Baselines API error:", error);
    return NextResponse.json({ error: "Failed to load diurnal baselines" }, { status: 500 });
  }
}
