import { barrios } from "./fixtures/barrios.js";

export const DATA_STATUS = Object.freeze({
  AVAILABLE: "available",
  UNAVAILABLE: "unavailable",
  STALE: "stale"
});

export const BICING_REFRESH_INTERVAL_MS = 5 * 60 * 1000;
export const BICING_STALE_AFTER_MS = 10 * 60 * 1000;
export const BICING_CANONICAL_SOURCE = "https://barcelona.publicbikesystem.net/customer/gbfs/v2/en/";
export const AIR_STALE_AFTER_MS = 60 * 60 * 1000;
export const AIR_CANONICAL_SOURCE = "https://mediambient.gencat.cat/ca/05_ambits_dactuacio/atmosfera/qualitat_de_laire/";
export const TRAFFIC_STALE_AFTER_MS = 15 * 60 * 1000;
export const TRAFFIC_CANONICAL_SOURCE = "https://opendata-ajuntament.barcelona.cat/data/ca/dataset/itineraris";
export const TRAFFIC_STATES = Object.freeze(["fluido", "denso", "congestionado", "cortado"]);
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
      const captured = result.observations.map((observation) => ({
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

function historyIdentity(layer, observation) {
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

function sameObservation(layer, first, second) {
  return historyIdentity(layer, first.observation) === historyIdentity(layer, second.observation)
    && (observationTime(first) ?? first.capturedAt ?? null) === (observationTime(second) ?? second.capturedAt ?? null);
}

export function queryHistorical(store, { layer, barrioId = null, barrio = null } = {}) {
  if (!HISTORY_LAYERS.includes(layer)) throw new Error("Unknown layer");
  if (barrioId && !barrios.some((item) => item.id === barrioId)) throw new Error("Unknown barrio");
  const all = store.entries(layer);
  const unique = [];
  for (const entry of all) {
    if (unique.some((candidate) => sameObservation(layer, candidate, entry))) {
      const duplicate = unique.find((candidate) => sameObservation(layer, candidate, entry));
      if (duplicate.origin === "captured" && entry.origin === "published") unique[unique.indexOf(duplicate)] = entry;
      continue;
    }
    unique.push(entry);
  }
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
 * The official air-quality index and its thresholds belong to the publisher.
 * Deliberately do not derive a category from pollutant values here: a source
 * can change its index methodology without BCN Pulse silently changing it.
 */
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
  const latestTimestamp = publishedAt ?? payload.observations
    .map((observation) => observation.observedAt)
    .filter(Boolean)
    .sort()
    .at(-1);
  const age = latestTimestamp ? now - Date.parse(latestTimestamp) : Number.POSITIVE_INFINITY;

  return {
    ...payload,
    source: payload.source ?? AIR_CANONICAL_SOURCE,
    publishedAt,
    status: age > AIR_STALE_AFTER_MS ? DATA_STATUS.STALE : DATA_STATUS.AVAILABLE
  };
}

function firstValue(record, names) {
  return names.map((name) => record?.[name]).find((value) => value !== undefined && value !== null && value !== "");
}

export function normalizeAirQualityFeed(feed, now = Date.now()) {
  const rows = feed?.observations ?? feed?.data?.observations ?? feed?.data ?? [];
  const observations = (Array.isArray(rows) ? rows : []).flatMap((row) => {
    const latitude = Number(firstValue(row, ["latitude", "lat", "y"]));
    const longitude = Number(firstValue(row, ["longitude", "lon", "lng", "x"]));
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return [];

    const category = firstValue(row, ["category", "qualityCategory", "qualitat", "indexCategory"]);
    return [{
      stationId: String(firstValue(row, ["stationId", "station_id", "codi", "id"]) ?? ""),
      name: firstValue(row, ["name", "stationName", "nom", "estacio"]) ?? "Estación sin nombre",
      latitude,
      longitude,
      category: category ?? null,
      index: firstValue(row, ["index", "airQualityIndex", "ica", "valueIndex"]) ?? null,
      values: row.values ?? row.pollutants ?? {},
      observedAt: firstValue(row, ["observedAt", "observed_at", "timestamp", "data"]) ?? null
    }];
  });
  const publishedAt = feed?.publishedAt ?? feed?.published_at ?? feed?.updatedAt ?? null;
  return createAirQualityLayerResult({
    observations,
    history: feed?.history ?? feed?.historicalObservations ?? [],
    publishedAt,
    source: feed?.source ?? AIR_CANONICAL_SOURCE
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
      name: firstValue(row, ["name", "tramoName", "segmentName", "nom"]) ?? "Tramo sin nombre",
      state,
      geometry: row.geometry ?? (row.coordinates ? { type: "LineString", coordinates: row.coordinates } : null),
      observedAt: firstValue(row, ["observedAt", "observed_at", "timestamp", "data"]) ?? null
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
  return road && sidewalk ? ["ambas"] : road ? ["calzada"] : sidewalk ? ["acera"] : [];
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
    observation.publishedAt ? null : "hora publicada no disponible",
    observation.startDate ? null : "fecha de inicio no publicada",
    observation.endDate ? null : "fecha de fin no publicada"
  ].filter(Boolean);
  return [...new Set([...published, ...absences])];
}

function normalizeWorkObservation(row) {
  const officialId = firstValue(row, ["officialId", "official_id", "obraId", "obra_id", "id", "codi"]);
  if (officialId === undefined || officialId === null || officialId === "") return null;
  const impacts = normalizeWorkImpacts(firstValue(row, ["impacts", "impact", "afectacion", "afectació", "affectation"]));
  const observation = {
    officialId: String(officialId),
    location: firstValue(row, ["location", "address", "direccion", "adreca", "ubicacion", "ubicació"]) ?? null,
    description: firstValue(row, ["description", "descripcion", "descripcio", "descripció"]) ?? null,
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
 */
export function createWorksTracker(seenIds = new Set(), { persistence = null } = {}) {
  const observed = new Set(seenIds ?? []);
  for (const officialId of persistence?.load()?.officialIds ?? []) observed.add(officialId);
  const save = () => persistence?.save({ officialIds: [...observed] });
  return {
    mark(observations) {
      let changed = false;
      const marked = observations.map((observation) => {
        const isNew = !observed.has(observation.officialId);
        if (isNew) {
          observed.add(observation.officialId);
          changed = true;
        }
        return { ...observation, isNew };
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
  const rows = feed?.observations ?? feed?.data?.observations ?? feed?.data ?? [];
  const observations = (Array.isArray(rows) ? rows : []).flatMap((row) => {
    const observation = normalizeWorkObservation(row);
    return observation ? [observation] : [];
  });
  const history = publishedWorkHistory(feed);
  const marked = tracker.mark(observations);
  tracker.mark(history);
  return createWorksLayerResult({
    observations: marked,
    history,
    publishedAt: feed?.publishedAt ?? feed?.published_at ?? feed?.updatedAt ?? null,
    source: feed?.source ?? WORKS_CANONICAL_SOURCE
  }, now);
}

export function filterWorksObservationsByBarrio(result, barrio) {
  if (!barrio?.geometry) return { ...result, observations: [] };
  return {
    ...result,
    observations: (result?.observations ?? []).filter(({ longitude, latitude }) =>
      longitude === null || latitude === null || pointInBarrio([longitude, latitude], barrio))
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
    ["description", "Descripción"],
    ["startDate", "Fecha de inicio"],
    ["endDate", "Fecha de fin"],
    ["impacts", "Afectación"],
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
