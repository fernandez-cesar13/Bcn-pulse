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

test("la vista previa de la imagen no se encoge: se desplaza dentro de su caja, también con el teclado", () => {
  assert.doesNotMatch(styles, /\.export-preview(?: >)? svg\s*\{[^}]*(?:width|height):/);
  assert.match(styles, /\.export-preview\s*\{[^}]*overflow:\s*auto/);
  assert.match(page, /<div id="export-preview"[^>]*tabindex="0"/);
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

const token = (name) => styles.match(new RegExp(`--${name}:\\s*#([0-9a-f]{6})`))[1];
const luminance = (hex) => [0, 2, 4].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
  .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
  .reduce((total, channel, index) => total + channel * [0.2126, 0.7152, 0.0722][index], 0);
function contrast(one, other) {
  const [dark, light] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

test("un marcador fuera del barrio elegido se atenúa sin transparencia y su texto conserva el contraste AA", () => {
  const outside = [...styles.matchAll(/[^{}]*\.map-marker\.is-outside[^{}]*\{([^}]*)\}/g)].map(([, body]) => body).join(" ");
  assert.match(outside, /background:\s*#fff/);
  assert.doesNotMatch(outside, /opacity/);

  // El texto usa el color de la Capa sobre blanco (la categoría "regular", amarilla, usa --ink).
  const names = ["ink", "muted", "bicing", "works", "air-bona", "air-raonablement-bona", "air-desfavorable", "air-molt-desfavorable", "air-extremadament-desfavorable", "air-unknown"];
  assert.deepEqual(names.filter((name) => contrast(token(name), "ffffff") < 4.5), []);
});

test("un Tramo fuera del barrio elegido se atenúa con una línea más fina, sin transparencia, y contrasta 3:1 con el mapa", () => {
  const outside = [...styles.matchAll(/[^{}]*\.traffic-tramo-line\.is-outside[^{}]*\{([^}]*)\}/g)].map(([, body]) => body).join(" ");
  assert.match(outside, /stroke-width/);
  assert.doesNotMatch(outside, /opacity/);

  const pairs = ["fluido", "denso", "congestionado", "cortado"].flatMap((state) => ["land", "sea"].map((ground) => [state, ground]));
  assert.deepEqual(pairs.filter(([state, ground]) => contrast(token(`traffic-${state}`), token(ground)) < 3), []);
});

test("el texto de ayuda de los campos tiene color propio y contraste AA sobre el fondo del buscador", () => {
  const [, body] = styles.match(/::placeholder\s*\{([^}]*)\}/) ?? [null, ""];
  assert.match(body, /color:\s*var\(--muted\)/);
  // Firefox atenúa el texto de ayuda por defecto.
  assert.match(body, /opacity:\s*1/);
  assert.ok(contrast(token("muted"), token("surface")) >= 4.5);
});
