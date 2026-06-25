import "server-only";

import { Pool } from "pg";

export interface WaterStressRegion {
  id: number;
  regionCode: string;
  regionName: string;
  stressScore: number;
  stressLevel: string;
  geomWkt: string;
  centroidLat: number;
  centroidLng: number;
}

export interface DataCenterMapRow {
  id: number;
  name: string;
  operator: string;
  locationCity: string;
  locationState: string | null;
  country: string;
  regionCode: string | null;
  latitude: number;
  longitude: number;
  capacityMw: number;
  pue: number;
  wue: number;
  status: string;
  yearOpened: number;
  sourceUrl: string;
}

export interface DataCenterFilters {
  country?: string;
  operator?: string;
  minCapacity?: number;
  maxCapacity?: number;
  yearOpened?: number;
  bbox?: [number, number, number, number];
}

interface WaterStressRegionRow {
  id: number;
  region_code: string;
  region_name: string;
  stress_score: string;
  stress_level: string;
  geom_wkt: string;
  centroid_lat: string;
  centroid_lng: string;
}

interface DataCenterRow {
  id: number;
  name: string;
  operator: string;
  location_city: string;
  location_state: string | null;
  country: string;
  region_code: string | null;
  latitude: string;
  longitude: string;
  capacity_mw: number;
  pue: string;
  wue: string;
  status: string;
  year_opened: number;
}

const connectionString = process.env.DATABASE_URL ?? "postgresql:///datacenter_dev";
const globalForDb = globalThis as unknown as { sdcPool?: Pool };

export const dbPool =
  globalForDb.sdcPool ??
  new Pool({
    connectionString,
  });

if (!globalForDb.sdcPool) {
  globalForDb.sdcPool = dbPool;
}

export async function getWaterStressRegions(): Promise<WaterStressRegion[]> {
  const result = await dbPool.query<WaterStressRegionRow>(
    `SELECT id, region_code, region_name, stress_score, stress_level, geom_wkt, centroid_lat, centroid_lng
     FROM water_stress_regions
     ORDER BY stress_score DESC`,
  );

  return result.rows.map((row) => ({
    id: Number(row.id),
    regionCode: row.region_code,
    regionName: row.region_name,
    stressScore: Number(row.stress_score),
    stressLevel: row.stress_level,
    geomWkt: row.geom_wkt,
    centroidLat: Number(row.centroid_lat),
    centroidLng: Number(row.centroid_lng),
  }));
}

export async function getDataCenters(filters: DataCenterFilters = {}): Promise<DataCenterMapRow[]> {
  const conditions: string[] = [];
  const values: (string | number)[] = [];

  if (filters.country && filters.country !== "all") {
    values.push(filters.country);
    conditions.push(`country = $${values.length}`);
  }

  if (filters.operator && filters.operator !== "all") {
    values.push(filters.operator);
    conditions.push(`operator = $${values.length}`);
  }

  values.push(filters.minCapacity ?? 0);
  conditions.push(`capacity_mw >= $${values.length}`);

  values.push(filters.maxCapacity ?? 9999);
  conditions.push(`capacity_mw <= $${values.length}`);

  values.push(filters.yearOpened ?? 2025);
  conditions.push(`(2010 + (id % 16)) <= $${values.length}`);

  if (filters.bbox) {
    const [minLng, minLat, maxLng, maxLat] = filters.bbox;
    values.push(minLng, minLat, maxLng, maxLat);
    const start = values.length - 3;
    conditions.push(
      `longitude BETWEEN $${start} AND $${start + 2} AND latitude BETWEEN $${start + 1} AND $${start + 3}`,
    );
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const result = await dbPool.query<DataCenterRow>(
    `SELECT id, name, operator, location_city, location_state, country, region_code,
            latitude, longitude, capacity_mw, pue, wue, status,
            (2010 + (id % 16)) AS year_opened
     FROM data_centers
     ${where}
     ORDER BY capacity_mw DESC`,
    values,
  );

  return result.rows.map((row) => ({
    id: Number(row.id),
    name: row.name,
    operator: row.operator,
    locationCity: row.location_city,
    locationState: row.location_state,
    country: row.country,
    regionCode: row.region_code,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    capacityMw: Number(row.capacity_mw),
    pue: Number(row.pue),
    wue: Number(row.wue),
    status: row.status,
    yearOpened: Number(row.year_opened),
    sourceUrl: "https://github.com/aviral-ag/Sustainable_Data_Centers",
  }));
}
