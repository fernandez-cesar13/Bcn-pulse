import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { airFeedFromOpenDataBcn } from "../src/air-open-data-bcn.js";
import { barrios } from "../src/fixtures/barrios.js";
import { ALERT_CONDITIONS, createAlertService } from "../src/alerts.js";
import { DATA_STATUS, buildNeighborhoodHistory, createHistoricalStore, normalizeAirQualityFeed } from "../src/domain.js";

// Respuesta real de Open Data BCN, grabada el 2026-12-14 a las 06:21 (Europe/Madrid).
const recorded = readFileSync(new URL("./fixtures/qualitat-aire-detall-2026-12-14.csv", import.meta.url), "utf8");
const recordedAt = Date.parse("2026-12-14T05:21:00Z");
const layerFrom = (csv, now = recordedAt) => normalizeAirQualityFeed(airFeedFromOpenDataBcn(csv), now);
const stationIn = (layer, name) => layer.observations.find((observation) => observation.name === name);

const header = recorded.split(/\r?\n/)[0];
// Fila de NO2 salvo que se diga otra cosa; `hours` asigna [valor, validación] a cada hora.
function row({ station = "043", pollutant = "8", date = "2026,12,14", hours }) {
  const cells = Array.from({ length: 24 }, (_, index) => (hours[index + 1] ?? ["", "N"]).join(","));
  return `08,Barcelona,019,Barcelona,${station},${pollutant},${date},${cells.join(",")}`;
}
const csv = (...rows) => [header, ...rows.map(row)].join("\n");

test("la respuesta real de Open Data BCN da las nueve estaciones con su última lectura validada", () => {
  const layer = layerFrom(recorded);

  assert.equal(layer.observations.length, 9);
  assert.equal(layer.status, DATA_STATUS.AVAILABLE);
  assert.equal(layer.source, "https://opendata-ajuntament.barcelona.cat/data/ca/dataset/qualitat-aire-detall-bcn");
  assert.equal(layer.publishedAt, "2026-12-14T04:00:00.000Z");
  const eixample = stationIn(layer, "Eixample");
  assert.equal(eixample.stationId, "08019043");
  assert.equal(eixample.observedAt, "2026-12-14T04:00:00.000Z");
  assert.equal(eixample.category, "bona");
  assert.deepEqual(eixample.values, {
    SO2: { value: 1, unit: "µg/m³" },
    CO: { value: 0.2, unit: "mg/m³" },
    NO2: { value: 10, unit: "µg/m³" },
    "PM2.5": { value: 8, unit: "µg/m³" },
    PM10: { value: 11, unit: "µg/m³" },
    O3: { value: 40, unit: "µg/m³" }
  });
});

test("una hora sin validar no cuenta aunque traiga valor", () => {
  const layer = layerFrom(csv({ hours: { 4: ["42", "V"], 5: ["400", "N"] } }));

  assert.equal(layer.publishedAt, "2026-12-14T03:00:00.000Z");
  assert.equal(stationIn(layer, "Eixample").values.NO2.value, 42);
});

test("una estación parada hace días no muestra su última lectura como actual", () => {
  const layer = layerFrom(csv(
    { station: "043", hours: { 5: ["10", "V"] } },
    { station: "044", date: "2026,12,12", hours: { 5: ["400", "V"] } }
  ));

  const stopped = stationIn(layer, "Gràcia");
  assert.equal(stopped.category, "sense-dades");
  assert.equal(stopped.alertsAirBad, false);
  assert.deepEqual(stopped.values, {});
  assert.equal(stopped.observedAt, null);
});

test("una estación con algo de retraso conserva su propia hora publicada", () => {
  const layer = layerFrom(csv(
    { station: "043", hours: { 5: ["10", "V"] } },
    { station: "044", hours: { 4: ["20", "V"] } }
  ));

  assert.equal(stationIn(layer, "Gràcia").values.NO2.value, 20);
  assert.equal(stationIn(layer, "Gràcia").publishedAt, "2026-12-14T03:00:00.000Z");
});

test("la hora 24 de la respuesta real es la medianoche que cierra el día", () => {
  const untilSunday = recorded.split(/\r?\n/).filter((line) => !line.includes(",2026,12,14,")).join("\n");
  const layer = layerFrom(untilSunday, Date.parse("2026-12-14T00:00:00Z"));

  assert.equal(layer.publishedAt, "2026-12-13T23:00:00.000Z");
  assert.equal(stationIn(layer, "Eixample").values.NO2.value, 59);
});

test("cada estación caduca por su propia hora, no por la de la estación más reciente", () => {
  const layer = layerFrom(csv(
    { station: "043", hours: { 5: ["10", "V"] } },
    { station: "044", hours: { 2: ["400", "V"] } }
  ), Date.parse("2026-12-14T06:59:00Z"));

  assert.equal(layer.status, DATA_STATUS.AVAILABLE);
  assert.equal(stationIn(layer, "Eixample").category, "bona");
  assert.equal(stationIn(layer, "Gràcia").category, "sense-dades");
  assert.equal(stationIn(layer, "Gràcia").alertsAirBad, false);
});

