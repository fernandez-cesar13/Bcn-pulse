import test from "node:test";
import assert from "node:assert/strict";
import { barrios } from "../src/fixtures/barrios.js";
import { MAX_RESULTS, describeSearchResults, moveActiveResult, searchBarrios } from "../src/barrio-search.js";

const names = (results) => results.map((barrio) => barrio.name);

test("encuentra un barrio sin tener en cuenta acentos ni mayúsculas", () => {
  assert.ok(names(searchBarrios(barrios, "gracia")).includes("la Vila de Gràcia"));
  assert.ok(names(searchBarrios(barrios, "GRÀCIA")).includes("la Vila de Gràcia"));
});

test("encuentra los barrios de un distrito por el nombre del distrito, sin acentos", () => {
  const results = searchBarrios(barrios, "sants-montjuic");
  assert.ok(results.length > 0);
  assert.ok(results.every((barrio) => barrio.district === "Sants-Montjuïc"));
  assert.ok(names(results).includes("el Poble-sec"));
});

test("ordena primero los nombres que empiezan por el texto escrito", () => {
  const results = names(searchBarrios(barrios, "sants"));
  assert.deepEqual(results.slice(0, 2).sort(), ["Sants", "Sants - Badal"]);
  assert.ok(results.length > 2);
});

test("devuelve como máximo 8 resultados", () => {
  assert.equal(MAX_RESULTS, 8);
  assert.equal(searchBarrios(barrios, "la").length, MAX_RESULTS);
});

test("los 73 barrios se encuentran escribiendo su nombre en minúsculas y sin acentos", () => {
  assert.equal(barrios.length, 73);
  for (const barrio of barrios) {
    const typed = barrio.name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    assert.equal(searchBarrios(barrios, typed)[0]?.id, barrio.id, typed);
  }
});

test("un texto que no coincide con ningún barrio ni distrito no devuelve resultados", () => {
  assert.deepEqual(searchBarrios(barrios, "zzz"), []);
});

test("un texto en blanco no devuelve resultados", () => {
  assert.deepEqual(searchBarrios(barrios, "   "), []);
});

test("el artículo inicial no cuenta para la ordenación por prefijo", () => {
  const results = names(searchBarrios(barrios, "poble"));
  assert.deepEqual(results.slice(0, 2).sort(), ["el Poble-sec", "el Poblenou"]);
  assert.equal(names(searchBarrios(barrios, "antiga"))[0], "l'Antiga Esquerra de l'Eixample");
});

test("las flechas recorren los resultados en círculo, empezando por el primero o el último", () => {
  assert.equal(moveActiveResult(-1, 3, 1), 0);
  assert.equal(moveActiveResult(-1, 3, -1), 2);
  assert.equal(moveActiveResult(0, 3, 1), 1);
  assert.equal(moveActiveResult(2, 3, 1), 0);
  assert.equal(moveActiveResult(0, 3, -1), 2);
  assert.equal(moveActiveResult(-1, 0, 1), -1);
});

test("el aviso de resultados dice explícitamente cuándo no hay ninguno y calla si no se ha escrito nada", () => {
  assert.deepEqual(describeSearchResults("zzz", 0), { key: "query.noResults", values: { text: "zzz" }, empty: true });
  assert.deepEqual(describeSearchResults("sants", 1), { key: "query.oneResult", values: {}, empty: false });
  assert.deepEqual(describeSearchResults("la", 8), { key: "query.results", values: { count: 8 }, empty: false });
  assert.equal(describeSearchResults("  ", 0), null);
});
