import { getDataCenters, getWaterStressRegions } from "@/lib/water-stress-data";
import { WaterStressView } from "@/components/water-stress/water-stress-view";

export default async function WaterStressPage() {
  const [regions, dataCenters] = await Promise.all([getWaterStressRegions(), getDataCenters()]);

  const initialGeoJson: GeoJSON.FeatureCollection = {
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

  return <WaterStressView regions={regions} initialGeoJson={initialGeoJson} />;
}
