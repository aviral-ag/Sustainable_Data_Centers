import { NextRequest, NextResponse } from "next/server";

import { getDataCenters } from "@/lib/water-stress-data";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const bbox = params.get("bbox")?.split(",").map(Number);

  const dataCenters = await getDataCenters({
    country: params.get("country") ?? undefined,
    operator: params.get("operator") ?? undefined,
    minCapacity: params.get("minCapacity") ? Number(params.get("minCapacity")) : undefined,
    maxCapacity: params.get("maxCapacity") ? Number(params.get("maxCapacity")) : undefined,
    yearOpened: params.get("yearOpened") ? Number(params.get("yearOpened")) : undefined,
    bbox: bbox && bbox.length === 4 ? ([bbox[0], bbox[1], bbox[2], bbox[3]] as [number, number, number, number]) : undefined,
  });

  const geoJson = {
    type: "FeatureCollection",
    features: dataCenters.map((dc) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [dc.longitude, dc.latitude],
      },
      properties: dc,
    })),
  };

  return NextResponse.json(geoJson);
}
