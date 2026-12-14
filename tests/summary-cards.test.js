import test from "node:test";
import assert from "node:assert/strict";
import { DATA_STATUS, createNeighborhoodSummary } from "../src/domain.js";
import { describeSummaryCard } from "../src/summary-cards.js";

// Barrio sintético: un cuadrado alrededor de (2.1, 41.1).
const barrio = { id: "b-1", name: "Barrio Centro", district: "Distrito", geometry: { type: "Polygon", coordinates: [[[2, 41], [2.2, 41], [2.2, 41.2], [2, 41.2], [2, 41]]] } };
const none = { status: DATA_STATUS.AVAILABLE, observations: [], publishedAt: "2026-01-02T10:00:00Z", source: "https://fuente.example" };

function summaryWith(layers) {
  return createNeighborhoodSummary({ barrio, bicing: none, air: none, traffic: none, works: none, ...layers });
}

test("la tarjeta de Bicing rotula sus sumas como agregado y lista cada estación con su Procedencia", () => {
  const summary = summaryWith({
    bicing: {
      status: DATA_STATUS.AVAILABLE,
      publishedAt: "2026-01-02T10:00:00Z",
      source: "https://bicing.example/gbfs",
      observations: [
        { stationId: "1", name: "Una", longitude: 2.1, latitude: 41.1, mechanicalBikes: 3, electricBikes: 2, docksAvailable: 4 },
        { stationId: "2", name: "Dos", longitude: 2.15, latitude: 41.1, mechanicalBikes: 1, electricBikes: 0, docksAvailable: 6 }
      ]
    }
  });

  const card = describeSummaryCard(summary, "bicing", { active: true, language: "es" });

  assert.equal(card.status.id, "updated");
  assert.equal(card.status.text, "Actualizado");
  assert.ok(card.status.icon);
  assert.match(card.main, /6 bicicletas/);
  assert.match(card.main, /10 anclajes libres/);
  assert.match(card.aggregate, /agregado/i);
  assert.match(card.aggregate, /2 estaciones/);
  assert.deepEqual(card.items.map((item) => item.name), ["Una", "Dos"]);
  assert.match(card.items[0].meta, /3 mecánicas · 2 eléctricas · 4 anclajes libres/);
  assert.match(card.provenance, /https:\/\/bicing\.example\/gbfs/);
  // 10:00 UTC publicada por la fuente es las 11:00 en Barcelona (CET).
  assert.match(card.provenance, /11:00/);
});

// Fuera del barrio, 0,135° al norte del punto medio de su contorno (2.08, 41.08): 15,0 km por haversine.
const farStation = { stationId: "X", name: "Estació Lluny", longitude: 2.08, latitude: 41.215, category: "bona" };
const airWithFarStation = { status: DATA_STATUS.AVAILABLE, publishedAt: "2026-01-02T10:00:00Z", source: "https://aire.example", observations: [farStation] };

test("sin estación en el barrio, el aire muestra la estación de referencia con su distancia y nunca como medición", () => {
  const card = describeSummaryCard(summaryWith({ air: airWithFarStation }), "air", { active: true, language: "es" });

  assert.match(card.main, /sin estación/i);
  assert.match(card.note, /zona de referencia/i);
  assert.match(card.note, /Estació Lluny/);
  assert.match(card.note, /15,0 km/);
  assert.match(card.note, /no es una medición del barrio/i);
  assert.doesNotMatch(`${card.main} ${card.note}`, /activa/i);
  assert.equal(card.items.length, 1);
  assert.match(card.items[0].meta, /zona de referencia/i);
});

test("con una estación en el barrio, el aire muestra su categoría publicada como valor principal", () => {
  const air = { ...airWithFarStation, observations: [{ stationId: "D", name: "Dins", longitude: 2.1, latitude: 41.1, category: "regular" }] };
  const card = describeSummaryCard(summaryWith({ air }), "air", { language: "es" });

  assert.match(card.main, /Regular/);
  assert.equal(card.note, null);
  assert.deepEqual(card.items.map((item) => item.name), ["Dins"]);
  assert.doesNotMatch(card.items[0].meta, /referencia/i);
});

test("con varias estaciones en el barrio, el aire no resume una categoría común: cuenta estaciones y lista cada una", () => {
  const air = { ...airWithFarStation, observations: [
    { stationId: "D1", name: "Dins 1", longitude: 2.1, latitude: 41.1, category: "bona" },
    { stationId: "D2", name: "Dins 2", longitude: 2.12, latitude: 41.1, category: "desfavorable" }
  ] };
  const card = describeSummaryCard(summaryWith({ air }), "air", { language: "es" });

  assert.match(card.main, /2 estaciones/);
  assert.doesNotMatch(card.main, /Buena|Desfavorable/i);
  assert.match(card.items[1].meta, /Desfavorable/);
});

const line = { type: "LineString", coordinates: [[2.1, 41.1], [2.11, 41.11]] };

test("la tarjeta de tráfico rotula el recuento de Tramos por estado como agregado y lista cada Tramo", () => {
  const traffic = { status: DATA_STATUS.AVAILABLE, publishedAt: "2026-01-02T10:00:00Z", source: "https://transit.example", observations: [
    { tramoId: "T1", name: "Diagonal", state: "denso", geometry: line },
    { tramoId: "T2", name: "Balmes", state: "denso", geometry: line },
    { tramoId: "T3", name: "Aragó", state: "cortado", geometry: line }
  ] };
  const card = describeSummaryCard(summaryWith({ traffic }), "traffic", { language: "es" });

  assert.match(card.main, /3 Tramos/);
  assert.match(card.aggregate, /agregado/i);
  assert.match(card.aggregate, /2 Denso/);
  assert.match(card.aggregate, /1 Cortado/);
  assert.doesNotMatch(card.aggregate, /Fluido/);
  assert.deepEqual(card.items.map((item) => [item.name, item.meta]), [["Diagonal", "Denso"], ["Balmes", "Denso"], ["Aragó", "Cortado"]]);
});

