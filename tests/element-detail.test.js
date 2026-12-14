import test from "node:test";
import assert from "node:assert/strict";
import { DATA_STATUS, buildNeighborhoodHistory, historyIdentity } from "../src/domain.js";
import { barrioOfElement, describeElementDetail, filterElementHistory } from "../src/element-detail.js";

// Barrio sintético: un cuadrado alrededor de (2.1, 41.1).
const barrio = { id: "b-1", name: "Barrio Centro", district: "Distrito", geometry: { type: "Polygon", coordinates: [[[2, 41], [2.2, 41], [2.2, 41.2], [2, 41.2], [2, 41]]] } };

const station = (stationId, name, publishedAt, mechanicalBikes) => ({
  stationId, name, longitude: 2.1, latitude: 41.1, mechanicalBikes, electricBikes: 0, docksAvailable: 5, publishedAt
});

const bicingHistory = buildNeighborhoodHistory({
  barrio,
  layer: "bicing",
  result: {
    status: DATA_STATUS.AVAILABLE,
    source: "https://bicing.example/gbfs",
    publishedAt: "2026-01-02T12:00:00Z",
    observations: [
      station("1", "Una", "2026-01-02T10:00:00Z", 3),
      station("1", "Una", "2026-01-02T10:30:00Z", 4),
      station("2", "Dos", "2026-01-02T10:00:00Z", 7),
      // Hueco de más de una hora en la estación 2.
      station("2", "Dos", "2026-01-02T12:00:00Z", 8)
    ]
  }
});

test("el histórico de un elemento solo contiene la serie de ese elemento", () => {
  const history = filterElementHistory(bicingHistory, { identity: "1", label: "Una" });

  assert.deepEqual(history.series.map((series) => series.identity), ["1"]);
  assert.deepEqual(history.series[0].points.map((point) => point.value.mechanicalBikes), [3, 4]);
  assert.equal(history.hasHistory, true);
  assert.deepEqual(history.element, { identity: "1", label: "Una" });
  assert.equal(history.barrio.id, "b-1");
  assert.equal(history.layer, "bicing");
});

test("el histórico de un elemento conserva sus propios huecos y no los de otros elementos", () => {
  const withGap = filterElementHistory(bicingHistory, { identity: "2", label: "Dos" });
  const withoutGap = filterElementHistory(bicingHistory, { identity: "1", label: "Una" });

  assert.deepEqual(withGap.gaps, [{ identity: "2", from: "2026-01-02T10:00:00Z", to: "2026-01-02T12:00:00Z" }]);
  // Sin interpolar: solo los dos puntos publicados.
  assert.deepEqual(withGap.series[0].points.map((point) => point.value.mechanicalBikes), [7, 8]);
  assert.deepEqual(withoutGap.gaps, []);
});

test("un elemento sin datos en el histórico de su barrio no muestra series de otros elementos", () => {
  const history = filterElementHistory(bicingHistory, { identity: "99", label: "Sin datos" });

  assert.deepEqual(history.series, []);
  assert.deepEqual(history.gaps, []);
  assert.equal(history.hasHistory, false);
  assert.deepEqual(history.element, { identity: "99", label: "Sin datos" });
  assert.deepEqual(history.provenance.limitations, []);
});

test("las limitaciones del histórico de un elemento son solo las de sus puntos", () => {
  const history = buildNeighborhoodHistory({
    barrio,
    layer: "bicing",
    result: {
      status: DATA_STATUS.AVAILABLE,
      source: "https://bicing.example/gbfs",
      publishedAt: "2026-01-02T12:00:00Z",
      observations: [
        { ...station("1", "Una", "2026-01-02T10:00:00Z", 3), limitations: ["Estación en mantenimiento"] },
        { ...station("2", "Dos", "2026-01-02T10:00:00Z", 7), limitations: ["Dato provisional"] }
      ]
    }
  });

  const element = filterElementHistory(history, { identity: "2", label: "Dos" });

  assert.deepEqual(element.provenance.limitations, ["Dato provisional"]);
  assert.equal(element.provenance.source, "https://bicing.example/gbfs");
});

// Un segundo barrio, al este del primero.
const vecino = { id: "b-2", name: "Barrio Este", district: "Distrito", geometry: { type: "Polygon", coordinates: [[[2.2, 41], [2.4, 41], [2.4, 41.2], [2.2, 41.2], [2.2, 41]]] } };
const areas = [barrio, vecino];

