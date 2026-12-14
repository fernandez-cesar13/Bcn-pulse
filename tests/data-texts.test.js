// Textos que BCN Pulse añade a los datos (limitaciones propias, nombres que la fuente no publica):
// se guardan y se exportan en castellano, pero la interfaz los muestra en el idioma elegido.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { airFeedFromOpenDataBcn } from "../src/air-open-data-bcn.js";
import { buildChartImage, buildLayerCsv, buildNeighborhoodHistory, createNeighborhoodSummary, normalizeAirQualityFeed, normalizeTrafficFeed, normalizeWorksFeed } from "../src/domain.js";
import { describeElementDetail, describeHistoryValue } from "../src/element-detail.js";
import { describeSummaryCard } from "../src/summary-cards.js";
import { barrios } from "../src/fixtures/barrios.js";

const now = Date.parse("2026-12-14T05:21:00Z");
const recorded = readFileSync(new URL("./fixtures/qualitat-aire-detall-2026-12-14.csv", import.meta.url), "utf8");
const air = normalizeAirQualityFeed(airFeedFromOpenDataBcn(recorded), now);
const eixample = air.observations.find((station) => station.name === "Eixample");
const novaEsquerra = barrios.find((barrio) => barrio.name === "la Nova Esquerra de l'Eixample");

// Barrio sintético: un cuadrado alrededor de (2.1, 41.1).
const barrio = { id: "b-1", name: "Barri Centre", district: "Districte", geometry: { type: "Polygon", coordinates: [[[2, 41], [2.2, 41], [2.2, 41.2], [2, 41.2], [2, 41]]] } };
const none = { status: "available", observations: [], publishedAt: "2026-12-14T05:00:00Z", source: "https://font.example" };
const card = (layer, result, language, area = barrio) =>
  describeSummaryCard(createNeighborhoodSummary({ barrio: area, bicing: none, air: none, traffic: none, works: none, [layer]: result }), layer, { language });
const airStation = (extra) => normalizeAirQualityFeed({
  publishedAt: "2026-12-14T05:00:00Z",
  data: [{ stationId: "A1", name: "Estació", lat: 41.1, lon: 2.1, contaminant: "NO2", unit: "µg/m3", value: 40, observedAt: "2026-12-14T05:00:00Z", ...extra }]
}, now);

test("la limitación de las medias horarias se lee en catalán en la tarjeta del aire y en castellano sigue igual", () => {
  assert.match(card("air", air, "ca", novaEsquerra).provenance, /Limitacions: PM10, PM2,5 i O₃ horaris no classifiquen: la font no defineix la finestra de la mitjana\./);
  assert.match(card("air", air, "es", novaEsquerra).provenance, /Limitaciones: PM10, PM2,5 y O₃ horarios no clasifican: la fuente no define la ventana de la media\./);
});

test("la ficha de una estación explica en catalán que la categoría la calcula BCN Pulse", () => {
  const detail = describeElementDetail({ layer: "air", observation: eixample, result: air, barrio: novaEsquerra, language: "ca" });
  assert.match(detail.provenance, /BCN Pulse ha calculat la categoria ICQA a partir de concentracions oficials\./);
  assert.doesNotMatch(detail.provenance, /calculó|fuente/);
});

test("las limitaciones de una estación manual y de un pronóstico se leen en catalán", () => {
  assert.match(card("air", airStation({ tipus_estacio: "manual" }), "ca").provenance, /Estació manual: l'ICQA no es calcula amb captadors manuals\./);
  assert.match(card("air", airStation({ forecast: true }), "ca").provenance, /El pronòstic no és una observació mesurada\./);
});

test("lo que una obra no publica se dice en catalán, y la limitación que publica la fuente se deja como está", () => {
  const works = normalizeWorksFeed({ publishedAt: "2026-12-14T05:00:00Z", data: [{ id: "O-1", latitude: 41.1, longitude: 2.1, limitations: ["Texto de la fuente"] }] }, now);
  assert.match(card("works", works, "ca").provenance, /Limitacions: Texto de la fuente; hora publicada no disponible; data d'inici no publicada; data de fi no publicada$/);
});

test("una estación o un Tramo sin nombre publicado se nombran en el idioma elegido", () => {
  const traffic = normalizeTrafficFeed({ publishedAt: "2026-12-14T05:00:00Z", data: [{ id: "T-1", state: "fluido", coordinates: [[2.1, 41.1], [2.11, 41.11]] }] }, now);
  const station = airStation({ name: undefined });
  assert.equal(card("traffic", traffic, "ca").items[0].name, "Tram sense nom");
  assert.equal(card("air", station, "ca").items[0].name, "Estació sense nom");
  assert.equal(describeElementDetail({ layer: "traffic", observation: traffic.observations[0], result: traffic, language: "ca" }).title, "Tram sense nom");
  assert.equal(card("traffic", traffic, "es").items[0].name, "Tramo sin nombre");
});

test("el valor de un punto del histórico se lee en el idioma elegido, no como identificador interno", () => {
  assert.equal(describeHistoryValue("traffic", "congestionado", "ca"), "Congestionat");
  assert.equal(describeHistoryValue("traffic", "congestionado", "es"), "Congestionado");
  assert.equal(describeHistoryValue("air", "molt-desfavorable", "es"), "Muy desfavorable · mala");
  assert.equal(describeHistoryValue("air", 42, "ca"), "42");
  assert.equal(describeHistoryValue("air", null, "ca"), "sense categoria");
  assert.equal(describeHistoryValue("bicing", { mechanicalBikes: 2, electricBikes: null, docksAvailable: 5 }, "ca"), "mec. 2 · elèct. — · ancor. 5");
  assert.equal(describeHistoryValue("works", null, "ca"), "canvi publicat");
  assert.equal(describeHistoryValue("works", "Nueva fase", "ca"), "Nueva fase");
});

test("la imagen exportada en catalán traduce las limitaciones; el CSV mantiene su formato fijo", () => {
  const history = buildNeighborhoodHistory({ barrio: novaEsquerra, layer: "air", result: air });
  const image = buildChartImage({ barrio: novaEsquerra, layer: "air", history, language: "ca" });
  assert.match(image, /Limitacions: PM10, PM2,5 i O₃ horaris no classifiquen/);
  assert.match(buildLayerCsv({ layer: "air", result: air, barrio: novaEsquerra }), /PM10, PM2,5 y O₃ horarios no clasifican/);
});

test("la afectación de una obra se lee en el idioma elegido en la tarjeta y en la ficha", () => {
  const worksWith = (impact) => normalizeWorksFeed({ publishedAt: "2026-12-14T05:00:00Z", data: [{ id: "O-1", latitude: 41.1, longitude: 2.1, impact }] }, now);
  const impactRow = (works, label, language) =>
    describeElementDetail({ layer: "works", observation: works.observations[0], result: works, barrio, language }).rows.find((row) => row.label === label).value;

  for (const [impact, ca, es] of [["calzada", "calçada", "calzada"], ["acera", "vorera", "acera"], ["calzada y acera", "ambdues", "ambas"]]) {
    const works = worksWith(impact);
    assert.match(card("works", works, "ca").items[0].meta, new RegExp(`Afectació: ${ca}$`));
    assert.match(card("works", works, "es").items[0].meta, new RegExp(`Afectación: ${es}$`));
    assert.equal(impactRow(works, "Afectació", "ca"), ca);
    assert.equal(impactRow(works, "Afectación", "es"), es);
  }
});
