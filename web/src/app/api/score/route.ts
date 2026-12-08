import { NextRequest, NextResponse } from "next/server";
import { scoreReading } from "@/lib/data";

interface ScorePayload {
  location_id: number;
  parameter: string;
  hour: number;
  value: number;
  z_threshold?: number;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    if (Array.isArray(body)) {
      const results = body
        .map((item: ScorePayload) =>
          scoreReading(
            Number(item.location_id),
            String(item.parameter),
            Number(item.hour),
            Number(item.value),
            item.z_threshold !== undefined ? Number(item.z_threshold) : 3.0
          )
        )
        .filter(Boolean);

      return NextResponse.json({ count: results.length, results });
    }

    const payload = body as ScorePayload;
    if (
      payload.location_id === undefined ||
      !payload.parameter ||
      payload.hour === undefined ||
      payload.value === undefined ||
      Number.isNaN(Number(payload.value))
    ) {
      return NextResponse.json(
        { error: "Missing required fields: location_id, parameter, hour, value" },
        { status: 400 }
      );
    }

    const result = scoreReading(
      Number(payload.location_id),
      String(payload.parameter),
      Number(payload.hour),
      Number(payload.value),
      payload.z_threshold !== undefined ? Number(payload.z_threshold) : 3.0
    );

    if (!result) {
      return NextResponse.json(
        { error: "No baseline found for the specified station and parameter" },
        { status: 404 }
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("Score API error:", error);
    return NextResponse.json({ error: "Failed to score reading" }, { status: 500 });
  }
}
