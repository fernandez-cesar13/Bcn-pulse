import test from "node:test";
import assert from "node:assert/strict";
import { chooseLanguage, createLanguageStore, translations } from "../src/i18n.js";
import { createRefreshLimiter, createRetryPolicy } from "../src/operations.js";
import { barrios } from "../src/fixtures/barrios.js";
import { createMapProjection } from "../src/map-view.js";

test("elige Catalán o Castellano según el navegador y usa Castellano como fallback", () => {
  assert.equal(chooseLanguage("ca-ES"), "ca");
  assert.equal(chooseLanguage("es-MX"), "es");
  assert.equal(chooseLanguage("en-US"), "es");
  assert.equal(chooseLanguage(undefined), "es");
});

test("la elección manual de idioma se conserva y solo admite idiomas entregados", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key)
  };
  const first = createLanguageStore(storage);
  assert.equal(first.read("ca-ES"), "ca");
  first.write("ca");
  assert.equal(createLanguageStore(storage).read("es"), "ca");
  assert.throws(() => first.write("en"), /Unsupported language/);
  assert.ok(translations.ca["app.title"]);
  assert.ok(translations.es["app.title"]);
});

test("los reintentos tienen un máximo y no reintentan tras un éxito", async () => {
  let attempts = 0;
  const policy = createRetryPolicy({ retries: 2, delayMs: 0 });
  const result = await policy.run(async () => {
    attempts += 1;
    throw new Error("source down");
  });
  assert.equal(result.ok, false);
  assert.equal(result.attempts, 3);
  assert.equal(attempts, 3);

  attempts = 0;
  const success = await policy.run(async () => {
    attempts += 1;
    return "ok";
  });
  assert.deepEqual(success, { ok: true, attempts: 1, value: "ok" });
});

test("las visitas comparten un refresco por intervalo, también si llegan a la vez o la fuente falla", async () => {
  let time = 0;
  let downloads = 0;
  const limiter = createRefreshLimiter({ intervalMs: 300_000, now: () => time });
  const visit = () => limiter.run(async () => {
    downloads += 1;
    if (downloads === 2) throw new Error("source down");
    return downloads;
  });

  assert.deepEqual(await Promise.all([visit(), visit(), visit()]), [1, 1, 1]);
  time = 299_999;
  assert.equal(await visit(), 1);
  time = 300_000;
  await assert.rejects(visit(), /source down/);
  await assert.rejects(visit(), /source down/);
  time = 600_000;
  assert.equal(await visit(), 3);
});

test("los marcadores y las geometrías usan la misma proyección oficial", () => {
  const projection = createMapProjection(barrios);
  const coordinate = [2.17, 41.385];
  const projected = projection.project(coordinate);

  // Calculado a mano: metros desde la esquina noroeste de la envolvente de los barrios
  // (2,052333° E; 41,468298° N), con el este-oeste corregido por cos(41,3927°).
  assert.ok(Math.abs(projected.x - 9819) < 5, `x ${projected.x}`);
  assert.ok(Math.abs(projected.y - 9262) < 5, `y ${projected.y}`);
});
