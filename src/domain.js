import { barrios } from "./fixtures/barrios.js";
import { describeAirCategory, observationsFromAirFeed } from "./air-quality.js";
import { describeLimitations, translate, translateDataText } from "./i18n.js";

export { ICQA_TABLE_VERSION, AIR_CALCULATED_PROVENANCE, AIR_CATEGORY_IDS, describeAirCategory, officialAirCategory, airReadingActivatesBadAlert } from "./air-quality.js";

export const DATA_STATUS = Object.freeze({
  AVAILABLE: "available",
  UNAVAILABLE: "unavailable",
  STALE: "stale"
});

export const BICING_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
export const BICING_STALE_AFTER_MS = 10 * 60 * 1000;
export const BICING_CANONICAL_SOURCE = "https://barcelona.publicbikesystem.net/customer/gbfs/v2/en/";
export const AIR_REFRESH_INTERVAL_MS = 10 * 60 * 1000;
// Open Data BCN publica cada hora con algo más de una hora de retraso (ADR 0006).
export const AIR_STALE_AFTER_MS = 3 * 60 * 60 * 1000;
export const AIR_CANONICAL_SOURCE = "https://opendata-ajuntament.barcelona.cat/data/ca/dataset/qualitat-aire-detall-bcn";
export const TRAFFIC_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
export const TRAFFIC_STALE_AFTER_MS = 15 * 60 * 1000;
export const TRAFFIC_CANONICAL_SOURCE = "https://opendata-ajuntament.barcelona.cat/data/ca/dataset/trams";
export const TRAFFIC_STATES = Object.freeze(["fluido", "denso", "congestionado", "cortado"]);
// La fuente publica una vez al día. Cumplido ese plazo, se pregunta cada cuarto de hora si hay fichero nuevo.
export const WORKS_REFRESH_INTERVAL_MS = 15 * 60 * 1000;
export const WORKS_STALE_AFTER_MS = 24 * 60 * 60 * 1000;
export const WORKS_CANONICAL_SOURCE = "https://opendata-ajuntament.barcelona.cat/data/ca/dataset/obres";
export const WORKS_IMPACTS = Object.freeze(["calzada", "acera", "ambas"]);
export const HISTORY_LAYERS = Object.freeze(["bicing", "air", "traffic", "works"]);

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

/*
 * Historical observations are deliberately append-only for the lifetime of
 * the process. A publisher's history is kept alongside BCN Pulse captures;
 * the origin on each point makes the distinction visible to consumers.
 */
export function createHistoricalStore({ persistence = null } = {}) {
  const entries = new Map(HISTORY_LAYERS.map((layer) => [layer, []]));
  const stored = persistence?.load();
  stored?.forEach(({ layer, values }) => entries.set(layer, values));
  return {
    record(layer, result, { capturedAt = new Date().toISOString() } = {}) {
      if (!HISTORY_LAYERS.includes(layer)) throw new Error("Unknown layer");
      if (!result || !Array.isArray(result.observations)) return [];
      const source = result.source ?? null;
      const publishedAt = result.publishedAt ?? null;
      const published = [
        ...(Array.isArray(result.history) ? result.history : []),
        ...(Array.isArray(result.historicalObservations) ? result.historicalObservations : [])
      ].map((observation) => {
        const normalized = normalizeHistoricalObservation(layer, observation);
        return { observation: normalized, origin: "published", source, publishedAt: normalized.publishedAt ?? publishedAt };
      });
      // Una estación de aire sin lectura no es una Observación: guardarla taparía su hueco.
      const observed = layer === "air" ? result.observations.filter((observation) => !hasNoAirReading(observation)) : result.observations;
      const captured = observed.map((observation) => ({
        observation: normalizeHistoricalObservation(layer, observation),
        origin: "captured",
        source,
        publishedAt,
        capturedAt
      }));
      entries.get(layer).push(...published, ...captured);
      persistence?.save([...entries.entries()].map(([entryLayer, values]) => ({ layer: entryLayer, values })));
      return [...published, ...captured];
    },
    entries(layer) {
      if (!HISTORY_LAYERS.includes(layer)) throw new Error("Unknown layer");
      return entries.get(layer).slice();
    }
  };
}

// Identidad con la que el histórico agrupa las observaciones de un mismo elemento (estación, Tramo u obra).
export function historyIdentity(layer, observation) {
  if (layer === "bicing") return observation.stationId ?? observation.station_id ?? observation.id ?? observation.name;
  if (layer === "air") return observation.stationId ?? observation.station_id ?? observation.id ?? observation.name;
  if (layer === "traffic") return observation.tramoId ?? observation.tramo_id ?? observation.segmentId ?? observation.segment_id ?? observation.name;
  return observation.officialId ?? observation.official_id ?? observation.obraId ?? observation.obra_id ?? observation.id ?? observation.codi ?? observation.location ?? observation.description;
}

function normalizeHistoricalObservation(layer, observation) {
  if (layer === "bicing") return {
    ...observation,
    stationId: observation.stationId ?? observation.station_id ?? observation.id,
    mechanicalBikes: observation.mechanicalBikes ?? observation.num_bikes_available_types?.mechanical ?? observation.mechanical ?? null,
    electricBikes: observation.electricBikes ?? observation.num_bikes_available_types?.ebike ?? observation.electric ?? null,
    docksAvailable: observation.docksAvailable ?? observation.num_docks_available ?? observation.docks ?? null,
    observedAt: observation.observedAt ?? observation.observed_at ?? observation.timestamp ?? null
  };
  if (layer === "air") return {
    ...observation,
    stationId: observation.stationId ?? observation.station_id ?? observation.id,
    observedAt: observation.observedAt ?? observation.observed_at ?? observation.timestamp ?? null
  };
  if (layer === "traffic") return {
    ...observation,
    tramoId: observation.tramoId ?? observation.tramo_id ?? observation.segmentId ?? observation.segment_id ?? observation.id,
    state: observation.state ?? observation.status ?? observation.estado ?? null,
    observedAt: observation.observedAt ?? observation.observed_at ?? observation.timestamp ?? null
  };
  const work = normalizeWorkObservation(observation);
  if (!work) return {
    ...observation,
    officialId: observation.officialId ?? observation.id ?? null,
    observedAt: observation.observedAt ?? observation.observed_at ?? observation.timestamp ?? null
  };
  return { ...observation, ...work };
}

function observationTime(entry) {
  return entry.observation.observedAt ?? null;
}

function publicationTime(entry) {
  return entry.observation.publishedAt ?? null;
}

function historicalValue(layer, observation) {
  if (layer === "traffic") return observation.state ?? null;
  if (layer === "works") return observation.status ?? observation.change ?? observation.description ?? null;
  if (layer === "air") return observation.index ?? observation.category ?? null;
  return {
    mechanicalBikes: observation.mechanicalBikes ?? null,
    electricBikes: observation.electricBikes ?? null,
    docksAvailable: observation.docksAvailable ?? null
  };
}

