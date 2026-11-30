import { barrios } from "./fixtures/barrios.js";

export const DATA_STATUS = Object.freeze({
  AVAILABLE: "available",
  UNAVAILABLE: "unavailable",
  STALE: "stale"
});

export const BICING_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
export const BICING_STALE_AFTER_MS = 10 * 60 * 1000;
export const BICING_CANONICAL_SOURCE = "https://api.bsmsa.eu/ext/api/bsm/gbfs/v2/en/";

export function createSelectionStore(storage = globalThis.localStorage, key = "bcn-pulse:barrio") {
  return {
    read() {
      const id = storage?.getItem(key);
      return id && barrios.some((barrio) => barrio.id === id) ? id : null;
    },
    write(id) {
      if (!barrios.some((barrio) => barrio.id === id)) throw new Error("Unknown barrio");
      storage?.setItem(key, id);
      return id;
    },
    clear() {
      storage?.removeItem(key);
    }
  };
}

export function createPublicDataSeam(fixtures = {}) {
  const layers = ["bicing", "air", "traffic", "works"];
  const ingested = new Map(Object.entries(fixtures));
  return {
    async query({ barrioId, layer }) {
      if (!barrios.some((barrio) => barrio.id === barrioId)) throw new Error("Unknown barrio");
      if (!layers.includes(layer)) throw new Error("Unknown layer");
      return ingested.get(layer) ?? { status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null };
    },
    async ingest(layer, payload) {
      if (!layers.includes(layer)) throw new Error("Unknown layer");
      if (!payload || !Array.isArray(payload.observations)) throw new Error("Invalid fixture payload");
      ingested.set(layer, payload);
      return { layer, ...payload };
    }
  };
}

export function describeDataStatus(result) {
  const labels = {
    [DATA_STATUS.AVAILABLE]: "Disponible",
    [DATA_STATUS.UNAVAILABLE]: "No disponible",
    [DATA_STATUS.STALE]: "Desactualizado"
  };
  return labels[result?.status] ?? labels[DATA_STATUS.UNAVAILABLE];
}

export function createBicingLayerResult(payload, now = Date.now()) {
  if (!payload || !Array.isArray(payload.observations) || payload.observations.length === 0) {
    return { status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null, source: payload?.source ?? null };
  }

  const publishedAt = payload.publishedAt ?? null;
  const latestTimestamp = publishedAt ?? payload.observations
    .map((observation) => observation.observedAt)
    .filter(Boolean)
    .sort()
    .at(-1);
  const age = latestTimestamp ? now - Date.parse(latestTimestamp) : Number.POSITIVE_INFINITY;

  return {
    ...payload,
    publishedAt,
    status: age > BICING_STALE_AFTER_MS ? DATA_STATUS.STALE : DATA_STATUS.AVAILABLE
  };
}

export function normalizeBicingFeeds(stationInformation, stationStatus, now = Date.now()) {
  const stations = new Map((stationInformation?.data?.stations ?? []).map((station) => [String(station.station_id), station]));
  const observations = (stationStatus?.data?.stations ?? []).flatMap((station) => {
    const metadata = stations.get(String(station.station_id));
    if (!metadata || !Number.isFinite(metadata.lat) || !Number.isFinite(metadata.lon)) return [];
    return [{
      stationId: String(station.station_id),
      name: metadata.name,
      latitude: metadata.lat,
      longitude: metadata.lon,
      mechanicalBikes: Number(station.num_bikes_available_types?.mechanical ?? station.num_bikes_available ?? 0),
      electricBikes: Number(station.num_bikes_available_types?.ebike ?? station.num_bikes_available_types?.electric ?? 0),
      docksAvailable: Number(station.num_docks_available ?? 0),
      observedAt: station.last_reported ? new Date(Number(station.last_reported) * 1000).toISOString() : null
    }];
  });
  const updated = stationStatus?.last_updated ? new Date(Number(stationStatus.last_updated) * 1000).toISOString() : null;
  return createBicingLayerResult({
    observations,
    publishedAt: updated,
    source: BICING_CANONICAL_SOURCE
  }, now);
}

export function filterBicingObservationsByBarrio(result, barrio) {
  if (!result?.observations?.length || !barrio?.geometry) return { ...result, observations: [] };
  const polygons = barrio.geometry.type === "Polygon"
    ? [barrio.geometry.coordinates]
    : barrio.geometry.coordinates;
  const contains = ([x, y], ring) => {
    let inside = false;
    for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
      const [currentX, currentY] = ring[index];
      const [previousX, previousY] = ring[previous];
      if ((currentY > y) !== (previousY > y) && x < (previousX - currentX) * (y - currentY) / (previousY - currentY) + currentX) inside = !inside;
    }
    return inside;
  };
  const inBarrio = ([longitude, latitude]) => polygons.some((polygon) => contains([longitude, latitude], polygon[0]) && !polygon.slice(1).some((hole) => contains([longitude, latitude], hole)));
  return { ...result, observations: result.observations.filter(({ longitude, latitude }) => inBarrio([longitude, latitude])) };
}
