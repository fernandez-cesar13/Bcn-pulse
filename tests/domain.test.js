import test from "node:test";
import assert from "node:assert/strict";
import { barrios } from "../src/fixtures/barrios.js";
import { createPublicDataSeam, createSelectionStore, DATA_STATUS, describeDataStatus, createAirQualityLayerResult, createBicingLayerResult, normalizeAirQualityFeed, normalizeBicingFeeds, filterAirObservationsByBarrio, filterWorksObservationsByBarrio, filterBicingObservationsByBarrio, createTrafficLayerResult, normalizeTrafficFeed, filterTrafficObservationsByBarrio, TRAFFIC_STATES, normalizeWorksFeed, createWorksTracker, WORKS_IMPACTS, WORKS_STALE_AFTER_MS, createNeighborhoodSummary, createHistoricalStore, queryHistorical, buildNeighborhoodHistory, buildLayerCsv } from "../src/domain.js";

test("expone exactamente los 73 barrios con geometría oficial versionada", () => {
  assert.equal(barrios.length, 73);
  assert.ok(barrios.every((barrio) => barrio.id && barrio.name && barrio.geometryVersion && barrio.geometry && barrio.geometrySource));
});

test("los códigos de barrio siguen el formato bcn-DD-BB", () => {
  assert.equal(barrios[0].id, "bcn-01-01");
  assert.ok(barrios.every((barrio) => /^bcn-\d{2}-\d{2}$/.test(barrio.id)));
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
    data: { stations: [{ station_id: "1", vehicle_types_available: [
      { vehicle_type_id: "ICONIC", count: 2 },
      { vehicle_type_id: "FIT", count: 1 },
      { vehicle_type_id: "BOOST", count: 1 },
      { vehicle_type_id: "EFIT", count: 1 }
    ], num_docks_available: 7, last_reported: 1767340740 }] }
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

test("calidad del aire conserva el índice y la categoría oficiales y marca una lectura de más de tres horas", () => {
  const result = createAirQualityLayerResult({
    source: "fuente oficial",
    publishedAt: "2026-01-02T06:59:00Z",
    observations: [{ stationId: "A1", category: "mala", index: 120, values: { NO2: { value: 80, unit: "µg/m³" } } }]
  }, Date.parse("2026-01-02T10:00:00Z"));

  assert.equal(result.status, DATA_STATUS.STALE);
  assert.equal(result.observations[0].category, "mala");
  assert.equal(result.observations[0].index, 120);
  assert.equal(result.source, "fuente oficial");
});

test("la normalización del aire no inventa categoría si la fuente no la publica", () => {
  const result = normalizeAirQualityFeed({
    publishedAt: "2026-01-02T10:00:00Z",
    data: [{ station_id: "A1", name: "Estación Norte", lat: 41.4, lon: 2.1, value: 14 }]
  }, Date.parse("2026-01-02T10:00:00Z"));

  assert.equal(result.observations[0].category, null);
  assert.equal(result.observations[0].index, null);
});

test("si el barrio no tiene estación, devuelve una única estación cercana con distancia y referencia explícitas", () => {
  const result = filterAirObservationsByBarrio({
    status: DATA_STATUS.AVAILABLE,
    observations: [
      { stationId: "near", latitude: 41.01, longitude: 2.01 },
      { stationId: "far", latitude: 41.2, longitude: 2.2 }
    ]
  }, {
    geometry: { type: "Polygon", coordinates: [[[2, 41], [2, 41.001], [2.001, 41.001], [2.001, 41], [2, 41]]] }
  });

  assert.equal(result.observations.length, 1);
  assert.equal(result.observations[0].stationId, "near");
  assert.equal(result.observations[0].isReference, true);
  assert.ok(result.observations[0].distanceKm > 0);
});

test("tráfico conserva estados categóricos y marca tramos de más de quince minutos", () => {
  const result = createTrafficLayerResult({
    source: "fuente oficial de tráfico",
    publishedAt: "2026-01-02T09:44:00Z",
    observations: [
      { tramoId: "t-1", name: "Gran Via", state: "congestionado", score: 99 }
    ]
  }, Date.parse("2026-01-02T10:00:00Z"));

  assert.equal(result.status, DATA_STATUS.STALE);
  assert.deepEqual(result.observations[0], { tramoId: "t-1", name: "Gran Via", state: "congestionado", score: 99 });
  assert.equal(result.source, "fuente oficial de tráfico");
  assert.deepEqual(TRAFFIC_STATES, ["fluido", "denso", "congestionado", "cortado"]);
});

test("normaliza tráfico sin inventar estados y filtra tramos por barrio", () => {
  const result = normalizeTrafficFeed({
    published_at: "2026-01-02T10:00:00Z",
    data: [
      { id: "inside", name: "Tramo interior", estado: "fluido", geometry: { type: "LineString", coordinates: [[2, 41], [2.1, 41.1]] } },
      { id: "crossing", name: "Tramo transversal", estado: "denso", geometry: { type: "LineString", coordinates: [[1.9, 41.1], [2.3, 41.1]] } },
      { id: "unknown", name: "Sin estado", estado: "desconocido", geometry: { type: "LineString", coordinates: [[2, 41], [2.1, 41.1]] } },
      { id: "outside", name: "Tramo exterior", estado: "cortado", geometry: { type: "LineString", coordinates: [[2.3, 41.3], [2.4, 41.4]] } }
    ]
  }, Date.parse("2026-01-02T10:00:00Z"));

  assert.deepEqual(result.observations.map(({ tramoId, state }) => ({ tramoId, state })), [
    { tramoId: "inside", state: "fluido" },
    { tramoId: "crossing", state: "denso" },
    { tramoId: "outside", state: "cortado" }
  ]);
  const selected = filterTrafficObservationsByBarrio(result, {
    geometry: { type: "Polygon", coordinates: [[[2, 41], [2.2, 41], [2.2, 41.2], [2, 41.2], [2, 41]]] }
  });
  assert.deepEqual(selected.observations.map(({ tramoId }) => tramoId), ["inside", "crossing"]);
});

test("fallo de tráfico sin observación previa devuelve no disponible", () => {
  assert.deepEqual(createTrafficLayerResult(null), {
    status: DATA_STATUS.UNAVAILABLE,
    observations: [],
    publishedAt: null,
    source: null
  });
});

test("normaliza obras sin adivinar campos ausentes y conserva procedencia", () => {
  const result = normalizeWorksFeed({
    source: "fuente oficial de obras",
    published_at: "2026-01-02T10:00:00Z",
    data: [{
      id: "obra-1",
      direccion: "Carrer de Mallorca, 100",
      descripcion: "Reparación de pavimento",
      fecha_inicio: "2026-01-03",
      afectacion: "calzada"
    }]
  }, Date.parse("2026-01-02T10:00:00Z"));

  assert.equal(result.status, DATA_STATUS.AVAILABLE);
  assert.deepEqual(result.observations[0], {
    officialId: "obra-1",
    location: "Carrer de Mallorca, 100",
    title: null,
    description: "Reparación de pavimento",
    url: null,
    barrioIds: [],
    startDate: "2026-01-03",
    endDate: null,
    impacts: ["calzada"],
    latitude: null,
    longitude: null,
    observedAt: null,
    publishedAt: null,
    isNew: false,
    limitations: ["hora publicada no disponible", "fecha de fin no publicada"]
  });
  assert.equal(result.source, "fuente oficial de obras");
  assert.deepEqual(WORKS_IMPACTS, ["calzada", "acera", "ambas"]);
});

test("una obra nueva depende del ID oficial, no de su presencia consecutiva", () => {
  const tracker = createWorksTracker();
  normalizeWorksFeed({ publishedAt: "2026-01-02T09:00:00Z", data: [{ id: "obra-0" }] }, Date.parse("2026-01-02T09:00:00Z"), tracker);
  const first = normalizeWorksFeed({ publishedAt: "2026-01-02T10:00:00Z", data: [{ id: "obra-1" }] }, Date.parse("2026-01-02T10:00:00Z"), tracker);
  const absent = normalizeWorksFeed({ publishedAt: "2026-01-02T11:00:00Z", data: [] }, Date.parse("2026-01-02T11:00:00Z"), tracker);
  const again = normalizeWorksFeed({ publishedAt: "2026-01-02T12:00:00Z", data: [{ id: "obra-1" }] }, Date.parse("2026-01-02T12:00:00Z"), tracker);

  assert.equal(first.observations[0].isNew, true);
  assert.equal(absent.observations.length, 0);
  assert.equal(again.observations[0].isNew, false);
});

test("en la primera carga de una fuente ninguna obra es nueva; después sí, y otra fuente empieza de cero", () => {
  const tracker = createWorksTracker();
  const news = (source, ...ids) => normalizeWorksFeed({ source, data: ids.map((id) => ({ id })) }, 0, tracker)
    .observations.filter(({ isNew }) => isNew).map(({ officialId }) => officialId);

  assert.deepEqual(news("https://a.example", "a-1", "a-2"), []);
  assert.deepEqual(news("https://a.example", "a-1", "a-2", "a-3"), ["a-3"]);
  assert.deepEqual(news("https://b.example", "b-1"), []);
  assert.deepEqual(news("https://a.example", "a-4"), ["a-4"]);
});

test("una obra es de los Barrios que publica la fuente y del que contiene su posición; sin ninguno de los dos, de ninguno", () => {
  const [raval, gotic, barceloneta] = barrios;
  const worksIn = (barrio, row) => filterWorksObservationsByBarrio(normalizeWorksFeed({ data: [{ id: "obra-1", ...row }] }), barrio).observations.length;
  const inRaval = { lon: 2.1695, lat: 41.3800 };

  assert.equal(worksIn(raval, inRaval), 1);
  assert.equal(worksIn(gotic, inRaval), 0);
  assert.equal(worksIn(gotic, { ...inRaval, barrioIds: [gotic.id] }), 1);
  assert.equal(worksIn(raval, { ...inRaval, barrioIds: [gotic.id] }), 1);
  assert.equal(worksIn(barceloneta, { ...inRaval, barrioIds: [gotic.id] }), 0);
  assert.equal(worksIn(gotic, { barrioIds: [gotic.id] }), 1);
  assert.equal(barrios.reduce((total, barrio) => total + worksIn(barrio, {}), 0), 0);
});

test("el enlace oficial de una obra solo se conserva si es una dirección web", () => {
  const urlOf = (url) => normalizeWorksFeed({ data: [{ id: "obra-1", url }] }).observations[0].url;

  assert.equal(urlOf("http://w20.bcn.cat/fitxa?id=1"), "http://w20.bcn.cat/fitxa?id=1");
  assert.equal(urlOf("javascript:alert(1)"), null);
});

test("una respuesta sin lista de obras es un fallo de la fuente, no una lista vacía", () => {
  assert.equal(normalizeWorksFeed({ error: "manteniment" }).status, DATA_STATUS.UNAVAILABLE);
});

test("si ninguna fila lleva identificador es un fallo de la fuente y no cuenta como su primera carga", () => {
  const tracker = createWorksTracker();

  assert.equal(normalizeWorksFeed({ data: [{ foo: 1 }] }, 0, tracker).status, DATA_STATUS.UNAVAILABLE);
  assert.equal(normalizeWorksFeed({ data: [{ id: "obra-1" }] }, 0, tracker).observations[0].isNew, false);
});

test("las obras de más de 24 horas siguen visibles como desactualizadas", () => {
  const result = normalizeWorksFeed({
    publishedAt: "2026-01-01T09:59:59Z",
    data: [{ id: "obra-1", afectacion: "acera y calzada" }]
  }, Date.parse("2026-01-02T10:00:00Z"));

  assert.equal(result.status, DATA_STATUS.STALE);
  assert.equal(WORKS_STALE_AFTER_MS, 24 * 60 * 60 * 1000);
  assert.deepEqual(result.observations[0].impacts, ["ambas"]);
});

test("una fuente correcta sin obras se distingue de una falta técnica", () => {
  const result = normalizeWorksFeed({ publishedAt: "2026-01-02T10:00:00Z", data: [] }, Date.parse("2026-01-02T10:00:00Z"));
  assert.equal(result.status, DATA_STATUS.AVAILABLE);
  assert.deepEqual(result.observations, []);
});

test("la exportación CSV describe la consulta, conserva unidades y procedencia, y excluye datos personales", () => {
  const csv = buildLayerCsv({
    barrio: { name: "Barrio Centro" },
    layer: "bicing",
    result: {
      status: DATA_STATUS.AVAILABLE,
      source: "https://fuente.example/bicing",
      publishedAt: "2026-01-02T10:00:00Z",
      observations: [{
        stationId: "s-1", name: "Estación 1", observedAt: "2026-01-02T09:59:00Z",
        mechanicalBikes: 4, electricBikes: 2, docksAvailable: 8,
        email: "private@example.com", subscription: "secret"
      }]
    }
  });

  assert.match(csv, /Barrio;Barrio Centro/);
  assert.match(csv, /Fuente canónica;https:\/\/fuente\.example\/bicing/);
  assert.match(csv, /Bicicletas mecánicas \(unidades\)/);
  assert.match(csv, /Estación 1/);
  assert.doesNotMatch(csv, /private@example\.com|secret|email|subscription/i);
});

test("el resumen agrega Bicing y distribuye los tramos de tráfico del barrio", () => {
  const summary = createNeighborhoodSummary({
    barrio: { id: "b-1", name: "Barrio Centro", district: "Distrito", geometry: { type: "Polygon", coordinates: [[[2, 41], [2.2, 41], [2.2, 41.2], [2, 41.2], [2, 41]]] } },
    bicing: {
      status: DATA_STATUS.AVAILABLE,
      publishedAt: "2026-01-02T10:00:00Z",
      observations: [
        { stationId: "1", name: "Una", longitude: 2.1, latitude: 41.1, mechanicalBikes: 3, electricBikes: 2, docksAvailable: 4 },
        { stationId: "2", name: "Dos", longitude: 2.15, latitude: 41.1, mechanicalBikes: 1, electricBikes: 0, docksAvailable: 6 }
      ]
    },
    air: { status: DATA_STATUS.AVAILABLE, observations: [], publishedAt: null },
    traffic: {
      status: DATA_STATUS.AVAILABLE,
      observations: [
        { state: "fluido", geometry: { type: "LineString", coordinates: [[2.1, 41.1], [2.11, 41.11]] } },
        { state: "denso", geometry: { type: "LineString", coordinates: [[2.1, 41.1], [2.11, 41.11]] } },
        { state: "denso", geometry: { type: "LineString", coordinates: [[2.1, 41.1], [2.11, 41.11]] } },
        { state: "cortado", geometry: { type: "LineString", coordinates: [[2.1, 41.1], [2.11, 41.11]] } }
      ],
      publishedAt: "2026-01-02T10:00:00Z"
    },
    works: { status: DATA_STATUS.AVAILABLE, observations: [], publishedAt: null }
  });

  assert.deepEqual({
    stationCount: summary.bicing.stationCount,
    mechanicalBikes: summary.bicing.mechanicalBikes,
    electricBikes: summary.bicing.electricBikes,
    bikes: summary.bicing.bikes,
    docksAvailable: summary.bicing.docksAvailable
  }, {
    stationCount: 2, mechanicalBikes: 4, electricBikes: 2, bikes: 6, docksAvailable: 10
  });
  assert.deepEqual(summary.traffic.byState, { fluido: 1, denso: 2, congestionado: 0, cortado: 1 });
  assert.equal(summary.traffic.total, 4);
  assert.equal(summary.air.state, "empty");
  assert.equal(summary.works.state, "empty");
});

test("el resumen diferencia datos no disponibles de una capa disponible sin elementos", () => {
  const summary = createNeighborhoodSummary({
    barrio: barrios[0],
    bicing: { status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null },
    air: { status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null },
    traffic: { status: DATA_STATUS.AVAILABLE, observations: [], publishedAt: "2026-01-02T10:00:00Z" },
    works: { status: DATA_STATUS.STALE, observations: [{ officialId: "obra", barrioIds: [barrios[0].id], latitude: null, longitude: null }], publishedAt: "2026-01-01T10:00:00Z" }
  });

  assert.equal(summary.bicing.state, "unavailable");
  assert.equal(summary.air.state, "unavailable");
  assert.equal(summary.traffic.state, "empty");
  assert.equal(summary.works.state, "stale");
  assert.equal(summary.works.items[0].officialId, "obra");
});

test("el histórico combina publicado y capturado sin duplicar la misma observación", () => {
  const history = createHistoricalStore();
  history.record("bicing", {
    source: "fuente oficial",
    publishedAt: "2026-01-02T10:00:00Z",
    observations: [{ stationId: "s-1", name: "Estación 1", mechanicalBikes: 4, electricBikes: 2, docksAvailable: 8, observedAt: "2026-01-02T10:00:00Z" }],
    history: [{ stationId: "s-1", name: "Estación 1", mechanicalBikes: 5, electricBikes: 1, docksAvailable: 7, observedAt: "2026-01-02T09:00:00Z" }]
  }, { capturedAt: "2026-01-02T10:01:00Z" });

  const result = queryHistorical(history, { layer: "bicing", barrioId: barrios[0].id });

  assert.deepEqual(result.observations.map(({ observedAt, origin }) => ({ observedAt, origin })), [
    { observedAt: "2026-01-02T09:00:00Z", origin: "published" },
    { observedAt: "2026-01-02T10:00:00Z", origin: "captured" }
  ]);
});

test("el histórico separa hora publicada, hora observada y captura interna", () => {
  const history = createHistoricalStore();
  history.record("traffic", {
    source: "fuente oficial",
    publishedAt: "2026-01-02T10:00:00Z",
    observations: [{ tramoId: "t-1", state: "fluido", observedAt: "2026-01-02T09:59:00Z" }]
  }, { capturedAt: "2026-01-02T10:01:00Z" });
  history.record("traffic", {
    source: "fuente oficial",
    observations: [{ tramoId: "t-1", state: "denso" }]
  }, { capturedAt: "2026-01-02T11:01:00Z" });

  const result = queryHistorical(history, { layer: "traffic" });
  assert.equal(result.publishedAt, "2026-01-02T10:00:00Z");
  assert.deepEqual(result.observations.map(({ publishedAt, observedAt, capturedAt }) => ({
    publishedAt, observedAt, capturedAt
  })), [
    { publishedAt: null, observedAt: "2026-01-02T09:59:00Z", capturedAt: "2026-01-02T10:01:00Z" },
    { publishedAt: null, observedAt: null, capturedAt: "2026-01-02T11:01:00Z" }
  ]);
});

test("solo conserva como publicada la hora que pertenece a la Observación", () => {
  const history = createHistoricalStore();
  history.record("traffic", {
    publishedAt: "2026-01-02T10:00:00Z",
    observations: [
      { tramoId: "feed-time", state: "fluido" },
      { tramoId: "observation-time", state: "denso", publishedAt: "2026-01-02T10:02:00Z" }
    ]
  }, { capturedAt: "2026-01-02T10:03:00Z" });

  const result = queryHistorical(history, { layer: "traffic" });
  assert.deepEqual(result.observations.map(({ tramoId, publishedAt }) => ({ tramoId, publishedAt })), [
    { tramoId: "feed-time", publishedAt: null },
    { tramoId: "observation-time", publishedAt: "2026-01-02T10:02:00Z" }
  ]);
});

test("las normalizaciones conservan el histórico publicado de la fuente", () => {
  const result = normalizeTrafficFeed({
    publishedAt: "2026-01-02T10:00:00Z",
    history: [{ id: "tramo-1", estado: "denso", observed_at: "2026-01-02T09:00:00Z" }],
    data: [{ id: "tramo-1", estado: "fluido", observed_at: "2026-01-02T10:00:00Z" }]
  }, Date.parse("2026-01-02T10:00:00Z"));

  const history = createHistoricalStore();
  history.record("traffic", result, { capturedAt: "2026-01-02T10:01:00Z" });
  const queried = queryHistorical(history, { layer: "traffic", barrioId: barrios[0].id });

  assert.deepEqual(queried.observations.map(({ tramoId, state, origin }) => ({ tramoId, state, origin })), [
    { tramoId: "tramo-1", state: "denso", origin: "published" },
    { tramoId: "tramo-1", state: "fluido", origin: "captured" }
  ]);
});

test("el histórico por Barrio identifica estaciones, tramos y obras y conserva huecos", () => {
  const barrio = { id: "b-1", name: "Barrio", geometry: { type: "Polygon", coordinates: [[[2, 41], [2.2, 41], [2.2, 41.2], [2, 41.2], [2, 41]]] } };
  const history = buildNeighborhoodHistory({
    barrio,
    layer: "traffic",
    result: {
      source: "fuente tráfico",
      observations: [
        { tramoId: "t-1", name: "Tramo 1", state: "fluido", observedAt: "2026-01-02T10:00:00Z", geometry: { type: "LineString", coordinates: [[2.1, 41.1], [2.11, 41.11]] } },
        { tramoId: "t-1", name: "Tramo 1", state: "congestionado", observedAt: "2026-01-02T12:00:00Z", geometry: { type: "LineString", coordinates: [[2.1, 41.1], [2.11, 41.11]] } }
      ]
    }
  });

  assert.deepEqual(history.series.map(({ identity, points }) => ({
    identity,
    points: points.map(({ observedAt, value }) => ({ observedAt, value }))
  })), [{
    identity: "t-1",
    points: [
      { observedAt: "2026-01-02T10:00:00Z", value: "fluido" },
      { observedAt: "2026-01-02T12:00:00Z", value: "congestionado" }
    ]
  }]);
  assert.equal(history.gaps.length, 1);
  assert.equal(history.gaps[0].from, "2026-01-02T10:00:00Z");
  assert.equal(history.gaps[0].to, "2026-01-02T12:00:00Z");
  assert.equal(history.provenance.source, "fuente tráfico");
});

test("los huecos del histórico usan la hora publicada cuando está disponible", () => {
  const barrio = { id: "b-1", name: "Barrio", geometry: { type: "Polygon", coordinates: [[[2, 41], [2.2, 41], [2.2, 41.2], [2, 41.2], [2, 41]]] } };
  const history = buildNeighborhoodHistory({
    barrio,
    layer: "traffic",
    result: {
      observations: [
        { tramoId: "t-1", state: "fluido", observedAt: "2026-01-02T10:59:00Z", publishedAt: "2026-01-02T10:00:00Z", geometry: { type: "LineString", coordinates: [[2.1, 41.1], [2.11, 41.11]] } },
        { tramoId: "t-1", state: "denso", observedAt: "2026-01-02T11:01:00Z", publishedAt: "2026-01-02T12:00:00Z", geometry: { type: "LineString", coordinates: [[2.1, 41.1], [2.11, 41.11]] } }
      ]
    }
  });
  assert.deepEqual(history.gaps[0], { identity: "t-1", from: "2026-01-02T10:00:00Z", to: "2026-01-02T12:00:00Z" });
});

test("el histórico no usa la captura como hora publicada y exporta ambas horas separadas", () => {
  const barrio = { name: "Barrio", geometry: { type: "Polygon", coordinates: [[[2, 41], [2.2, 41], [2.2, 41.2], [2, 41.2], [2, 41]]] } };
  const history = buildNeighborhoodHistory({
    barrio,
    layer: "traffic",
    result: {
      source: "fuente tráfico",
      observations: [{
        tramoId: "t-1", name: "Tramo 1", state: "fluido",
        capturedAt: "2026-01-02T10:01:00Z",
        geometry: { type: "LineString", coordinates: [[2.1, 41.1], [2.11, 41.11]] }
      }]
    }
  });
  assert.equal(history.series[0].points[0].publishedAt, null);
  assert.equal(history.series[0].points[0].capturedAt, "2026-01-02T10:01:00Z");
  const csv = buildLayerCsv({
    barrio,
    layer: "traffic",
    result: {
      observations: [{ tramoId: "t-1", state: "fluido", publishedAt: null, capturedAt: "2026-01-02T10:01:00Z" }]
    }
  });
  assert.match(csv, /Hora publicada[\s\S]*Hora de captura \(interna\)/);
  assert.match(csv, /t-1;;fluido;;;2026-01-02T10:01:00Z/);
});