// Dos entradas con la misma clave son la misma Observación.
function observationKey(layer, entry) {
  return JSON.stringify([historyIdentity(layer, entry.observation), observationTime(entry) ?? entry.capturedAt ?? null]);
}

export function queryHistorical(store, { layer, barrioId = null, barrio = null } = {}) {
  if (!HISTORY_LAYERS.includes(layer)) throw new Error("Unknown layer");
  if (barrioId && !barrios.some((item) => item.id === barrioId)) throw new Error("Unknown barrio");
  // Por clave y no comparando pares: el tráfico suma cientos de observaciones cada cinco minutos.
  const byKey = new Map();
  for (const entry of store.entries(layer)) {
    const key = observationKey(layer, entry);
    const known = byKey.get(key);
    if (!known || known.origin === "captured" && entry.origin === "published") byKey.set(key, entry);
  }
  const unique = [...byKey.values()];
  const result = {
    status: unique.length ? DATA_STATUS.AVAILABLE : DATA_STATUS.UNAVAILABLE,
    observations: unique.map(({ observation, origin, source, publishedAt, capturedAt }) => ({
      ...observation, origin, source, publishedAt: publicationTime({ observation, publishedAt }), capturedAt: capturedAt ?? null
    })),
    publishedAt: unique.map((entry) => entry.publishedAt).filter(Boolean).sort().at(-1) ?? null,
    source: unique.find((entry) => entry.source)?.source ?? null
  };
  if (!barrio) return result;
  const filtered = layer === "bicing" ? filterBicingObservationsByBarrio(result, barrio)
    : layer === "air" ? filterAirObservationsByBarrio(result, barrio)
      : layer === "traffic" ? filterTrafficObservationsByBarrio(result, barrio)
        : filterWorksObservationsByBarrio(result, barrio);
  return filtered;
}

