import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { translate, translations } from "../src/i18n.js";
import { DATA_LAYERS } from "../src/layer-selection.js";
import { TRAFFIC_STATES } from "../src/domain.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const PAGES = ["public/index.html", "public/metodologia.html", "public/unsubscribe.html", "public/reactivate.html"];
// Todo el JavaScript del navegador: public/*.js y los módulos de src/ (salvo fixtures).
const SCRIPTS = [
  ...readdirSync(new URL("../public", import.meta.url)).filter((name) => name.endsWith(".js")).map((name) => `public/${name}`),
  ...readdirSync(new URL("../src", import.meta.url)).filter((name) => name.endsWith(".js")).map((name) => `src/${name}`)
];
// Los scripts que pintan la interfaz: aquí no puede quedar texto escrito a mano.
const UI_SCRIPTS = SCRIPTS.filter((path) => path.startsWith("public/"));

// Literales de cadena de un fichero JS: comillas simples, dobles y plantillas (con ${} anidados).
// Cada plantilla se devuelve con sus huecos como ${expresión}.
function stringLiterals(source) {
  const literals = [];
  let index = 0;
  function readQuoted(quote) {
    let text = "";
    index += 1;
    while (index < source.length && source[index] !== quote) {
      if (source[index] === "\\") { text += source[index + 1]; index += 2; continue; }
      text += source[index++];
    }
    index += 1;
    return text;
  }
  function readTemplate() {
    let text = "";
    index += 1;
    while (index < source.length && source[index] !== "`") {
      if (source[index] === "\\") { text += source[index + 1]; index += 2; continue; }
      if (source[index] === "$" && source[index + 1] === "{") {
        index += 2;
        const start = index;
        scan("}");
        text += `\${${source.slice(start, index)}}`;
        index += 1;
        continue;
      }
      text += source[index++];
    }
    index += 1;
    return text;
  }
  // Una barra abre una expresión regular si va detrás de un operador o de return; si no, es una división.
  function startsRegex() {
    return /(^|[(,=:[!&|?{};>+]|\breturn)$/.test(source.slice(Math.max(0, index - 200), index).trimEnd());
  }
  // Se salta entera: sus comillas (/^l'/) no abren ninguna cadena.
  function skipRegex() {
    let inClass = false;
    for (index += 1; source[index] !== "/" || inClass; index += 1) {
      if (source[index] === "\\") index += 1;
      else if (source[index] === "[") inClass = true;
      else if (source[index] === "]") inClass = false;
    }
    index += 1;
  }
  function scan(stop) {
    let depth = 0;
    while (index < source.length) {
      const char = source[index];
      if (stop && char === stop && depth === 0) return;
      if (char === "{") depth += 1;
      if (char === "}") depth -= 1;
      if (char === "/" && source[index + 1] === "/") { index = source.indexOf("\n", index); if (index < 0) return; continue; }
      if (char === "/" && source[index + 1] === "*") { index = source.indexOf("*/", index) + 2; continue; }
      if (char === "/" && startsRegex()) { skipRegex(); continue; }
      if (char === "\"" || char === "'") { literals.push(readQuoted(char)); continue; }
      if (char === "`") { literals.push(readTemplate()); continue; }
      index += 1;
    }
  }
  scan(null);
  return literals;
}

// Valores posibles de los huecos de las claves dinámicas, según el nombre de la variable.
const KEY_VARIABLES = {
  layer: DATA_LAYERS,
  state: TRAFFIC_STATES,
  "tramo.state": TRAFFIC_STATES,
  "observation.state": TRAFFIC_STATES,
  // Carriles del gráfico categórico de tráfico (src/domain.js): uno por estado.
  lane: TRAFFIC_STATES,
  id: ["updated", "stale", "unavailable", "loading"]
};
// Plantillas cuyo hueco solo toma algunos de esos valores (los grupos de marcadores no existen en tráfico).
const KEY_TEMPLATES = { "cluster.${layer}": ["bicing", "air", "works"] };
const KEY_SHAPE = /^[a-z][a-zA-Z]*(\.(\$\{[\w.]+\}|[a-zA-Z0-9]+))+$/;
// Literales con forma de clave que no lo son: dominios de las fuentes.
const NOT_KEYS = new Set(["gencat.cat", "transparenciacatalunya.cat"]);

// En i18n.js, las claves del propio diccionario no cuentan como usadas: solo el código que va detrás.
function keySource(path) {
  const source = read(path);
  if (path !== "src/i18n.js") return source;
  const start = source.indexOf("export function chooseLanguage");
  assert.ok(start > 0, "no se encuentra el final del diccionario en i18n.js");
  return source.slice(start);
}

function expandKey(key) {
  if (KEY_TEMPLATES[key]) return KEY_TEMPLATES[key].map((value) => key.replace(/\$\{[\w.]+\}/, value));
  const hole = key.match(/\$\{([\w.]+)\}/);
  if (!hole) return [key];
  const values = KEY_VARIABLES[hole[1]];
  assert.ok(values, `Clave dinámica con un hueco desconocido: ${key}`);
  return values.flatMap((value) => expandKey(key.replace(hole[0], value)));
}

function usedKeys() {
  const keys = new Set();
  for (const path of PAGES) {
    const page = read(path);
    for (const [, key] of page.matchAll(/data-i18n="([^"]+)"/g)) keys.add(key);
    for (const [, list] of page.matchAll(/data-i18n-attr="([^"]+)"/g)) {
      for (const entry of list.split(",")) keys.add(entry.split(":")[1]);
    }
  }
  for (const path of SCRIPTS) {
    for (const literal of stringLiterals(keySource(path))) {
      if (!KEY_SHAPE.test(literal) || NOT_KEYS.has(literal)) continue;
      for (const key of expandKey(literal)) keys.add(key);
    }
  }
  return keys;
}

test("una traducción sustituye sus huecos {nombre} por los valores dados", () => {
  assert.equal(translate("es", "query.results", { count: 3 }), "3 barrios encontrados.");
  assert.equal(translate("ca", "query.noResults", { text: "zzz" }), "Cap barri ni districte coincideix amb «zzz».");
});

test("catalán y castellano tienen las mismas claves", () => {
  assert.deepEqual(Object.keys(translations.ca).sort(), Object.keys(translations.es).sort());
});

test("cada clave que usan las páginas y los scripts existe en catalán y en castellano", () => {
  const missing = [...usedKeys()].flatMap((key) => ["ca", "es"].filter((language) => !(key in translations[language])).map((language) => `${language}: ${key}`));
  assert.deepEqual(missing, []);
});

test("no quedan claves sin usar", () => {
  const used = usedKeys();
  assert.deepEqual(Object.keys(translations.es).filter((key) => !used.has(key)), []);
});

// Lo que se puede escribir a mano: el nombre del producto, números y símbolos.
const ALLOWED_TEXT = /^(BCN Pulse|[\s\d·✕▾▴+−—…←→]*)$/;

test("las páginas no tienen texto visible ni etiquetas accesibles escritas a mano", () => {
  const found = [];
  for (const path of PAGES) {
    const page = read(path)
      .replace(/<script[\s\S]*?<\/script>/g, "")
      .replace(/<!--[\s\S]*?-->/g, "")
      // El texto de un elemento con data-i18n lo pone i18n.js.
      .replace(/(<[^>]*\sdata-i18n="[^"]*"[^>]*>)[^<]*/g, "$1");
    for (const [, text] of page.matchAll(/>([^<]+)</g)) {
      if (!ALLOWED_TEXT.test(text.trim())) found.push(`${path}: «${text.trim()}»`);
    }
    for (const [tag] of page.matchAll(/<[a-z][^>]*>/g)) {
      const translated = new Set([...(tag.match(/data-i18n-attr="([^"]+)"/)?.[1].split(",") ?? [])].map((entry) => entry.split(":")[0]));
      for (const [, attribute] of tag.matchAll(/\s(aria-label|placeholder|title|alt|content)="[^"]*"/g)) {
        if (attribute === "content" && !/name="description"/.test(tag)) continue;
        if (!translated.has(attribute)) found.push(`${path}: ${attribute} en ${tag}`);
      }
    }
  }
  assert.deepEqual(found, []);
});

// Nombres técnicos que no se muestran: teclas, tipos de geometría, cabeceras HTTP, errores internos.
const TECHNICAL_STRINGS = new Set(["Escape", "Enter", "ArrowDown", "ArrowUp", "LineString", "MultiLineString", "Content-Type", "POST", "Layer unavailable"]);

// Las partes fijas de una plantilla: cada hueco ${…} pasa a ser "0" (sus literales se revisan aparte).
function staticText(literal) {
  let text = "";
  let depth = 0;
  for (let index = 0; index < literal.length; index += 1) {
    const char = literal[index];
    if (depth === 0 && char === "$" && literal[index + 1] === "{") {
      depth = 1;
      index += 1;
      text += "0";
    } else if (depth > 0) {
      if (char === "{") depth += 1;
      if (char === "}") depth -= 1;
    } else {
      text += char;
    }
  }
  return text;
}

// Parece texto para una persona: letras no ASCII (á, ç, l·l), una palabra en mayúscula o dos
// palabras corrientes. Selectores, clases CSS, consultas de medios, rutas y ficheros no lo parecen.
function looksLikeProse(literal) {
  const text = staticText(literal);
  if (TECHNICAL_STRINGS.has(text.trim())) return false;
  if (/[À-ÿ]/.test(text) || /\b[A-Z][a-z]+\b/.test(text)) return true;
  return text.split(/\s+/).filter((word) => /^[a-z]{2,}[.,;]?$/.test(word)).length >= 2;
}

test("los scripts de las páginas no escriben texto a mano: todo pasa por i18n.js", () => {
  const found = UI_SCRIPTS.flatMap((path) => stringLiterals(read(path)).filter(looksLikeProse).map((literal) => `${path}: «${literal}»`));
  assert.deepEqual(found, []);
});
