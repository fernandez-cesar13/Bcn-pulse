import test from "node:test";
import assert from "node:assert/strict";
import { barrios } from "../src/fixtures/barrios.js";
import { createPublicDataSeam, createSelectionStore, DATA_STATUS, describeDataStatus, createBicingLayerResult, normalizeBicingFeeds, filterBicingObservationsByBarrio } from "../src/domain.js";

test("expone exactamente los 73 barrios con geometría oficial versionada", () => {
  assert.equal(barrios.length, 73);
  assert.ok(barrios.every((barrio) => barrio.id && barrio.name && barrio.geometryVersion && barrio.geometry && barrio.geometrySource));
});

test("la selección se conserva localmente y rechaza barrios desconocidos", () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
  const store = createSelectionStore(storage);
  assert.equal(store.read(), null);
  store.write(barrios[0].id);
  assert.equal(store.read(), barrios[0].id);
  assert.throws(() => store.write("inventado"), /Unknown barrio/);
});

test("el seam consulta fixtures y conserva estados sin inventar observaciones", async () => {
  const seam = createPublicDataSeam({
    air: { status: DATA_STATUS.STALE, observations: [{ value: 42 }], publishedAt: "2026-01-01T10:00:00Z" }
  });
  assert.deepEqual(await seam.query({ barrioId: barrios[0].id, layer: "air" }), {
    status: DATA_STATUS.STALE, observations: [{ value: 42 }], publishedAt: "2026-01-01T10:00:00Z"
  });
  assert.deepEqual(await seam.query({ barrioId: barrios[0].id, layer: "traffic" }), {
    status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null
  });
  assert.equal(describeDataStatus({ status: DATA_STATUS.UNAVAILABLE }), "No disponible");
});

test("el seam conserva una ingesta para consultas posteriores", async () => {
  const seam = createPublicDataSeam();
  const payload = { status: DATA_STATUS.AVAILABLE, observations: [{ value: 12 }], publishedAt: "2026-01-02T10:00:00Z" };
  await seam.ingest("bicing", payload);
  assert.deepEqual(await seam.query({ barrioId: barrios[0].id, layer: "bicing" }), payload);
});

test("la capa Bicing conserva las tres disponibilidades y marca datos de más de diez minutos", () => {
  const result = createBicingLayerResult({
    publishedAt: "2026-01-02T09:49:00Z",
    source: "fuente oficial",
    observations: [{ stationId: "1", mechanicalBikes: 4, electricBikes: 2, docksAvailable: 8 }]
  }, Date.parse("2026-01-02T10:00:00Z"));

  assert.equal(result.status, DATA_STATUS.STALE);
  assert.deepEqual(result.observations[0], { stationId: "1", mechanicalBikes: 4, electricBikes: 2, docksAvailable: 8 });
  assert.equal(result.source, "fuente oficial");
});

test("un fallo sin observación previa devuelve no disponible sin sustituir valores", () => {
  assert.deepEqual(createBicingLayerResult(null, Date.parse("2026-01-02T10:00:00Z")), {
    status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null, source: null
  });
});

test("normaliza el estado GBFS oficial junto con la información de estaciones", () => {
  const result = normalizeBicingFeeds({
    data: { stations: [{ station_id: "1", name: "Plaça Catalunya", lat: 41.387, lon: 2.17 }] }
  }, {
    last_updated: 1767340740,
    data: { stations: [{ station_id: "1", num_bikes_available_types: { mechanical: 3, ebike: 2 }, num_docks_available: 7, last_reported: 1767340740 }] }
  }, 1767340740 * 1000);

  assert.equal(result.status, DATA_STATUS.AVAILABLE);
  assert.deepEqual(result.observations[0], {
    stationId: "1", name: "Plaça Catalunya", latitude: 41.387, longitude: 2.17,
    mechanicalBikes: 3, electricBikes: 2, docksAvailable: 7,
    observedAt: "2026-01-02T07:59:00.000Z"
  });
});

test("el resumen de barrio solo incluye estaciones dentro de su geometría", () => {
  const result = filterBicingObservationsByBarrio({
    status: DATA_STATUS.AVAILABLE,
    observations: [
      { stationId: "inside", longitude: 2.1, latitude: 41.1 },
      { stationId: "outside", longitude: 2.3, latitude: 41.3 }
    ]
  }, {
    geometry: { type: "Polygon", coordinates: [[[2, 41], [2.2, 41], [2.2, 41.2], [2, 41.2], [2, 41]]] }
  });

  assert.deepEqual(result.observations.map(({ stationId }) => stationId), ["inside"]);
});
