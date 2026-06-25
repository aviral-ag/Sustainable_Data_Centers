"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import { useMemo, useState } from "react";
import { useTheme } from "next-themes";
import { motion } from "framer-motion";
import maplibregl, { MapLayerMouseEvent } from "maplibre-gl";
import MapView, { Layer, NavigationControl, Source } from "react-map-gl/maplibre";
import { Layers, Loader2, PanelRightClose, PanelRightOpen } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";

interface Region {
  id: number;
  regionCode: string;
  regionName: string;
  stressScore: number;
  stressLevel: string;
  geomWkt: string;
  centroidLat: number;
  centroidLng: number;
}

interface FeatureProps {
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

interface Props {
  regions: Region[];
  initialGeoJson: GeoJSON.FeatureCollection;
}

const lightStyle = "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json";
const darkStyle = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

function parseWktPolygon(wkt: string): number[][][] {
  const match = wkt.match(/POLYGON\s*\(\((.*)\)\)/i);
  if (!match) return [];
  const points = match[1].split(",").map((pair) => {
    const [lng, lat] = pair.trim().split(/\s+/).map(Number);
    return [lng, lat] as [number, number];
  });
  return [points];
}

function LayerToggleRow({
  label,
  checked,
  onCheckedChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => !disabled && onCheckedChange(!checked)}
      className="flex w-full items-center justify-between rounded-lg border border-border/50 bg-background/50 px-3 py-2 text-left text-xs font-medium transition hover:bg-accent/60 disabled:pointer-events-none disabled:opacity-50"
    >
      <span>{label}</span>
      <span
        className={
          checked
            ? "rounded-full bg-primary px-2 py-0.5 text-[10px] text-primary-foreground"
            : "rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground"
        }
      >
        {checked ? "On" : "Off"}
      </span>
    </button>
  );
}