test("la tarjeta de obras lista cada obra con fechas y afectación publicadas y marca las Obras nuevas", () => {
  const works = { status: DATA_STATUS.AVAILABLE, publishedAt: "2026-01-02T10:00:00Z", source: "https://obres.example", observations: [
    { officialId: "O1", location: "C/ Major 1", description: "Renovació de voreres", startDate: "2026-01-01", endDate: "2026-03-01", impacts: ["acera"], isNew: true, longitude: 2.1, latitude: 41.1 },
    { officialId: "O2", location: null, description: null, startDate: null, endDate: null, impacts: [], isNew: false, longitude: 2.1, latitude: 41.1 }
  ] };
  const card = describeSummaryCard(summaryWith({ works }), "works", { language: "es" });

  assert.match(card.main, /2 obras/);
  assert.equal(card.items[0].name, "C/ Major 1");
  assert.match(card.items[0].meta, /Obra nueva/);
  assert.match(card.items[0].meta, /Renovació de voreres/);
  assert.match(card.items[0].meta, /2026-01-01/);
  assert.match(card.items[0].meta, /acera/);
  assert.match(card.items[1].name, /no publicada/i);
  assert.doesNotMatch(card.items[1].meta, /Obra nueva/);
});

test("una Capa no disponible lo dice con icono y texto y no muestra sumas a cero como si fueran datos", () => {
  const unavailable = { status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null, source: null };
  for (const layer of ["bicing", "air", "traffic", "works"]) {
    const card = describeSummaryCard(summaryWith({ [layer]: unavailable }), layer, { language: "es" });
    assert.equal(card.status.id, "unavailable");
    assert.equal(card.status.text, "No disponible");
    assert.ok(card.status.icon);
    assert.equal(card.aggregate, null);
    assert.deepEqual(card.items, []);
    assert.doesNotMatch(`${card.main}`, /\b0\b/);
    assert.match(card.provenance, /hora no disponible/);
  }
});

test("una Capa disponible sin elementos en el barrio lo dice sin rotular agregados", () => {
  const card = describeSummaryCard(summaryWith({}), "bicing", { language: "es" });
  assert.equal(card.status.id, "updated");
  assert.match(card.main, /ninguna estación/i);
  assert.equal(card.aggregate, null);
  assert.deepEqual(card.items, []);
});

test("un dato desactualizado se avisa como tal y, sin elementos, dice que la fuente no los confirma", () => {
  const stale = { status: DATA_STATUS.STALE, observations: [], publishedAt: "2026-01-01T10:00:00Z", source: "https://obres.example" };
  const card = describeSummaryCard(summaryWith({ works: stale }), "works", { language: "es" });
  assert.equal(card.status.id, "stale");
  assert.equal(card.status.text, "Desactualizado");
  assert.match(card.note, /no confirma/);
});

test("mientras llegan los datos de una Capa, la tarjeta dice que está cargando y no que no hay datos", () => {
  const card = describeSummaryCard(summaryWith({ bicing: null }), "bicing", { loading: true, language: "es" });
  assert.equal(card.status.id, "loading");
  assert.equal(card.main, null);
  assert.deepEqual(card.items, []);
  // Aún no hay respuesta de la fuente: no se afirma que no publique fuente ni hora.
  assert.equal(card.provenance, null);
});

test("solo las tarjetas de Capas inactivas ofrecen mostrarlas en el mapa", () => {
  const summary = summaryWith({ air: airWithFarStation });
  assert.equal(describeSummaryCard(summary, "air", { active: false, language: "es" }).showOnMap, true);
  assert.equal(describeSummaryCard(summary, "air", { active: true, language: "es" }).showOnMap, false);
});

test("la tarjeta de una Capa se escribe en catalán cuando ese es el idioma", () => {
  const card = describeSummaryCard(summaryWith({ air: airWithFarStation }), "air", { language: "ca" });
  assert.equal(card.title, "Qualitat de l'aire");
  assert.match(card.note, /Zona de referència/);
  assert.match(card.note, /15,0 km/);
});

test("la Procedencia de la tarjeta incluye las limitaciones publicadas de sus elementos, sin repetirlas", () => {
  const air = { ...airWithFarStation, observations: [
    { stationId: "D1", name: "Dins 1", longitude: 2.1, latitude: 41.1, category: "bona", limitations: ["Categoría calculada por BCN Pulse"] },
    { stationId: "D2", name: "Dins 2", longitude: 2.12, latitude: 41.1, category: "bona", limitations: ["Categoría calculada por BCN Pulse"] }
  ] };
  const card = describeSummaryCard(summaryWith({ air }), "air", { language: "es" });
  assert.equal(card.provenance.match(/Categoría calculada por BCN Pulse/g)?.length, 1);
  assert.match(card.provenance, /Limitaciones/);
  assert.doesNotMatch(describeSummaryCard(summaryWith({}), "bicing", { language: "es" }).provenance, /Limitaciones/);
});

test("un barrio cuyos Tramos no traen dato no dice que no haya Tramos publicados", () => {
  const traffic = { status: DATA_STATUS.AVAILABLE, publishedAt: "2026-01-02T10:00:00Z", source: "https://transit.example", observations: [] };

  assert.equal(describeSummaryCard(summaryWith({ traffic }), "traffic", { language: "es" }).main, "Ningún Tramo con estado publicado en el barrio");
  assert.equal(describeSummaryCard(summaryWith({ traffic }), "traffic", { language: "ca" }).main, "Cap Tram amb estat publicat al barri");
});