test("si toda la fuente se retrasa, se conservan las últimas lecturas con el aviso de desactualizado", () => {
  const layer = layerFrom(recorded, Date.parse("2026-12-14T12:00:00Z"));

  assert.equal(layer.status, DATA_STATUS.STALE);
  assert.equal(stationIn(layer, "Eixample").category, "bona");
});

test("una estación sin datos no añade puntos al histórico ni tapa su hueco", () => {
  const store = createHistoricalStore();
  const capture = (gracia, now) => store.record("air", layerFrom(csv({ station: "043", hours: { [now]: ["10", "V"] } }, gracia), Date.parse(`2026-12-14T${String(now).padStart(2, "0")}:00:00Z`)), { capturedAt: `2026-12-14T${String(now).padStart(2, "0")}:00:00Z` });
  capture({ station: "044", hours: { 2: ["20", "V"] } }, 2);
  for (const now of [6, 7, 8]) capture({ station: "044", hours: { 2: ["20", "V"] } }, now);
  capture({ station: "044", hours: { 9: ["30", "V"] } }, 9);

  const barrio = barrios.find(({ name }) => name === "la Vila de Gràcia");
  const history = buildNeighborhoodHistory({ barrio, layer: "air", store });
  const gracia = history.series.find(({ label }) => label === "Gràcia");
  assert.deepEqual(gracia.points.map(({ publishedAt }) => publishedAt), ["2026-12-14T01:00:00.000Z", "2026-12-14T08:00:00.000Z"]);
  assert.equal(history.gaps.filter(({ identity }) => identity === gracia.identity).length, 1);
});

test("el aviso de aire malo lleva la hora de la lectura que lo provoca", async () => {
  const sent = [];
  const service = createAlertService({ now: () => new Date(recordedAt), sendEmail: (message) => sent.push(message) });
  await service.requestAlert({ email: "ana@example.com", barrioId: barrios[0].id, condition: ALERT_CONDITIONS.AIR_BAD });
  service.verifyEmail(service.pendingVerificationTokens()[0]);
  const layer = layerFrom(csv({ station: "043", hours: { 5: ["10", "V"] } }, { station: "044", hours: { 4: ["400", "V"] } }));

  await service.evaluateAndNotify({
    alertId: service.activeAlerts()[0].id, observations: [stationIn(layer, "Gràcia")],
    barrio: barrios[0], publishedAt: layer.publishedAt, source: layer.source
  });

  assert.match(sent.at(-1).text, /Hora publicada: 2026-12-14T03:00:00\.000Z/);
});

test("la hora que no existe al adelantar el reloj no se convierte en otra", () => {
  const feed = airFeedFromOpenDataBcn(csv({ date: "2026,03,29", hours: { 2: ["10", "V"], 3: ["40", "V"] } }));

  assert.deepEqual(feed.observations.map(({ value, observedAt }) => [value, observedAt]), [["40", "2026-03-29T01:00:00.000Z"]]);
});

test("la hora 24 es la medianoche de Barcelona, en invierno y en verano", () => {
  const publishedAt = (date) => airFeedFromOpenDataBcn(csv({ date, hours: { 24: ["10", "V"] } })).publishedAt;

  assert.equal(publishedAt("2026,12,31"), "2026-12-31T23:00:00.000Z");
  assert.equal(publishedAt("2026,07,15"), "2026-07-15T22:00:00.000Z");
  assert.equal(publishedAt("2026,03,29"), "2026-03-29T22:00:00.000Z");
  assert.equal(publishedAt("2026,10,25"), "2026-10-25T23:00:00.000Z");
});

test("los contaminantes derivados y las estaciones desconocidas se ignoran", () => {
  const layer = layerFrom(csv(
    { hours: { 5: ["10", "V"] } },
    { pollutant: "108", hours: { 5: ["400", "V"] } },
    { station: "999", hours: { 5: ["400", "V"] } }
  ));

  assert.deepEqual(layer.observations.map(({ name, category }) => [name, category]), [["Eixample", "bona"]]);
});

test("PM10 horario se muestra, pero no clasifica y se explica por qué", () => {
  const station = stationIn(layerFrom(csv({ pollutant: "10", hours: { 5: ["400", "V"] } })), "Eixample");

  assert.equal(station.category, "sense-dades");
  assert.equal(station.values.PM10.value, 400);
  assert.match(station.limitations.join(), /PM10.*no clasifican/);
});

test("las lecturas pasan a desactualizadas cuando superan tres horas", () => {
  const feed = csv({ hours: { 5: ["10", "V"] } });

  assert.equal(layerFrom(feed, Date.parse("2026-12-14T07:00:00Z")).status, DATA_STATUS.AVAILABLE);
  assert.equal(layerFrom(feed, Date.parse("2026-12-14T07:01:00Z")).status, DATA_STATUS.STALE);
});

test("una respuesta ilegible o sin ninguna hora validada es un fallo de la fuente", () => {
  assert.throws(() => airFeedFromOpenDataBcn("<html>Servicio no disponible</html>"));
  assert.throws(() => airFeedFromOpenDataBcn(""));
  assert.throws(() => airFeedFromOpenDataBcn(header));
  assert.throws(() => airFeedFromOpenDataBcn(csv({ hours: { 5: ["10", "N"] } })));
});