test("la identidad de un elemento pulsado es la de su serie en el histórico, en cada Capa", () => {
  const tramo = { tramoId: "T-7", name: "Gran Via", state: "denso", publishedAt: "2026-01-02T10:00:00Z", geometry: { type: "LineString", coordinates: [[2.05, 41.1], [2.15, 41.1]] } };
  const work = { officialId: "OB-1", location: "Carrer Major", description: "Renovación", longitude: 2.1, latitude: 41.1, publishedAt: "2026-01-02T10:00:00Z" };
  const air = { stationId: "A-1", name: "Estació", longitude: 2.1, latitude: 41.1, category: "bona", publishedAt: "2026-01-02T10:00:00Z" };
  for (const [layer, observation] of [["traffic", tramo], ["works", work], ["air", air], ["bicing", station("1", "Una", "2026-01-02T10:00:00Z", 3)]]) {
    const history = buildNeighborhoodHistory({ barrio, layer, result: { status: DATA_STATUS.AVAILABLE, observations: [observation] } });
    const element = filterElementHistory(history, { identity: historyIdentity(layer, observation) });
    assert.equal(element.series.length, 1, layer);
  }
});

test("el barrio de un elemento es el que lo contiene, aunque haya otro barrio elegido", () => {
  const inEast = station("3", "Tres", "2026-01-02T10:00:00Z", 1);
  inEast.longitude = 2.3;

  assert.equal(barrioOfElement("bicing", inEast, { selected: barrio, areas }).id, "b-2");
  assert.equal(barrioOfElement("bicing", station("1", "Una", null, 1), { selected: barrio, areas }).id, "b-1");
  assert.equal(barrioOfElement("bicing", inEast, { selected: null, areas }).id, "b-2");
});

test("la estación de aire de referencia pertenece a su propio barrio, no al barrio que la usa como referencia", () => {
  const reference = { stationId: "A-9", name: "Lejana", longitude: 2.3, latitude: 41.1, category: "bona", isReference: true, distanceKm: 12 };

  assert.equal(barrioOfElement("air", reference, { selected: barrio, areas }).id, "b-2");
});

test("un Tramo que cruza el barrio elegido es de ese barrio; si no lo toca, del primero que cruza", () => {
  const crossing = { tramoId: "T-1", name: "Frontera", geometry: { type: "LineString", coordinates: [[2.15, 41.1], [2.3, 41.1]] } };
  const east = { tramoId: "T-2", name: "Este", geometry: { type: "LineString", coordinates: [[2.3, 41.1], [2.35, 41.1]] } };

  assert.equal(barrioOfElement("traffic", crossing, { selected: vecino, areas }).id, "b-2");
  assert.equal(barrioOfElement("traffic", crossing, { selected: barrio, areas }).id, "b-1");
  assert.equal(barrioOfElement("traffic", east, { selected: barrio, areas }).id, "b-2");
});

test("una obra sin coordenadas es del Barrio que publica la fuente; si no publica ninguno, no se le atribuye", () => {
  const work = { officialId: "OB-2", location: null, longitude: null, latitude: null };

  assert.equal(barrioOfElement("works", { ...work, barrioIds: ["b-2"] }, { selected: barrio, areas }).id, "b-2");
  assert.equal(barrioOfElement("works", { ...work, barrioIds: ["b-1", "b-2"] }, { selected: vecino, areas }).id, "b-2");
  assert.equal(barrioOfElement("works", work, { selected: vecino, areas }), null);
});

const row = (detail, label) => detail.rows.find((item) => item.label === label)?.value;

test("la ficha de una estación Bicing muestra bicis y anclajes libres, su barrio, la fuente y la hora publicada con su frescura", () => {
  const observation = station("1", "Una", null, 3);
  const result = { status: DATA_STATUS.AVAILABLE, source: "https://bicing.example/gbfs", publishedAt: "2026-01-02T10:00:00Z", observations: [observation] };

  const detail = describeElementDetail({ layer: "bicing", observation, result, barrio, language: "es" });

  assert.equal(detail.title, "Una");
  assert.equal(detail.layerName, "Bicing");
  assert.equal(row(detail, "Bicicletas mecánicas"), "3");
  assert.equal(row(detail, "Bicicletas eléctricas"), "0");
  assert.equal(row(detail, "Anclajes libres"), "5");
  assert.match(detail.barrio, /Barrio Centro/);
  assert.equal(detail.status.id, "updated");
  assert.equal(detail.status.text, "Actualizado");
  assert.match(detail.provenance, /https:\/\/bicing\.example\/gbfs/);
  // 10:00 UTC publicada por la fuente es las 11:00 en Barcelona (CET).
  assert.match(detail.provenance, /11:00/);
});

