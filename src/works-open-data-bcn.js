import { WORKS_CANONICAL_SOURCE } from "./domain.js";
import { barrios } from "./fixtures/barrios.js";

export const WORKS_OPEN_DATA_BCN_URL = "https://opendata-ajuntament.barcelona.cat/data/dataset/fd9f355f-2160-4f89-96a1-6ece3924e3bd/resource/089bcf9e-140e-4ea3-bf93-03c6260ba0f5/download";

// La fuente y el proyecto escriben distinto algún nombre ("el Poble Sec", "el Poble-sec"): solo se comparan las letras.
const lettersOf = (name) => String(name ?? "").normalize("NFD").replace(/[^a-z]/gi, "").toLowerCase();
const barrioIdByName = new Map(barrios.map(({ id, name }) => [lettersOf(name), id]));

const textOf = (value) => String(value ?? "").trim() || null;
// "AAAA-MM-DD 00:00:00": la fuente publica el día, sin hora.
const dayOf = (value) => textOf(value)?.slice(0, 10) ?? null;

// Todo lo que la fuente no da por terminado: "En execució" y "Aturada".
const FINISHED = "Finalitzada";
const REQUIRED_FIELDS = ["codi", "estat", "nom_barri", "geometria_wgs84"];
// Los que solo usa Open Data BCN: "codi" también puede ser el identificador de una fuente propia.
const OWN_FIELDS = REQUIRED_FIELDS.filter((field) => field !== "codi");

// Basta un campo propio en alguna fila: si falta otro, es el mismo esquema con un cambio y hay que rechazarlo.
export function isOpenDataBcnWorks(payload) {
  return Array.isArray(payload) && payload.some((row) => OWN_FIELDS.some((field) => field in Object(row)));
}

// WKT "POLYGON ((lon lat, …), (hueco…))" o "MULTIPOLYGON (((…)), …)" como lista de polígonos.
function polygonsOf(wkt) {
  const [, multiple, body] = String(wkt ?? "").match(/^(MULTI)?POLYGON\s*(\(\(.*\)\))$/) ?? [];
  if (!body) return [];
  const coordinates = JSON.parse(body.replaceAll("(", "[").replaceAll(")", "]").replace(/(-?[\d.]+) (-?[\d.]+)/g, "[$1,$2]"));
  return multiple ? coordinates : [coordinates];
}

const edgesOf = (ring) => ring.slice(1).map((point, index) => [ring[index], point]);
const areaOf = ([outline]) => Math.abs(edgesOf(outline).reduce((sum, [[x1, y1], [x2, y2]]) => sum + x1 * y2 - x2 * y1, 0));

/*
 * Un punto de dentro de la obra, en su parte mayor. El centro no sirve: en una calle curva, o en una
 * obra repartida por la ciudad, cae donde no hay obra. Se corta el polígono a media altura y se toma
 * el centro del tramo interior más ancho.
 */
function positionOf(wkt) {
  const [polygon] = polygonsOf(wkt).sort((a, b) => areaOf(b) - areaOf(a));
  if (!polygon) return null;
  const latitudes = polygon[0].map(([, latitude]) => latitude);
  const latitude = (Math.min(...latitudes) + Math.max(...latitudes)) / 2;
  const crossings = polygon.flatMap(edgesOf)
    .filter(([[, y1], [, y2]]) => (y1 > latitude) !== (y2 > latitude))
    .map(([[x1, y1], [x2, y2]]) => x1 + (latitude - y1) * (x2 - x1) / (y2 - y1))
    .sort((a, b) => a - b);
  const spans = crossings.flatMap((west, index) => index % 2 ? [] : [{ west, east: crossings[index + 1] }]);
  const [widest] = spans.sort((a, b) => (b.east - b.west) - (a.east - a.west));
  return widest ? { longitude: (widest.west + widest.east) / 2, latitude } : null;
}

// Las filas con el mismo código son la misma obra: la fuente la repite por cada Barrio y Distrito al que afecta.
function rowsByWork(rows) {
  const works = new Map();
  for (const row of rows) {
    if (row.estat !== FINISHED) works.set(row.codi, [...(works.get(row.codi) ?? []), row]);
  }
  return [...works.values()];
}

/*
 * Traduce obres_espai_public.json (esquema 2025+) al formato que entiende normalizeWorksFeed.
 * El fichero no lleva su hora: `publishedAt` es la que da la fuente al servirlo. `omitted` identifica
 * las obras sin posición ni Barrio publicado, que no se pueden mostrar en ningún sitio, para registrarlas.
 */
export function worksFeedFromOpenDataBcn(rows, { source = WORKS_CANONICAL_SOURCE, publishedAt = null } = {}) {
  if (!Array.isArray(rows) || !rows.length || !rows.every((row) => REQUIRED_FIELDS.every((field) => field in Object(row)))) {
    throw new Error("Unexpected works file format");
  }
  const observations = rowsByWork(rows).map((repeated) => {
    const [row] = repeated;
    const position = positionOf(row.geometria_wgs84);
    return {
      officialId: row.codi,
      location: textOf(row.ubicacio),
      title: textOf(row.titol),
      description: textOf(row.descripcio),
      startDate: dayOf(row.data_inici),
      endDate: dayOf(row.data_fi),
      url: textOf(row.url_web_obres),
      barrioIds: [...new Set(repeated.map(({ nom_barri: name }) => barrioIdByName.get(lettersOf(name))).filter(Boolean))],
      latitude: position?.latitude ?? null,
      longitude: position?.longitude ?? null,
      observedAt: publishedAt,
      publishedAt
    };
  });
  return {
    source,
    publishedAt,
    observations,
    omitted: observations.filter(({ latitude, barrioIds }) => latitude === null && !barrioIds.length).map(({ officialId }) => officialId)
  };
}