export function buildNeighborhoodHistory({ barrio, layer, result, store = null } = {}) {
  const sourceResult = store
    ? queryHistorical(store, { layer, barrioId: barrio?.id, barrio })
    : result ?? { status: DATA_STATUS.UNAVAILABLE, observations: [], source: null, publishedAt: null };
  const filtered = store ? sourceResult : (layer === "bicing" ? filterBicingObservationsByBarrio(sourceResult, barrio)
    : layer === "air" ? filterAirObservationsByBarrio(sourceResult, barrio)
      : layer === "traffic" ? filterTrafficObservationsByBarrio(sourceResult, barrio)
        : filterWorksObservationsByBarrio(sourceResult, barrio));
  const grouped = new Map();
  for (const observation of filtered.observations ?? []) {
    const identity = historyIdentity(layer, observation);
    if (!identity) continue;
    const point = {
      observedAt: observation.observedAt ?? null,
      capturedAt: observation.capturedAt ?? null,
      value: historicalValue(layer, observation),
      origin: observation.origin ?? "published",
      publishedAt: observation.publishedAt ?? null,
      limitations: observation.limitations ?? []
    };
    const series = grouped.get(identity) ?? { identity, label: observation.name ?? observation.location ?? identity, points: [] };
    if (!series.points.some((candidate) =>
      (candidate.observedAt ?? candidate.publishedAt ?? candidate.capturedAt ?? null)
      === (point.observedAt ?? point.publishedAt ?? point.capturedAt ?? null))) series.points.push(point);
    grouped.set(identity, series);
  }
  const series = [...grouped.values()].map((item) => ({
    ...item,
    points: item.points.filter((point) => point.observedAt || point.publishedAt || point.capturedAt).sort((a, b) => Date.parse(a.publishedAt ?? a.observedAt ?? a.capturedAt) - Date.parse(b.publishedAt ?? b.observedAt ?? b.capturedAt))
  }));
  const gaps = series.flatMap(({ identity, points }) => points.slice(1).flatMap((point, index) => {
    const previous = points[index];
    const pointTime = point.publishedAt ?? point.observedAt;
    const previousTime = previous.publishedAt ?? previous.observedAt;
    return Date.parse(pointTime) - Date.parse(previousTime) > 60 * 60 * 1000
      ? [{ identity, from: previousTime, to: pointTime }]
      : [];
  }));
  return {
    barrio: { id: barrio?.id ?? null, name: barrio?.name ?? null },
    layer,
    status: filtered.status ?? DATA_STATUS.UNAVAILABLE,
    series,
    gaps,
    hasHistory: series.length > 0,
    provenance: {
      source: filtered.source ?? null,
      publishedAt: filtered.publishedAt ?? null,
      limitations: [...new Set((filtered.observations ?? []).flatMap((observation) => observation.limitations ?? []))]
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

/*
 * Staleness only. Official categories are applied in normalizeAirQualityFeed
 * from the versioned ICQA table (icqa-generalitat-2022-consulted-2026-11-30),
 * and only for pollutants whose temporal basis is defined. A category already
 * published by the canonical source is not recalculated here.
 */
function publishedInstant(value) {
  if (!value) return null;
  const endOfCivilDay = String(value).match(/^(\d{4}-\d{2}-\d{2})T24:00:00$/);
  if (endOfCivilDay) {
    const start = new Date(`${endOfCivilDay[1]}T00:00:00`);
    if (Number.isNaN(start.getTime())) return null;
    start.setDate(start.getDate() + 1);
    return start.getTime();
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

const hasNoAirReading = (observation) => observation.category === "sense-dades" && !observation.observedAt;

// En una Capa actualizada, una estación con la lectura caducada va sin datos: ni se muestra
// como actual ni puede activar una Alerta.
function withoutExpiredReading(observation, now) {
  const observed = publishedInstant(observation.observedAt);
  if (observed === null || now - observed <= AIR_STALE_AFTER_MS) return observation;
  const { publishedAt, ...station } = observation;
  return {
    ...station, category: "sense-dades", productLabel: null, index: null, values: {}, determinants: [],
    observedAt: null, tableVersion: null, provenance: null, alertsAirBad: false, classificationSource: "none"
  };
}

export function createAirQualityLayerResult(payload, now = Date.now()) {
  if (!payload || !Array.isArray(payload.observations) || payload.observations.length === 0) {
    return {
      status: DATA_STATUS.UNAVAILABLE,
      observations: [],
      publishedAt: null,
      source: payload?.source ?? AIR_CANONICAL_SOURCE
    };
  }

  const publishedAt = payload.publishedAt ?? null;
  const published = publishedInstant(publishedAt);
  const observed = payload.observations
    .map((observation) => publishedInstant(observation.observedAt))
    .filter((value) => value !== null);
  const latest = published ?? (observed.length ? Math.max(...observed) : null);
  const age = latest === null ? Number.POSITIVE_INFINITY : now - latest;

  const status = age > AIR_STALE_AFTER_MS ? DATA_STATUS.STALE : DATA_STATUS.AVAILABLE;

  return {
    ...payload,
    observations: status === DATA_STATUS.AVAILABLE
      ? payload.observations.map((observation) => withoutExpiredReading(observation, now))
      : payload.observations,
    source: payload.source ?? AIR_CANONICAL_SOURCE,
    publishedAt,
    status
  };
}

function firstValue(record, names) {
  return names.map((name) => record?.[name]).find((value) => value !== undefined && value !== null && value !== "");
}

export function normalizeAirQualityFeed(feed, now = Date.now()) {
  const publishedAt = Array.isArray(feed) ? null : feed?.publishedAt ?? feed?.published_at ?? feed?.updatedAt ?? null;
  return createAirQualityLayerResult({
    observations: observationsFromAirFeed(feed),
    history: Array.isArray(feed) ? [] : feed?.history ?? feed?.historicalObservations ?? [],
    publishedAt,
    source: Array.isArray(feed) ? AIR_CANONICAL_SOURCE : feed?.source ?? AIR_CANONICAL_SOURCE
  }, now);
}

export const normalizeAirQualityFeeds = normalizeAirQualityFeed;

function countBicingVehicleTypes(station, kind) {
  const available = station?.vehicle_types_available;
  if (Array.isArray(available)) {
    const electricIds = new Set(["BOOST", "EFIT", "ELECTRIC", "E_BIKE", "EBIKE", "ELECTRIC_BIKE"]);
    const mechanicalIds = new Set(["ICONIC", "FIT", "MECHANICAL", "BIKE"]);
    const ids = kind === "electric" ? electricIds : mechanicalIds;
    return available.reduce((total, vehicle) => {
      const id = String(vehicle?.vehicle_type_id ?? "").toUpperCase();
      return total + (ids.has(id) ? Number(vehicle.count) || 0 : 0);
    }, 0);
  }

  const types = station?.num_bikes_available_types ?? {};
  return kind === "electric"
    ? Number(types.ebike ?? types.electric ?? 0)
    : Number(types.mechanical ?? station?.num_bikes_available ?? 0);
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
      mechanicalBikes: countBicingVehicleTypes(station, "mechanical"),
      electricBikes: countBicingVehicleTypes(station, "electric"),
      docksAvailable: Number(station.num_docks_available ?? 0),
      observedAt: station.last_reported ? new Date(Number(station.last_reported) * 1000).toISOString() : null
    }];
  });
  const updated = stationStatus?.last_updated ? new Date(Number(stationStatus.last_updated) * 1000).toISOString() : null;
  return createBicingLayerResult({
    observations,
    history: stationStatus?.history ?? stationStatus?.historicalObservations ?? [],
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

export function findBarrioAt(position, areas = barrios) {
  if (!Number.isFinite(position?.longitude) || !Number.isFinite(position?.latitude)) return null;
  return areas.find((barrio) => pointInBarrio([position.longitude, position.latitude], barrio)) ?? null;
}

function pointInBarrio([longitude, latitude], barrio) {
  if (!barrio?.geometry) return false;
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
  return polygons.some((polygon) => contains([longitude, latitude], polygon[0]) && !polygon.slice(1).some((hole) => contains([longitude, latitude], hole)));
}

function distanceKm(from, to) {
  const radians = (value) => value * Math.PI / 180;
  const latitudeDelta = radians(to.latitude - from.latitude);
  const longitudeDelta = radians(to.longitude - from.longitude);
  const a = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * Math.sin(longitudeDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function filterAirObservationsByBarrio(result, barrio) {
  const observations = result?.observations ?? [];
  const inside = observations.filter((observation) => pointInBarrio([observation.longitude, observation.latitude], barrio));
  if (inside.length) return { ...result, observations: inside.map((observation) => ({ ...observation, isReference: false })) };
  const rings = barrio?.geometry
    ? (barrio.geometry.type === "Polygon" ? barrio.geometry.coordinates : barrio.geometry.coordinates.flat())
    : [];
  const points = rings[0] ?? [];
  const center = barrio?.centroid ?? (points.length
    ? [points.reduce((sum, [longitude]) => sum + longitude, 0) / points.length, points.reduce((sum, [, latitude]) => sum + latitude, 0) / points.length]
    : null);
  if (!center || !observations.length) return { ...result, observations: [] };
  const reference = observations
    .map((observation) => ({ ...observation, distanceKm: distanceKm({ latitude: center[1], longitude: center[0] }, observation), isReference: true }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 1);
  return { ...result, observations: reference };
}

function normalizeTrafficState(value) {
  const state = String(value ?? "").trim().toLowerCase();
  const aliases = { fluida: "fluido", fluid: "fluido", densa: "denso", congestionada: "congestionado" };
  const normalized = aliases[state] ?? state;
  return TRAFFIC_STATES.includes(normalized) ? normalized : null;
}

export function createTrafficLayerResult(payload, now = Date.now()) {
  const observations = payload?.observations?.filter(({ state }) => TRAFFIC_STATES.includes(state)) ?? [];
  if (!observations.length) {
    return {
      status: DATA_STATUS.UNAVAILABLE,
      observations: [],
      publishedAt: null,
      source: payload?.source ?? null
    };
  }

  const publishedAt = payload.publishedAt ?? null;
  const latestTimestamp = publishedAt ?? observations.map((observation) => observation.observedAt).filter(Boolean).sort().at(-1);
  const age = latestTimestamp ? now - Date.parse(latestTimestamp) : Number.POSITIVE_INFINITY;
  return {
    ...payload,
    observations,
    publishedAt,
    status: age > TRAFFIC_STALE_AFTER_MS ? DATA_STATUS.STALE : DATA_STATUS.AVAILABLE
  };
}

export function normalizeTrafficFeed(feed, now = Date.now()) {
  const rows = feed?.observations ?? feed?.data?.observations ?? feed?.data ?? [];
  const observations = (Array.isArray(rows) ? rows : []).flatMap((row) => {
    const state = normalizeTrafficState(firstValue(row, ["state", "status", "trafficState", "traffic_state", "estado"]));
    if (!state) return [];
    const tramoId = firstValue(row, ["tramoId", "tramo_id", "segmentId", "segment_id", "id"]);
    return [{
      tramoId: String(tramoId ?? ""),
      name: firstValue(row, ["name", "tramoName", "segmentName", "nom"]) ?? translate("es", "data.tramoUnnamed"),
      state,
      geometry: row.geometry ?? (row.coordinates ? { type: "LineString", coordinates: row.coordinates } : null),
      observedAt: firstValue(row, ["observedAt", "observed_at", "timestamp", "data"]) ?? null,
      publishedAt: firstValue(row, ["publishedAt", "published_at"]) ?? null
    }];
  });
  return createTrafficLayerResult({
    observations,
    history: feed?.history ?? feed?.historicalObservations ?? [],
    publishedAt: feed?.publishedAt ?? feed?.published_at ?? feed?.updatedAt ?? null,
    source: feed?.source ?? TRAFFIC_CANONICAL_SOURCE
  }, now);
}

export function filterTrafficObservationsByBarrio(result, barrio) {
  const observations = result?.observations ?? [];
  if (!barrio?.geometry) return { ...result, observations: [] };
  const polygons = barrio.geometry.type === "Polygon" ? [barrio.geometry.coordinates] : barrio.geometry.coordinates;
  const contains = ([x, y], ring) => {
    let inside = false;
    for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
      const [currentX, currentY] = ring[index];
      const [previousX, previousY] = ring[previous];
      if ((currentY > y) !== (previousY > y) && x < (previousX - currentX) * (y - currentY) / (previousY - currentY) + currentX) inside = !inside;
    }
    return inside;
  };
  const pointInPolygon = ([longitude, latitude], polygon) => contains([longitude, latitude], polygon[0]) && !polygon.slice(1).some((hole) => contains([longitude, latitude], hole));
  const orientation = ([ax, ay], [bx, by], [cx, cy]) => (by - ay) * (cx - bx) - (bx - ax) * (cy - by);
  const onSegment = ([ax, ay], [bx, by], [px, py]) => Math.min(ax, bx) <= px && px <= Math.max(ax, bx) && Math.min(ay, by) <= py && py <= Math.max(ay, by);
  const intersects = (a, b, c, d) => {
    const first = orientation(a, b, c), second = orientation(a, b, d);
    const third = orientation(c, d, a), fourth = orientation(c, d, b);
    return first * second < 0 && third * fourth < 0
      || first === 0 && onSegment(a, b, c)
      || second === 0 && onSegment(a, b, d)
      || third === 0 && onSegment(c, d, a)
      || fourth === 0 && onSegment(c, d, b);
  };
  const lineIntersectsPolygon = (line, polygon) => line.some((point, index) => pointInPolygon(point, polygon) || (index > 0 && polygon[0].some((_, edgeIndex) => intersects(line[index - 1], point, polygon[0][edgeIndex], polygon[0][(edgeIndex + 1) % polygon[0].length]))));
  const coordinates = (geometry) => geometry?.type === "LineString" ? [geometry.coordinates] : geometry?.type === "MultiLineString" ? geometry.coordinates : [];
  return {
    ...result,
    observations: observations.filter(({ geometry }) => coordinates(geometry).some((line) => polygons.some((polygon) => lineIntersectsPolygon(line, polygon))))
  };
}

function normalizeWorkImpacts(value) {
  if (Array.isArray(value)) value = value.join(" ");
  const text = String(value ?? "").trim().toLowerCase();
  if (!text) return [];
  const road = text.includes("calzada") || text.includes("calçada") || text.includes("road");
  const sidewalk = text.includes("acera") || text.includes("vorera") || text.includes("sidewalk");
  if (road && sidewalk) return [translate("es", "data.impactBoth")];
  if (road) return [translate("es", "data.impactRoad")];
  return sidewalk ? [translate("es", "data.impactSidewalk")] : [];
}

function listedLimitations(value) {
  if (Array.isArray(value)) return value.flatMap(listedLimitations);
  if (value === undefined || value === null || value === "") return [];
  return [String(value).trim()].filter(Boolean);
}

function workLimitations(observation) {
  const published = [
    observation.limitations, observation.limitacion, observation.limitation, observation.limitaciones
  ].flatMap(listedLimitations);
  const absences = [
    observation.publishedAt ? null : translate("es", "data.workPublishedMissing"),
    observation.startDate ? null : translate("es", "data.workStartMissing"),
    observation.endDate ? null : translate("es", "data.workEndMissing")
  ].filter(Boolean);
  return [...new Set([...published, ...absences])];
}

// El enlace llega de fuera y acaba en la página: solo se admite una dirección web.
function webAddress(value) {
  return /^https?:\/\//i.test(value ?? "") ? value : null;
}

function normalizeWorkObservation(row) {
  const officialId = firstValue(row, ["officialId", "official_id", "obraId", "obra_id", "id", "codi"]);
  if (officialId === undefined || officialId === null || officialId === "") return null;
  const impacts = normalizeWorkImpacts(firstValue(row, ["impacts", "impact", "afectacion", "afectació", "affectation"]));
  const observation = {
    officialId: String(officialId),
    location: firstValue(row, ["location", "address", "direccion", "adreca", "ubicacion", "ubicació"]) ?? null,
    title: firstValue(row, ["title", "titulo", "titol"]) ?? null,
    description: firstValue(row, ["description", "descripcion", "descripcio", "descripció"]) ?? null,
    url: webAddress(firstValue(row, ["url"])),
    barrioIds: Array.isArray(row.barrioIds) ? row.barrioIds : [],
    startDate: firstValue(row, ["startDate", "start_date", "fecha_inicio", "data_inici"]) ?? null,
    endDate: firstValue(row, ["endDate", "end_date", "fecha_fin", "data_fi"]) ?? null,
    impacts: impacts.length ? impacts : [],
    latitude: Number.isFinite(Number(firstValue(row, ["latitude", "lat", "y"]))) ? Number(firstValue(row, ["latitude", "lat", "y"])) : null,
    longitude: Number.isFinite(Number(firstValue(row, ["longitude", "lon", "lng", "x"]))) ? Number(firstValue(row, ["longitude", "lon", "lng", "x"])) : null,
    observedAt: firstValue(row, ["observedAt", "observed_at", "timestamp", "data_actualitzacio"]) ?? null,
    publishedAt: firstValue(row, ["publishedAt", "published_at", "hora_publicacio", "publicationTime"]) ?? null
  };
  return { ...observation, limitations: workLimitations({ ...row, ...observation }) };
}

/*
 * Observed official identifiers outlive the process. A work that disappears
 * and returns with the same identifier must not be treated as an Obra nueva.
 * The first load of each source is its starting point: those works already
 * existed, so none of them is an Obra nueva.
 */
export function createWorksTracker(seenIds = new Set(), { persistence = null } = {}) {
  const observed = new Set(seenIds ?? []);
  const stored = persistence?.load();
  for (const officialId of stored?.officialIds ?? []) observed.add(officialId);
  const loadedSources = new Set(stored?.sources ?? []);
  const save = () => persistence?.save({ officialIds: [...observed], sources: [...loadedSources] });
  return {
    mark(observations, source = null) {
      const firstLoad = !loadedSources.has(source);
      let changed = firstLoad;
      loadedSources.add(source);
      const marked = observations.map((observation) => {
        const unseen = !observed.has(observation.officialId);
        if (unseen) {
          observed.add(observation.officialId);
          changed = true;
        }
        return { ...observation, isNew: unseen && !firstLoad };
      });
      if (changed) save();
      return marked;
    },
    has(officialId) {
      return observed.has(officialId);
    }
  };
}

export function createWorksLayerResult(payload, now = Date.now()) {
  const observations = payload?.observations ?? [];
  if (!payload) {
    return {
      status: DATA_STATUS.UNAVAILABLE,
      observations: [],
      publishedAt: null,
      source: payload?.source ?? WORKS_CANONICAL_SOURCE
    };
  }
  const publishedAt = payload.publishedAt ?? null;
  const latestTimestamp = publishedAt ?? observations.map(({ publishedAt: workPublishedAt, observedAt }) => workPublishedAt ?? observedAt).filter(Boolean).sort().at(-1);
  const age = latestTimestamp ? now - Date.parse(latestTimestamp) : Number.POSITIVE_INFINITY;
  return {
    ...payload,
    source: payload.source ?? WORKS_CANONICAL_SOURCE,
    publishedAt,
    status: age > WORKS_STALE_AFTER_MS ? DATA_STATUS.STALE : DATA_STATUS.AVAILABLE
  };
}

function publishedWorkHistory(feed) {
  return [
    ...(Array.isArray(feed?.history) ? feed.history : []),
    ...(Array.isArray(feed?.historicalObservations) ? feed.historicalObservations : [])
  ].flatMap((row) => {
    const observation = normalizeWorkObservation(row);
    return observation ? [observation] : [];
  });
}

export function normalizeWorksFeed(feed, now = Date.now(), tracker = createWorksTracker()) {
  const source = feed?.source ?? WORKS_CANONICAL_SOURCE;
  const rows = feed?.observations ?? feed?.data?.observations ?? feed?.data;
  // Sin lista, o con filas que no se reconocen, la fuente ha fallado: no es que no haya obras.
  const unavailable = { ...createWorksLayerResult(null, now), source };
  if (!Array.isArray(rows)) return unavailable;
  const observations = rows.flatMap((row) => {
    const observation = normalizeWorkObservation(row);
    return observation ? [observation] : [];
  });
  if (rows.length && !observations.length) return unavailable;
  const history = publishedWorkHistory(feed);
  const marked = tracker.mark(observations, source);
  tracker.mark(history, source);
  return createWorksLayerResult({
    observations: marked,
    history,
    publishedAt: feed?.publishedAt ?? feed?.published_at ?? feed?.updatedAt ?? null,
    source
  }, now);
}

// Una obra es de los Barrios que publica la fuente y del que contiene su posición. Sin ninguno de los dos no se le atribuye Barrio.
export function filterWorksObservationsByBarrio(result, barrio) {
  if (!barrio?.geometry) return { ...result, observations: [] };
  return {
    ...result,
    observations: (result?.observations ?? []).filter(({ longitude, latitude, barrioIds }) =>
      barrioIds?.includes(barrio.id) || Number.isFinite(longitude) && Number.isFinite(latitude) && pointInBarrio([longitude, latitude], barrio))
  };
}

function summaryLayer(result, observations) {
  const status = result?.status ?? DATA_STATUS.UNAVAILABLE;
  return {
    state: status === DATA_STATUS.UNAVAILABLE ? "unavailable" : status === DATA_STATUS.STALE ? "stale" : observations.length ? "available" : "empty",
    status,
    observations,
    publishedAt: result?.publishedAt ?? null,
    source: result?.source ?? null
  };
}

export function createNeighborhoodSummary({ barrio, bicing, air, traffic, works }) {
  const selected = {
    bicing: filterBicingObservationsByBarrio(bicing, barrio).observations ?? [],
    air: filterAirObservationsByBarrio(air, barrio).observations ?? [],
    traffic: filterTrafficObservationsByBarrio(traffic, barrio).observations ?? [],
    works: filterWorksObservationsByBarrio(works, barrio).observations ?? []
  };
  const trafficByState = Object.fromEntries(TRAFFIC_STATES.map((state) => [
    state, selected.traffic.filter((observation) => observation.state === state).length
  ]));
  const bicingTotals = selected.bicing.reduce((totals, station) => ({
    stationCount: totals.stationCount + 1,
    mechanicalBikes: totals.mechanicalBikes + (Number(station.mechanicalBikes) || 0),
    electricBikes: totals.electricBikes + (Number(station.electricBikes) || 0),
    docksAvailable: totals.docksAvailable + (Number(station.docksAvailable) || 0)
  }), { stationCount: 0, mechanicalBikes: 0, electricBikes: 0, docksAvailable: 0 });

  return {
    barrio: { id: barrio?.id ?? null, name: barrio?.name ?? null, district: barrio?.district ?? null },
    bicing: { ...summaryLayer(bicing, selected.bicing), ...bicingTotals, bikes: bicingTotals.mechanicalBikes + bicingTotals.electricBikes },
    air: { ...summaryLayer(air, selected.air), stations: selected.air },
    traffic: { ...summaryLayer(traffic, selected.traffic), total: selected.traffic.length, byState: trafficByState },
    works: { ...summaryLayer(works, selected.works), items: selected.works }
  };
}

const csvColumns = {
  bicing: [
    ["stationId", "Identificador de estación"],
    ["name", "Estación"],
    ["mechanicalBikes", "Bicicletas mecánicas (unidades)"],
    ["electricBikes", "Bicicletas eléctricas (unidades)"],
    ["docksAvailable", "Anclajes disponibles (unidades)"],
    ["observedAt", "Hora observada por la fuente"],
    ["publishedAt", "Hora publicada"],
    ["capturedAt", "Hora de captura (interna)"]
  ],
  air: [
    ["stationId", "Identificador de estación"],
    ["name", "Estación"],
    ["category", "Categoría"],
    ["index", "Índice (puntos)"],
    ["values", "Valores publicados"],
    ["observedAt", "Hora observada por la fuente"],
    ["publishedAt", "Hora publicada"],
    ["capturedAt", "Hora de captura (interna)"]
  ],
  traffic: [
    ["tramoId", "Identificador de Tramo"],
    ["name", "Tramo"],
    ["state", "Estado"],
    ["observedAt", "Hora observada por la fuente"],
    ["publishedAt", "Hora publicada"],
    ["capturedAt", "Hora de captura (interna)"]
  ],
  works: [
    ["officialId", "Identificador oficial"],
    ["location", "Ubicación"],
    ["title", "Título"],
    ["description", "Descripción"],
    ["startDate", "Fecha de inicio"],
    ["endDate", "Fecha de fin"],
    ["impacts", "Afectación"],
    ["url", "Ficha oficial"],
    ["observedAt", "Hora observada por la fuente"],
    ["publishedAt", "Hora publicada"],
    ["capturedAt", "Hora de captura (interna)"]
  ]
};

function csvCell(value) {
  const raw = value === null || value === undefined ? "" : Array.isArray(value) ? value.join(", ") : typeof value === "object"
    ? Object.entries(value).map(([key, item]) => `${key}: ${item?.value ?? item}${item?.unit ? ` ${item.unit}` : ""}`).join(" | ")
    : String(value);
  const text = raw.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig, "[dato personal omitido]");
  return /[;"\r\n]/.test(text) ? `"${text.replaceAll("\"", "\"\"")}"` : text;
}

export function buildLayerCsv({ barrio, layer, result, from = null, to = null } = {}) {
  if (!csvColumns[layer]) throw new Error("Unknown layer");
  const start = from ? Date.parse(from) : -Infinity;
  const end = to ? Date.parse(to) + 24 * 60 * 60 * 1000 - 1 : Infinity;
  const observations = (result?.observations ?? []).filter((observation) => {
    const value = observation.publishedAt ?? observation.observedAt;
    if (!from && !to) return true;
    const time = Date.parse(value ?? "");
    return Number.isFinite(time) && time >= start && time <= end;
  });
  const lines = [
    ["Barrio", barrio?.name ?? ""],
    ["Capa", layer],
    ["Estado", result?.status ?? DATA_STATUS.UNAVAILABLE],
    ["Fuente canónica", result?.source ?? "No publicada"],
    ["Hora publicada", result?.publishedAt ?? "No disponible"],
    ["Limitaciones", [...new Set((result?.observations ?? []).flatMap((observation) => observation.limitations ?? []))].join(" | ") || "Ninguna publicada"],
    [],
    csvColumns[layer].map(([, label]) => label)
  ];
  for (const observation of observations) lines.push(csvColumns[layer].map(([key]) => observation[key]));
  return `\uFEFF${lines.map((line) => line.map(csvCell).join(";")).join("\r\n")}\r\n`;
}

const CHART_WIDTH = 520;
const CHART_HEIGHT = 140;
const CHART_PADDING = 18;
const CHART_GAP_MS = 60 * 60 * 1000;
// La imagen exportada se ve a tamaño natural: ningún texto suyo puede medir menos de 12 px.
const IMAGE_WIDTH = 900;
const IMAGE_MARGIN = 24;
const IMAGE_CONTENT_WIDTH = IMAGE_WIDTH - IMAGE_MARGIN * 2;
const IMAGE_TEXT_ATTRIBUTES = `font-family="Arial,sans-serif" fill="#17211b"`;
const IMAGE_FONT_SIZE = 14;
const WORKS_CAPTION_SIZE = 12;
// Capas con gráfico; sus nombres y unidades vienen de i18n.js (chip.<capa> y chart.units.<capa>).
const CHART_LAYERS = Object.freeze(["bicing", "air", "traffic", "works"]);

function redactPersonalData(value) {
  return String(value ?? "").replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig, "[dato personal omitido]");
}

function escapeXml(value) {
  return redactPersonalData(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;");
}

// Los textos de los gráficos, en el idioma dado.
const chartTranslator = (language) => (key, values) => translate(language, key, values);

// Inversa de escapeXml para un aviso del gráfico que se vuelve a escapar como línea de la imagen.
function unescapeXml(value) {
  return value
    .replaceAll("&quot;", "\"")
    .replaceAll("&gt;", ">")
    .replaceAll("&lt;", "<")
    .replaceAll("&amp;", "&");
}

// Anchura de un carácter en Arial, en em y redondeada al alza: en Node no se puede medir el texto.
function characterEm(character) {
  if (/[ijl.,:;'|!()[\]\/ ·ftIr-]/.test(character)) return 0.34;
  if (/[a-z0-9áéíóúàèòïüñç]/.test(character)) return character === "m" ? 0.84 : character === "w" ? 0.73 : 0.56;
  if (/[A-ZÁÉÍÓÚÀÈÒÏÜÑÇ]/.test(character)) return character === "W" ? 0.95 : character === "M" ? 0.84 : 0.78;
  return 1.02;
}

// Parte un texto en líneas que caben en el ancho dado. Oculta antes los datos personales: un correo partido en dos no se reconocería.
function wrapChartText(text, width, fontSize) {
  const lines = [];
  let line = "";
  let used = 0;
  const widthOf = (value) => [...value].reduce((total, character) => total + characterEm(character), 0) * fontSize;
  for (const word of redactPersonalData(text).split(/\s+/).filter(Boolean)) {
    const wordWidth = widthOf(word);
    const gap = line ? widthOf(" ") : 0;
    if (line && used + gap + wordWidth > width) {
      lines.push(line);
      line = "";
      used = 0;
    } else if (line) {
      line += " ";
      used += gap;
    }
    if (wordWidth <= width) {
      line += word;
      used += wordWidth;
      continue;
    }
    for (const character of word) {
      const characterWidth = widthOf(character);
      if (used + characterWidth > width) {
        lines.push(line);
        line = "";
        used = 0;
      }
      line += character;
      used += characterWidth;
    }
  }
  return line ? [...lines, line] : lines;
}

const chartSvgOpen = (width, height, label) => `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(label)}">`;

function chartUnits(layer, history, t) {
  const numeric = layer === "air" && (history?.series ?? []).some((series) => series.points.some((point) => Number.isFinite(chartNumber(point.value))));
  return t(numeric ? "chart.units.airIndex" : `chart.units.${layer}`);
}

function madridOffsetMs(utcMs) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Madrid",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).formatToParts(new Date(utcMs)).map((part) => [part.type, part.value]));
  const asUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
  return asUtc - utcMs;
}

function madridDayStart(day) {
  const [year, month, date] = day.split("-").map(Number);
  const utcGuess = Date.UTC(year, month - 1, date);
  return utcGuess - madridOffsetMs(utcGuess);
}

function madridDayEnd(day) {
  const [year, month, date] = day.split("-").map(Number);
  return madridDayStart(new Date(Date.UTC(year, month - 1, date + 1)).toISOString().slice(0, 10)) - 1;
}

function chartNumber(value) {
  if (value === null || value === undefined || value === "") return Number.NaN;
  const number = Number(value);
  return Number.isFinite(number) ? number : Number.NaN;
}

function pointInChartPeriod(point, from, to) {
  if (!from && !to) return true;
  const time = Date.parse(point.publishedAt ?? "");
  if (!Number.isFinite(time)) return true;
  const start = from ? madridDayStart(from) : -Infinity;
  const end = to ? madridDayEnd(to) : Infinity;
  return time >= start && time <= end;
}

function filterChartHistory(history, { barrio, element, from = null, to = null }) {
  if (barrio?.id && history?.barrio?.id && history.barrio.id !== barrio.id) {
    return {
      layer: history?.layer,
      barrio: { id: barrio.id, name: barrio.name ?? null },
      series: [],
      gaps: [],
      hasHistory: false,
      provenance: { source: null, publishedAt: null, limitations: [] }
    };
  }
  const series = (history?.series ?? []).flatMap((item) => {
    if (element && item.identity !== element && item.label !== element) return [];
    const points = (item.points ?? []).filter((point) => pointInChartPeriod(point, from, to));
    return points.length ? [{ ...item, points }] : [];
  });
  const limitations = [...new Set(series.flatMap((item) => item.points.flatMap((point) => point.limitations ?? [])))];
  const gaps = series.flatMap(({ identity, points }) => points.slice(1).flatMap((point, index) => {
    const previous = points[index];
    const pointTime = point.publishedAt;
    const previousTime = previous.publishedAt;
    return Date.parse(pointTime) - Date.parse(previousTime) > CHART_GAP_MS
      ? [{ identity, from: previousTime, to: pointTime }]
      : [];
  }));
  return {
    ...history,
    barrio: { id: barrio?.id ?? history?.barrio?.id ?? null, name: barrio?.name ?? history?.barrio?.name ?? null },
    series,
    gaps,
    hasHistory: series.length > 0,
    provenance: {
      source: history?.provenance?.source ?? null,
      publishedAt: history?.provenance?.publishedAt ?? null,
      limitations
    }
  };
}

function renderNumericChart(history, t) {
  const metrics = history.layer === "bicing"
    ? ["mechanicalBikes", "electricBikes", "docksAvailable"]
    : ["value"];
  const strokes = { mechanicalBikes: "#c2452d", electricBikes: "#3e8750", docksAvailable: "#2f6fad", value: "#c2452d" };
  const valueFor = (point, metric) => history.layer === "bicing" ? chartNumber(point.value?.[metric]) : chartNumber(point.value);
  const finite = history.series.flatMap((series) => series.points.flatMap((point) => metrics.map((metric) => valueFor(point, metric)))).filter(Number.isFinite);
  if (!finite.length) return `<div class="history-empty">${escapeXml(t("chart.notNumeric"))}</div>`;
  const min = Math.min(...finite);
  const max = Math.max(...finite) === min ? min + 1 : Math.max(...finite);
  const timeFor = (point) => Date.parse(point.publishedAt ?? "");
  const dates = history.series.flatMap((series) => series.points.map(timeFor)).filter(Number.isFinite);
  if (!dates.length) return `<div class="history-empty">${escapeXml(t("chart.undated"))}</div>`;
  const first = Math.min(...dates);
  const last = Math.max(...dates) === first ? first + 1 : Math.max(...dates);
  const marks = history.series.flatMap((series) => metrics.flatMap((metric) => {
    const segments = [];
    let segment = [];
    const circles = [];
    series.points.forEach((point, index) => {
      const value = valueFor(point, metric);
      const time = timeFor(point);
      const previousTime = index ? timeFor(series.points[index - 1]) : time;
      if (!Number.isFinite(value) || !Number.isFinite(time)) return;
      const x = Math.round(CHART_PADDING + (time - first) / (last - first) * (CHART_WIDTH - CHART_PADDING * 2));
      const y = Math.round(CHART_HEIGHT - CHART_PADDING - (value - min) / (max - min) * (CHART_HEIGHT - CHART_PADDING * 2));
      circles.push(`<circle cx="${x}" cy="${y}" r="2.5" fill="${strokes[metric]}"/>`);
      if (Number.isFinite(previousTime) && time - previousTime > CHART_GAP_MS) {
        if (segment.length > 1) segments.push(segment.join(" "));
        segment = [`${x},${y}`];
        return;
      }
      segment.push(`${x},${y}`);
    });
    if (segment.length > 1) segments.push(segment.join(" "));
    return [
      ...segments.map((points) => `<polyline points="${points}" fill="none" stroke="${strokes[metric]}" stroke-width="1.8"/>`),
      ...circles
    ];
  }));
  return `${chartSvgOpen(CHART_WIDTH, CHART_HEIGHT, t("chart.numericLabel"))}<line x1="${CHART_PADDING}" y1="${CHART_HEIGHT - CHART_PADDING}" x2="${CHART_WIDTH - CHART_PADDING}" y2="${CHART_HEIGHT - CHART_PADDING}" stroke="#dce2d9"/>${marks.join("")}</svg>`;
}

// El histórico encoge el SVG al ancho del panel: su lienzo es estrecho para que los estados no bajen de 12 px en pantalla.
// Los puntos son más pequeños ahí para que no tapen los huecos.
const PANEL_TRAFFIC_LAYOUT = Object.freeze({ width: 320, left: 118, right: 8, labelSize: 16, pointRadius: 1.5 });
const IMAGE_TRAFFIC_LAYOUT = Object.freeze({ width: CHART_WIDTH, left: 92, right: 18, labelSize: 12, pointRadius: 2.5 });

function renderCategoricalChart(history, t, { width, left, right, labelSize, pointRadius }) {
  const lanes = ["fluido", "denso", "congestionado", "cortado"];
  const dates = history.series.flatMap((series) => series.points.map((point) => Date.parse(point.publishedAt ?? ""))).filter(Number.isFinite);
  if (!dates.length) return `<div class="history-empty">${escapeXml(t("chart.undated"))}</div>`;
  const first = Math.min(...dates);
  const last = Math.max(...dates) === first ? first + 1 : Math.max(...dates);
  const yFor = (state) => {
    const lane = lanes.indexOf(state);
    return lane < 0 ? null : 18 + lane * 31;
  };
  const marks = history.series.flatMap((series) => {
    const segments = [];
    let segment = [];
    const circles = [];
    series.points.forEach((point, index) => {
      const y = yFor(point.value);
      const time = Date.parse(point.publishedAt ?? "");
      const previousTime = index ? Date.parse(series.points[index - 1].publishedAt ?? "") : time;
      if (y === null || !Number.isFinite(time)) return;
      const x = Math.round(left + (time - first) / (last - first) * (width - left - right));
      circles.push(`<circle cx="${x}" cy="${y}" r="${pointRadius}" fill="#c2452d"/>`);
      if (Number.isFinite(previousTime) && time - previousTime > CHART_GAP_MS) {
        if (segment.length > 1) segments.push(segment.join(" "));
        segment = [`${x},${y}`];
        return;
      }
      segment.push(`${x},${y}`);
    });
    if (segment.length > 1) segments.push(segment.join(" "));
    return [
      ...segments.map((points) => `<polyline points="${points}" fill="none" stroke="#c2452d" stroke-width="1.8"/>`),
      ...circles
    ];
  });
  const labels = lanes.map((lane, index) => `<text x="4" y="${22 + index * 31}" font-size="${labelSize}">${escapeXml(t(`traffic.${lane}`))}</text>`).join("");
  const guides = lanes.map((_, index) => `<line x1="${left}" y1="${18 + index * 31}" x2="${width - right}" y2="${18 + index * 31}" stroke="#dce2d9"/>`).join("");
  return `${chartSvgOpen(width, CHART_HEIGHT, t("chart.trafficLabel"))}${labels}${guides}${marks.join("")}</svg>`;
}

function renderWorksTimeline(history, t) {
  const left = 24;
  const right = 24;
  const axisY = 36;
  const events = history.series.flatMap((series) => series.points.flatMap((point) => {
    const time = Date.parse(point.publishedAt ?? "");
    if (!Number.isFinite(time)) return [];
    return [{ time, label: series.label, value: point.value, publishedAt: point.publishedAt }];
  })).sort((leftEvent, rightEvent) => leftEvent.time - rightEvent.time);
  if (!events.length) return `<div class="history-empty">${escapeXml(t("chart.undated"))}</div>`;
  const first = events[0].time;
  const last = events.at(-1).time === first ? first + 1 : events.at(-1).time;
  const circles = events.map((event) => {
    const x = Math.round(left + (event.time - first) / (last - first) * (CHART_WIDTH - left - right));
    return `<circle cx="${x}" cy="${axisY}" r="4" fill="#73934d"/>`;
  });
  const captionLines = events.flatMap((event) => wrapChartText(
    t("chart.worksEvent", { label: event.label, published: event.publishedAt, value: event.value ?? t("history.workChange") }),
    IMAGE_CONTENT_WIDTH - left,
    WORKS_CAPTION_SIZE
  ));
  const captions = captionLines.map((line, index) => `<text x="${left}" y="${70 + index * 18}" font-size="${WORKS_CAPTION_SIZE}">${escapeXml(line)}</text>`);
  const height = 78 + captionLines.length * 18;
  return `${chartSvgOpen(IMAGE_CONTENT_WIDTH, height, t("chart.worksLabel"))}<line x1="${left}" y1="${axisY}" x2="${CHART_WIDTH - right}" y2="${axisY}" stroke="#dce2d9"/>${circles.join("")}${captions.join("")}</svg>`;
}

// El gráfico de una Capa; el de tráfico, con las medidas del sitio donde se muestra.
function renderChart(history, t, trafficLayout) {
  if (history.layer === "works") return renderWorksTimeline(history, t);
  if (!history.series.length) return "";
  if (history.layer === "traffic") return renderCategoricalChart(history, t, trafficLayout);
  return renderNumericChart(history, t);
}

// El gráfico del histórico, con sus textos en el idioma dado (castellano si no se indica).
// Las obras no tienen gráfico ahí: el panel las muestra como una lista de cambios.
export function renderHistoryChart(history, language = "es") {
  if (!history?.series?.length || history.layer === "works") return "";
  return renderChart(history, chartTranslator(language), PANEL_TRAFFIC_LAYOUT);
}

export function buildChartImage({ barrio, layer, history, element = null, elementLabel = null, from = null, to = null, language = "es" } = {}) {
  if (!CHART_LAYERS.includes(layer)) throw new Error("Unknown layer");
  const t = chartTranslator(language);
  const filtered = filterChartHistory(history ?? { series: [] }, { barrio, element, from, to });
  const plot = renderChart({ ...filtered, layer }, t, IMAGE_TRAFFIC_LAYOUT);
  const chart = plot.startsWith("<svg") ? plot : "";
  const plotNote = plot.startsWith("<div") ? unescapeXml(plot.replace(/<[^>]+>/g, "")) : "";
  const chartHeight = Number(chart.match(/ height="(\d+)"/)?.[1] ?? 0);
  const lines = [
    `BCN Pulse · ${barrio?.name ?? t("chart.barrioMissing")}`,
    t("chart.layer", { name: t(`chip.${layer}`) }),
    t("chart.element", { name: elementLabel || element || t("export.allElements") }),
    t("chart.period", { from: from ?? t("chart.periodStart"), to: to ?? t("chart.periodEnd") }),
    t("chart.unitsLine", { units: chartUnits(layer, filtered, t) }),
    t("chart.provenance", { source: filtered.provenance?.source ?? t("chart.sourceMissing"), published: filtered.provenance?.publishedAt ?? t("chart.publishedMissing") }),
    ...(filtered.provenance?.limitations?.length ? [describeLimitations(filtered.provenance.limitations, language)] : []),
    ...(filtered.gaps?.length ? [t("history.gaps", { count: filtered.gaps.length })] : []),
    ...filtered.series.flatMap((series) => series.points.flatMap((point) => {
      if (layer !== "air" || Number.isFinite(chartNumber(point.value))) return [];
      return [t("chart.airPoint", { label: translateDataText(series.label, language), value: point.value === null || point.value === undefined ? t("chart.noCategory") : describeAirCategory(point.value, language).text, published: point.publishedAt ?? t("chart.noPublishedTime") })];
    })),
    ...(filtered.series.some((series) => series.points.some((point) => !point.publishedAt)) ? [t("chart.undatedPoints")] : []),
    ...(layer === "bicing" ? [t("chart.bicingLegend")] : []),
    ...(plotNote ? [plotNote] : []),
    ...filtered.series.flatMap((series) => layer === "bicing"
      ? series.points.map((point) => {
        const value = point.value ?? {};
        const number = (raw) => Number.isFinite(chartNumber(raw)) ? raw : "—";
        const counts = t("history.bicingValue", { mechanical: number(value.mechanicalBikes), electric: number(value.electricBikes), docks: number(value.docksAvailable) });
        return `${series.label}: ${counts} · ${point.publishedAt ?? t("chart.noPublishedTime")}`;
      })
      : [translateDataText(series.label, language)]),
    ...(!filtered.hasHistory ? [element ? t("chart.elementEmpty") : t("history.layerEmpty")] : [])
  ];
  const textLines = lines.flatMap((line) => wrapChartText(line, IMAGE_CONTENT_WIDTH, IMAGE_FONT_SIZE));
  const text = textLines.map((line, index) => `<text x="${IMAGE_MARGIN}" y="${32 + index * 20}">${escapeXml(line)}</text>`).join("");
  const height = 56 + textLines.length * 20 + chartHeight;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${IMAGE_WIDTH}" height="${height}" viewBox="0 0 ${IMAGE_WIDTH} ${height}" role="img" aria-label="${escapeXml(t("export.preview"))}"><rect width="100%" height="100%" fill="#f7f8f3"/><g ${IMAGE_TEXT_ATTRIBUTES} font-size="${IMAGE_FONT_SIZE}">${text}</g><g transform="translate(${IMAGE_MARGIN}, ${40 + textLines.length * 20})" ${IMAGE_TEXT_ATTRIBUTES}>${chart}</g></svg>`;
}