test("la ficha usa la hora publicada del propio elemento cuando la fuente la da, y marca la Capa desactualizada", () => {
  const observation = station("1", "Una", "2026-01-02T08:00:00Z", 3);
  const result = { status: DATA_STATUS.STALE, source: "https://bicing.example/gbfs", publishedAt: "2026-01-02T10:00:00Z", observations: [observation] };

  const detail = describeElementDetail({ layer: "bicing", observation, result, barrio, language: "es" });

  assert.match(detail.provenance, / 9:00$/);
  assert.equal(detail.status.id, "stale");
});

test("la ficha de una estación de aire muestra su categoría ICQA publicada y, si es de referencia, su distancia", () => {
  const observation = { stationId: "A-1", name: "Estació", longitude: 2.3, latitude: 41.1, category: "regular", isReference: true, distanceKm: 0.8 };
  const result = { status: DATA_STATUS.AVAILABLE, source: "https://aire.example", publishedAt: "2026-01-02T10:00:00Z", observations: [observation] };

  const detail = describeElementDetail({ layer: "air", observation, result, barrio: vecino, language: "es" });

  assert.match(row(detail, "Categoría ICQA"), /Regular/);
  assert.match(detail.note, /zona de referencia, a 800 m/);
});

test("la ficha de un Tramo muestra su estado y la de una obra sus fechas, sin barrio si no se conoce", () => {
  const tramo = { tramoId: "T-1", name: "Gran Via", state: "congestionado" };
  const work = { officialId: "OB-1", location: "Carrer Major", description: "Renovación", startDate: "2026-01-01", endDate: null, impacts: ["acera"] };
  const result = (observation) => ({ status: DATA_STATUS.AVAILABLE, source: "https://fuente.example", publishedAt: null, observations: [observation] });

  const traffic = describeElementDetail({ layer: "traffic", observation: tramo, result: result(tramo), barrio, language: "es" });
  const works = describeElementDetail({ layer: "works", observation: work, result: result(work), barrio: null, language: "es" });

  assert.equal(row(traffic, "Estado del Tramo"), "Congestionado");
  assert.equal(works.title, "Carrer Major");
  assert.equal(row(works, "Inicio"), "2026-01-01");
  assert.equal(row(works, "Fin"), "no publicado");
  assert.match(works.barrio, /no identificado/i);
  assert.match(works.provenance, /hora no disponible/);
});

test("la ficha de una obra muestra su título y su enlace oficial, o que no se publican", () => {
  const detail = (work) => describeElementDetail({ layer: "works", observation: { officialId: "OB-1", ...work }, result: null, barrio, language: "es" }).rows;
  const published = detail({ title: "Nova plaça", url: "https://obres.example/1", impacts: [] });
  const missing = detail({ title: null, url: null, impacts: [] });
  const find = (rows, label) => rows.find((item) => item.label === label);

  assert.equal(find(published, "Título").value, "Nova plaça");
  assert.deepEqual(find(published, "Ficha oficial"), { label: "Ficha oficial", value: "Abrir", href: "https://obres.example/1" });
  assert.deepEqual(find(missing, "Ficha oficial"), { label: "Ficha oficial", value: "no publicado" });
  assert.equal(find(missing, "Título").value, "no publicado");
  assert.equal(find(published, "Afectación").value, "no publicado");
});

test("la ficha existe en catalán", () => {
  const observation = station("1", "Una", null, 3);
  const result = { status: DATA_STATUS.AVAILABLE, source: "https://bicing.example/gbfs", publishedAt: "2026-01-02T10:00:00Z", observations: [observation] };

  const detail = describeElementDetail({ layer: "bicing", observation, result, barrio, language: "ca" });

  assert.equal(row(detail, "Ancoratges lliures"), "5");
  assert.equal(detail.status.text, "Actualitzat");
});
