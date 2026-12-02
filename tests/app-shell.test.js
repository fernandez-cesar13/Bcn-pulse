import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const styles = readFileSync(new URL("../public/styles.css", import.meta.url), "utf8");

test("la app no carga fuentes ni otros recursos externos", () => {
  assert.doesNotMatch(styles, /@import/);
  assert.doesNotMatch(styles, /url\(\s*["']?(https?:)?\/\//);
  assert.doesNotMatch(page, /<(link|script)[^>]+(href|src)="(https?:)?\/\//);
});

test("el texto base mide 16 px y ningún texto baja de 12 px", () => {
  assert.match(styles, /:root\s*\{[^}]*font-size:\s*16px/);
  const sizes = [...styles.matchAll(/font(?:-size)?\s*:[^;}]*?(\d+(?:\.\d+)?)px/g)].map((match) => Number(match[1]));
  assert.ok(sizes.length > 0);
  assert.deepEqual(sizes.filter((size) => size < 12), []);
});

test("las animaciones se reducen cuando el sistema lo pide", () => {
  assert.match(styles, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
});

test("la página abre directamente en el mapa, sin portada, con Metodología en la barra superior", () => {
  assert.doesNotMatch(page, /class="hero"/);
  const topbar = page.slice(page.indexOf("<header"), page.indexOf("</header>"));
  assert.match(topbar, /href="\/public\/metodologia\.html"/);
  assert.match(topbar, /id="language"/);
});

test("usar mi ubicación es un botón sobre el mapa, no dentro del panel", () => {
  const map = page.slice(page.indexOf('class="map-wrap"'));
  assert.match(map, /id="locate"/);
  const panel = page.slice(page.indexOf('id="panel"'), page.indexOf('class="map-wrap"'));
  assert.doesNotMatch(panel, /id="locate"/);
});

test("las secciones marcadas como ocultas no se muestran aunque tengan su propio display", () => {
  assert.match(styles, /\[hidden\]\s*\{[^}]*display:\s*none\s*!important/);
});

test("metodología, baja y reactivación usan la hoja de estilos y la barra superior de la app", () => {
  const topbar = (html) => html.slice(html.indexOf("<header"), html.indexOf("</header>") + 9).replace(/ aria-current="page"/g, "");
  for (const name of ["metodologia", "unsubscribe", "reactivate"]) {
    const secondary = readFileSync(new URL(`../public/${name}.html`, import.meta.url), "utf8");
    assert.match(secondary, /<link rel="stylesheet" href="\/public\/styles\.css">/, name);
    assert.equal(topbar(secondary), topbar(page), name);
    assert.doesNotMatch(secondary, /\sstyle="/, name);
  }
});
