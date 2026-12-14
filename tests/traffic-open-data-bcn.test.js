import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { trafficFeedFromOpenDataBcn } from "../src/traffic-open-data-bcn.js";
import { barrios } from "../src/fixtures/barrios.js";
import { DATA_STATUS, createPublicDataSeam, normalizeTrafficFeed } from "../src/domain.js";

// Respuesta real de Open Data BCN, grabada el 2026-12-14 a las 16:16 (Europe/Madrid).
const recorded = readFileSync(new URL("./fixtures/trams-2026-12-14.dat", import.meta.url), "utf8");
const recordedAt = Date.parse("2026-12-14T15:16:52Z");
const layerFrom = (dat, now = recordedAt) => normalizeTrafficFeed(trafficFeedFromOpenDataBcn(dat, { now }), now);

test("la respuesta real de Open Data BCN llega al seam con el estado, la geometría y la hora publicada de cada Tramo", async () => {
  const seam = createPublicDataSeam();
  await seam.ingest("traffic", layerFrom(recorded));
  const layer = await seam.query({ barrioId: barrios[0].id, layer: "traffic" });

  assert.equal(layer.status, DATA_STATUS.AVAILABLE);
  assert.equal(layer.source, "https://opendata-ajuntament.barcelona.cat/data/ca/dataset/trams");
  assert.equal(layer.publishedAt, "2026-12-14T15:10:52.000Z");
  assert.deepEqual(layer.observations.find(({ tramoId }) => tramoId === "2"), {
    tramoId: "2",
    name: "Diagonal (Doctor Marañón a Ronda de Dalt)",
    state: "fluido",
    geometry: { type: "LineString", coordinates: [[2.111944376806616, 41.38446666680338], [2.101594089443895, 41.38186790291103]] },
    observedAt: "2026-12-14T15:10:52.000Z",
    publishedAt: "2026-12-14T15:10:52.000Z"
  });
});

// Estado con el que llega a la Capa el Tramo 1 cuando la fuente publica `code`.
const stateFor = (code) => layerFrom(`1#20261214161052#${code}#1\r\n2#20261214161052#2#2\r\n`).observations.find(({ tramoId }) => tramoId === "1")?.state;

test("los códigos 1 a 6 se corresponden con los cuatro estados del producto", () => {
  assert.deepEqual(["1", "2", "3", "4", "5", "6"].map(stateFor), ["fluido", "fluido", "denso", "denso", "congestionado", "cortado"]);
});

test("0 es ausencia de dato y un código desconocido no se adivina", () => {
  for (const code of ["0", "7", "-1", "", "fluid"]) assert.equal(stateFor(code), undefined, `código "${code}"`);
});

test("los 191 Tramos sin dato de la respuesta real no cuentan como fluidos", () => {
  const { observations } = layerFrom(recorded);
  const total = (state) => observations.filter((tramo) => tramo.state === state).length;

  // 341 con estado, menos los cinco sin geometría (535, 537 y 539 fluidos; 536 y 538 densos).
  assert.deepEqual([total("fluido"), total("denso"), total("congestionado"), total("cortado")], [256, 64, 14, 2]);
});

// Hora publicada que resulta de `stamp` (AAAAMMDDHHMMSS) en un fichero descargado en `now`.
const publishedAt = (stamp, now) => trafficFeedFromOpenDataBcn(`2#${stamp}#2#2\r\n`, { now: Date.parse(now) }).publishedAt;

test("la hora embebida es hora de Barcelona, en invierno y en verano", () => {
  assert.equal(publishedAt("20261231235930", "2026-12-31T23:00:00Z"), "2026-12-31T22:59:30.000Z");
  assert.equal(publishedAt("20260715001005", "2026-07-14T22:15:00Z"), "2026-07-14T22:10:05.000Z");
});

test("al adelantar el reloj no se pierde ni se inventa ninguna hora", () => {
  assert.equal(publishedAt("20260329015552", "2026-03-29T01:01:00Z"), "2026-03-29T00:55:52.000Z");
  assert.equal(publishedAt("20260329030052", "2026-03-29T01:06:00Z"), "2026-03-29T01:00:52.000Z");
  assert.throws(() => publishedAt("20260329023000", "2026-03-29T01:06:00Z"));
});

test("al atrasar el reloj, la hora repetida se resuelve sin situar la publicación en el futuro", () => {
  assert.equal(publishedAt("20261025021052", "2026-10-25T00:16:00Z"), "2026-10-25T00:10:52.000Z");
  assert.equal(publishedAt("20261025021052", "2026-10-25T01:16:00Z"), "2026-10-25T01:10:52.000Z");
  assert.equal(publishedAt("20261025030052", "2026-10-25T02:06:00Z"), "2026-10-25T02:00:52.000Z");
});

test("un fichero ilegible es un fallo de la fuente, no una lista vacía", () => {
  const valid = "2#20261214161052#2#2";
  for (const dat of [
    "", "<html>Manteniment</html>", "{}",
    "2#20261214161052#2", `${valid}\r\n3#2026`, `${valid}\r\n#20261214161052#2#2`,
    "2#20261399161052#2#2", "2#20261214256199#2#2", "2##2#2"
  ]) assert.throws(() => trafficFeedFromOpenDataBcn(dat, { now: recordedAt }), undefined, dat);
});

test("los Tramos sin geometría no llegan a la Capa y quedan identificados, igual que los códigos desconocidos", () => {
  const feed = trafficFeedFromOpenDataBcn(recorded, { now: recordedAt });
  assert.deepEqual(feed.omitted, { withoutGeometry: ["535", "536", "537", "538", "539"], unknownStates: [] });
  assert.ok(feed.observations.every(({ geometry }) => geometry.coordinates.length >= 2));

  const odd = trafficFeedFromOpenDataBcn("1#20261214161052#7#2\r\n2#20261214161052#0#2\r\n3#20261214161052#2#2", { now: recordedAt });
  assert.deepEqual(odd.omitted, { withoutGeometry: [], unknownStates: [{ tramoId: "1", code: "7" }] });
});

test("una hora publicada en el futuro invalida el fichero, salvo un pequeño desajuste de reloj", () => {
  assert.throws(() => publishedAt("20270101000000", "2026-12-14T15:16:52Z"));
  assert.throws(() => publishedAt("20261214171052", "2026-12-14T15:16:52Z"));
  assert.equal(publishedAt("20261214161052", "2026-12-14T15:10:00Z"), "2026-12-14T15:10:52.000Z");
});