export function WaterStressView({ regions, initialGeoJson }: Props) {
  const { resolvedTheme } = useTheme();
  const [isLayersPanelCollapsed, setIsLayersPanelCollapsed] = useState(false);
  const [isMapLoaded, setIsMapLoaded] = useState(false);
  const [mobileLayersOpen, setMobileLayersOpen] = useState(false);

  /* GIS layers */
  const [showRegions, setShowRegions] = useState(true);
  const [showDataCenters, setShowDataCenters] = useState(true);
  const [clusterEnabled, setClusterEnabled] = useState(true);
  const [heatmapEnabled, setHeatmapEnabled] = useState(false);
  const [opacity, setOpacity] = useState([70]);

  const [selectedDc, setSelectedDc] = useState<FeatureProps | null>(null);
  const [selectedRegion, setSelectedRegion] = useState<Region | null>(null);

  const regionLookup = useMemo(() => Object.fromEntries(regions.map((region) => [region.regionCode, region])), [regions]);

  const regionsGeoJson = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: "FeatureCollection",
      features: regions.map((region) => ({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: parseWktPolygon(region.geomWkt) },
        properties: {
          id: region.id,
          regionCode: region.regionCode,
          regionName: region.regionName,
          baseline_stress_score: region.stressScore,
          stressLevel: region.stressLevel,
        },
      })),
    }),
    [regions],
  );

  const featureCollection = initialGeoJson;
  const features = featureCollection.features as GeoJSON.Feature<GeoJSON.Point, FeatureProps>[];

  const interactiveLayerIds = useMemo(() => {
    const ids: string[] = [];
    if (showRegions) ids.push("regions-fill");
    if (showDataCenters) ids.push("dc-unclustered");
    return ids;
  }, [showRegions, showDataCenters]);

  const layersPanel = (
    <div className="flex h-full flex-col bg-background/60 backdrop-blur-md">
      <div className="px-4 py-3">
        <p className="text-sm font-semibold">GIS layers</p>
        <p className="text-xs text-muted-foreground">Toggle what&apos;s drawn on the map</p>
      </div>
      <Separator />
      <div className="space-y-2 px-3 py-4">
        <LayerToggleRow label="Water stress regions" checked={showRegions} onCheckedChange={setShowRegions} />
        <LayerToggleRow label="Data centers" checked={showDataCenters} onCheckedChange={setShowDataCenters} />
        <LayerToggleRow
          label="Cluster markers (low zoom)"
          checked={clusterEnabled}
          onCheckedChange={setClusterEnabled}
          disabled={!showDataCenters}
        />
        <LayerToggleRow
          label="Capacity heatmap"
          checked={heatmapEnabled}
          onCheckedChange={setHeatmapEnabled}
          disabled={!showDataCenters}
        />
        <div className="pt-2">
          <div className="mb-2 flex justify-between text-xs text-muted-foreground">
            <span>Region fill opacity</span>
            <span>{opacity[0]}%</span>
          </div>
          <Slider
            value={opacity}
            min={10}
            max={100}
            step={5}
            disabled={!showRegions}
            onValueChange={(value) => setOpacity(Array.isArray(value) ? [...value] : [value])}
          />
        </div>
      </div>
    </div>
  );

  return (
    <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }} className="-m-4 h-[calc(100vh-7rem)] md:-m-6 md:h-[calc(100vh-8rem)]">
      <div className="relative flex h-full w-full overflow-hidden bg-background">
        {/* Legend — top left */}
        <div className="pointer-events-none absolute left-4 top-4 z-30 md:left-4">
          <div className="pointer-events-auto rounded-xl border border-border/50 bg-background/60 p-3 shadow-lg backdrop-blur-md">
            <p className="mb-2 text-xs font-semibold">Water stress scale</p>
            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-2">
                <span className="h-2 w-6 rounded bg-emerald-500" />
                Low
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-6 rounded bg-lime-400" />
                Moderate
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-6 rounded bg-amber-400" />
                High
              </div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-6 rounded bg-red-500" />
                Extreme
              </div>
            </div>
            <Separator className="my-3" />
            <p className="text-[10px] text-muted-foreground">Markers colored by WUE (lighter = more efficient).</p>
          </div>
        </div>

        {/* Title bar — centered */}
        <div className="pointer-events-none absolute left-4 right-4 top-4 z-20 flex justify-center pt-28 md:left-72 md:right-72 md:pt-4">
          <Card className="pointer-events-auto w-full max-w-md border-border/50 bg-background/70 shadow-lg backdrop-blur-md">
            <CardHeader className="py-3">
              <CardTitle className="text-lg">Water Stress & Data Centers</CardTitle>
              <CardDescription className="text-xs">Explore GIS layers on the map</CardDescription>
            </CardHeader>
          </Card>
        </div>

        {/* GIS layer toggles — top right desktop (same glass style as legend) */}
        <div className="absolute right-4 top-4 z-30 hidden w-64 md:block">
          <motion.div initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.2 }} className="h-full">
            {isLayersPanelCollapsed ? (
              <div className="rounded-xl border border-border/50 bg-background/60 p-2 shadow-lg backdrop-blur-md">
                <Button variant="outline" size="sm" className="w-full gap-2" onClick={() => setIsLayersPanelCollapsed(false)}>
                  <PanelRightOpen className="h-4 w-4" />
                  Layers
                </Button>
              </div>
            ) : (
              <div className="relative overflow-hidden rounded-xl border border-border/50 shadow-lg backdrop-blur-md">
                <Button variant="outline" size="icon" className="absolute right-2 top-2 z-10 h-8 w-8" onClick={() => setIsLayersPanelCollapsed(true)}>
                  <PanelRightClose className="h-4 w-4" />
                </Button>
                <div className="pr-10">{layersPanel}</div>
              </div>
            )}
          </motion.div>
        </div>

        <MapView
          mapLib={maplibregl}
          initialViewState={{ longitude: -25, latitude: 30, zoom: 1.6 }}
          mapStyle={resolvedTheme === "dark" ? darkStyle : lightStyle}
          style={{ width: "100%", height: "100%" }}
          onLoad={() => setIsMapLoaded(true)}
          interactiveLayerIds={interactiveLayerIds}
          onClick={(event: MapLayerMouseEvent) => {
            const feature = event.features?.[0];
            if (!feature) return;

            if (feature.layer.id === "dc-unclustered" && showDataCenters) {
              setSelectedDc(feature.properties as FeatureProps);
            }

            if (feature.layer.id === "regions-fill" && showRegions) {
              const code = feature.properties?.regionCode as string | undefined;
              if (code && regionLookup[code]) setSelectedRegion(regionLookup[code]);
            }
          }}
        >
          <NavigationControl position="bottom-right" />
          <Source id="regions" type="geojson" data={regionsGeoJson}>
            <Layer
              id="regions-fill"
              type="fill"
              layout={{ visibility: showRegions ? "visible" : "none" }}
              paint={{
                "fill-opacity": opacity[0] / 100,
                "fill-color": [
                  "interpolate",
                  ["linear"],
                  ["get", "baseline_stress_score"],
                  1,
                  "#22c55e",
                  2,
                  "#84cc16",
                  3,
                  "#f59e0b",
                  4,
                  "#ef4444",
                  5,
                  "#991b1b",
                ],
              }}
            />
            <Layer
              id="regions-outline"
              type="line"
              layout={{ visibility: showRegions ? "visible" : "none" }}
              paint={{ "line-color": "#334155", "line-width": 1 }}
            />
          </Source>

          <Source id="datacenters" type="geojson" data={featureCollection} cluster={clusterEnabled && showDataCenters} clusterMaxZoom={4} clusterRadius={55}>
            {showDataCenters && heatmapEnabled ? (
              <Layer
                id="dc-heatmap"
                type="heatmap"
                paint={{
                  "heatmap-weight": ["interpolate", ["linear"], ["get", "capacityMw"], 10, 0.1, 300, 1],
                  "heatmap-intensity": 0.9,
                  "heatmap-opacity": 0.6,
                }}
              />
            ) : null}
            {showDataCenters && clusterEnabled ? (
              <>
                <Layer id="dc-clusters" type="circle" filter={["has", "point_count"]} paint={{ "circle-color": "#1d4ed8", "circle-radius": ["step", ["get", "point_count"], 16, 30, 22, 100, 28], "circle-opacity": 0.85 }} />
                <Layer id="dc-cluster-count" type="symbol" filter={["has", "point_count"]} layout={{ "text-field": ["get", "point_count_abbreviated"], "text-size": 12 }} paint={{ "text-color": "#ffffff" }} />
              </>
            ) : null}
            {showDataCenters && clusterEnabled ? (
              <Layer
                id="dc-unclustered"
                type="circle"
                filter={["!", ["has", "point_count"]]}
                paint={{
                  "circle-color": [
                    "interpolate",
                    ["linear"],
                    ["get", "wue"],
                    0.1,
                    "#d1fae5",
                    1,
                    "#86efac",
                    1.5,
                    "#facc15",
                    2,
                    "#f87171",
                  ],
                  "circle-radius": ["interpolate", ["linear"], ["get", "capacityMw"], 10, 4, 300, 16],
                  "circle-stroke-width": 1,
                  "circle-stroke-color": "#0f172a",
                }}
              />
            ) : showDataCenters ? (
              <Layer
                id="dc-unclustered"
                type="circle"
                paint={{
                  "circle-color": [
                    "interpolate",
                    ["linear"],
                    ["get", "wue"],
                    0.1,
                    "#d1fae5",
                    1,
                    "#86efac",
                    1.5,
                    "#facc15",
                    2,
                    "#f87171",
                  ],
                  "circle-radius": ["interpolate", ["linear"], ["get", "capacityMw"], 10, 4, 300, 16],
                  "circle-stroke-width": 1,
                  "circle-stroke-color": "#0f172a",
                }}
              />
            ) : null}
          </Source>
        </MapView>

        {!isMapLoaded ? (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-background/30 backdrop-blur-[1px]">
            <Skeleton className="h-full w-full rounded-none opacity-40" />
            <div className="absolute rounded-xl border border-border/50 bg-background/60 px-4 py-2 shadow-lg backdrop-blur-md">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          </div>
        ) : null}

        {/* Mobile layers sheet */}
        <div className="absolute bottom-4 right-4 z-40 md:hidden">
          <Sheet open={mobileLayersOpen} onOpenChange={setMobileLayersOpen}>
            <SheetTrigger render={<Button className="gap-2 rounded-full shadow-lg" />}>
              <Layers className="h-4 w-4" />
              Layers
            </SheetTrigger>
            <SheetContent side="right" className="w-[280px] p-0">
              {layersPanel}
            </SheetContent>
          </Sheet>
        </div>
      </div>

      <Drawer open={Boolean(selectedDc)} onOpenChange={(open) => (!open ? setSelectedDc(null) : null)}>
        <DrawerContent>
          {selectedDc ? (
            <motion.div initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.2 }}>
              <DrawerHeader>
                <DrawerTitle>{selectedDc.name}</DrawerTitle>
                <DrawerDescription>
                  {selectedDc.locationCity}, {selectedDc.locationState ?? selectedDc.country}
                </DrawerDescription>
              </DrawerHeader>
              <div className="space-y-2 px-4 pb-6 text-sm">
                <p>Operator: {selectedDc.operator}</p>
                <p>Capacity: {selectedDc.capacityMw} MW</p>
                <p>PUE: {selectedDc.pue}</p>
                <p>WUE: {selectedDc.wue}</p>
                <a className="text-primary underline" href={selectedDc.sourceUrl} target="_blank" rel="noreferrer">
                  View source
                </a>
              </div>
            </motion.div>
          ) : null}
        </DrawerContent>
      </Drawer>

      <Drawer open={Boolean(selectedRegion)} onOpenChange={(open) => (!open ? setSelectedRegion(null) : null)}>
        <DrawerContent>
          {selectedRegion ? (
            <motion.div initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.2 }}>
              <DrawerHeader>
                <DrawerTitle>{selectedRegion.regionName}</DrawerTitle>
                <DrawerDescription>Stress level: {selectedRegion.stressLevel}</DrawerDescription>
              </DrawerHeader>
              <div className="space-y-2 px-4 pb-6 text-sm">
                <p>Baseline stress score: {selectedRegion.stressScore.toFixed(1)}</p>
                <p>
                  Data centers in region: {features.filter((feature) => feature.properties.regionCode === selectedRegion.regionCode).length}
                </p>
              </div>
            </motion.div>
          ) : null}
        </DrawerContent>
      </Drawer>
    </motion.section>
  );
}
