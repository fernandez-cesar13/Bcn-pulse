import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { findBarrioAt } from "../src/domain.js";
import { worksFeedFromOpenDataBcn } from "../src/works-open-data-bcn.js";

// Extracto literal de obres_espai_public.json del 2026-12-14: 11 filas de 8 obras.
const recorded = JSON.parse(readFileSync(new URL("./fixtures/obres-2026-12-14.json", import.meta.url), "utf8"));
const PUBLISHED_AT = "2026-12-14T06:31:29.000Z";
const translate = (rows = recorded) => worksFeedFromOpenDataBcn(rows, { publishedAt: PUBLISHED_AT });
const work = (officialId, feed = translate()) => feed.observations.find((observation) => observation.officialId === officialId);

test("una obra conserva código, ubicación, título, descripción, fechas, enlace oficial y la hora publicada", () => {
  const { latitude, longitude, description, ...published } = work("03-2024G0070");

  assert.deepEqual(published, {
    officialId: "03-2024G0070",
    location: "Plaça Països Catalans, Estación de Sants, 08014 Barcelona",
    title: "Transformació dels entorns de l'Estació de Sants",
    startDate: "2025-01-20",
    endDate: "2028-03-31",
    url: "http://w20.bcn.cat/aaainfraes_genfitxa/genfitxa.aspx?sIdActuacio=21811&sIdioma=CA&sIsGiat=true",
    barrioIds: ["bcn-03-08"],
    observedAt: PUBLISHED_AT,
    publishedAt: PUBLISHED_AT
  });
  assert.match(description, /^OBRAS DE EJECUCIÓN DE LOS PROYECTOS/);
  assert.equal(translate().publishedAt, PUBLISHED_AT);
  assert.equal(translate().source, "https://opendata-ajuntament.barcelona.cat/data/ca/dataset/obres");
});

test("solo llegan las obras que la fuente no da por finalizadas, incluidas las paradas", () => {
  assert.deepEqual([...new Set(translate().observations.map(({ officialId }) => officialId))].sort(), [
    "01-2026G0013", "03-2024G0070", "04-2026G0037", "06-2025G0071", "07-2026G0009", "11-2026G0002"
  ]);
});

test("un código repetido es una sola obra con todos los Barrios publicados en sus filas", () => {
  const repeated = translate().observations.filter(({ officialId }) => officialId === "07-2026G0009");

  assert.equal(repeated.length, 1);
  assert.deepEqual(repeated[0].barrioIds, ["bcn-07-05", "bcn-07-11"]);
  assert.equal(translate().observations.length, 6);
});

test("el Barrio publicado se reconoce aunque la fuente lo escriba distinto, y lo que no es un Barrio oficial no se adivina", () => {
  const named = (nom_barri) => translate([{ ...recorded[0], estat: "En execució", nom_barri }]).observations[0].barrioIds;

  assert.deepEqual(named(" el Poble Sec"), ["bcn-03-01"]);
  assert.deepEqual(named(" Zona Franca"), []);
  assert.deepEqual(work("01-2026G0013").barrioIds, []);
});

const positionOf = (geometria_wgs84) => {
  const { longitude, latitude } = translate([{ ...recorded[0], estat: "En execució", geometria_wgs84 }]).observations[0];
  return [longitude, latitude];
};

test("la posición es un punto de dentro de la obra, también si tiene forma de U o un hueco", () => {
  // Calculados a mano: el centro de estas dos figuras queda fuera de la obra.
  assert.deepEqual(positionOf("POLYGON ((0 0, 5 0, 5 3, 3 3, 3 1, 1 1, 1 3, 0 3, 0 0))"), [4, 1.5]);
  assert.deepEqual(positionOf("POLYGON ((0 0, 6 0, 6 4, 0 4, 0 0), (1 1, 4 1, 4 3, 1 3, 1 1))"), [5, 2]);

  assert.equal(findBarrioAt(work("03-2024G0070")).name, "Sants");
});

test("una obra repartida en varios sitios se sitúa en su parte mayor, nunca entre ellas", () => {
  assert.deepEqual(positionOf("MULTIPOLYGON (((10 0, 11 0, 11 1, 10 1, 10 0)), ((0 0, 4 0, 4 4, 0 4, 0 0)))"), [2, 2]);

  assert.ok(["Ciutat Vella", "Horta-Guinardó", "Nou Barris"].includes(findBarrioAt(work("01-2026G0013")).district));
});

test("una obra sin geometría utilizable no recibe posición y se identifica si tampoco se publica su Barrio", () => {
  for (const geometry of [null, "", "POLYGON EMPTY", "POINT (2.1 41.4)"]) assert.deepEqual(positionOf(geometry), [null, null]);

  const located = work("06-2025G0071");
  assert.deepEqual([located.longitude, located.latitude, located.barrioIds], [null, null, ["bcn-06-01"]]);
  assert.deepEqual(translate().omitted, ["11-2026G0002"]);
});

test("un fichero con otro esquema o vacío se rechaza en vez de dar una lista de obras vacía", () => {
  const [{ estat, ...withoutState }] = recorded;
  for (const payload of [[], [withoutState], { error: "manteniment" }, null]) {
    assert.throws(() => worksFeedFromOpenDataBcn(payload), /Unexpected works file format/);
  }
});
