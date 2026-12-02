import test from "node:test";
import assert from "node:assert/strict";
import { formatUrlState, readUrlState, resolveStartState } from "../src/url-state.js";

const BARRIO_IDS = ["bcn-01-01", "bcn-02-05"];
test("un barrio y sus Capas activas hacen ida y vuelta por el fragmento", () => {
  const hash = formatUrlState({ barrioId: "bcn-02-05", layers: ["air", "bicing"] });
  assert.equal(hash, "#barrio=bcn-02-05&capas=bicing,air");
  assert.deepEqual(readUrlState(hash, BARRIO_IDS), { barrioId: "bcn-02-05", layers: ["bicing", "air"] });
});

const STORED = { barrioId: "bcn-01-01", layers: ["works"] };

test("la vista de ciudad hace ida y vuelta sin barrio", () => {
  const hash = formatUrlState({ barrioId: null, layers: ["traffic"] });
  assert.equal(hash, "#capas=traffic");
  assert.deepEqual(readUrlState(hash, BARRIO_IDS), { barrioId: null, layers: ["traffic"] });
});

test("al cargar, el barrio y las Capas de la URL tienen prioridad sobre lo guardado", () => {
  assert.deepEqual(
    resolveStartState({ hash: "#barrio=bcn-02-05&capas=traffic", stored: STORED, barrioIds: BARRIO_IDS }),
    { barrioId: "bcn-02-05", layers: ["traffic"] }
  );
});

test("una URL compartida desde la vista de ciudad abre la ciudad aunque haya un barrio guardado", () => {
  assert.deepEqual(
    resolveStartState({ hash: "#capas=", stored: STORED, barrioIds: BARRIO_IDS }),
    { barrioId: null, layers: [] }
  );
});

test("sin fragmento se usa lo guardado", () => {
  for (const hash of ["", "#", undefined]) {
    assert.deepEqual(resolveStartState({ hash, stored: STORED, barrioIds: BARRIO_IDS }), STORED);
  }
});

test("se ignoran el barrio y las Capas desconocidos de la URL", () => {
  assert.deepEqual(
    resolveStartState({ hash: "#barrio=bcn-99-99&capas=air,trenes,air,bicing", stored: STORED, barrioIds: BARRIO_IDS }),
    { barrioId: null, layers: ["bicing", "air"] }
  );
});

test("un fragmento sin barrio ni capas no pisa lo guardado", () => {
  for (const hash of ["#foo=bar", "#%%%", "#barrioo=bcn-02-05", "#barrio=bcn-99-99"]) {
    assert.deepEqual(resolveStartState({ hash, stored: STORED, barrioIds: BARRIO_IDS }), STORED);
  }
});

test("una URL con barrio pero sin capas conserva las Capas guardadas", () => {
  assert.deepEqual(
    resolveStartState({ hash: "#barrio=bcn-02-05", stored: STORED, barrioIds: BARRIO_IDS }),
    { barrioId: "bcn-02-05", layers: ["works"] }
  );
});
