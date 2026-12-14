import { readFileSync } from "node:fs";
import { TRAFFIC_CANONICAL_SOURCE } from "./domain.js";
import { madridInstants } from "./madrid-time.js";

export const TRAFFIC_OPEN_DATA_BCN_URL = "https://opendata-ajuntament.barcelona.cat/data/dataset/8319c2b1-4c21-4962-9acd-6db4c5ff1148/resource/2d456eb5-4ea6-4f68-9794-2f3f1a58a933/download";

// Nombre y trazado de cada Tramo: transit_relacio_trams.csv de Open Data BCN (CC BY 4.0), versión del
// 2026-07-23, consultada el 2026-12-14. Tiene tres columnas: "Tram", "Descripció" y "Coordenades" (lon,lat,lon,lat…).
const catalogue = new Map(readFileSync(new URL("./fixtures/transit-relacio-trams-2026-07-23.csv", import.meta.url), "utf8")
  .trim().split(/\r?\n/).slice(1)
  .map((line) => {
    const [, id, name, coordinates] = line.match(/^(\d+),"([^"]*)","([^"]*)"$/);
    const numbers = coordinates.split(",").map(Number);
    const points = Array.from({ length: numbers.length / 2 }, (_, index) => numbers.slice(index * 2, index * 2 + 2));
    return [id, { name, geometry: { type: "LineString", coordinates: points } }];
  }));

// Códigos de la ficha oficial: 0 sin datos, 1 muy fluido, 2 fluido, 3 denso, 4 muy denso, 5 congestión
// y 6 cortado. Ni 0 ni un código desconocido dan estado (docs/metodologia.md).
const NO_DATA = "0";
const STATES = Object.freeze({ 1: "fluido", 2: "fluido", 3: "denso", 4: "denso", 5: "congestionado", 6: "cortado" });

// Margen para un reloj del servidor algo atrasado respecto al de la fuente.
const CLOCK_SKEW_MS = 5 * 60 * 1000;

// AAAAMMDDHHMMSS en hora de Barcelona, sin zona. La hora que se repite al atrasar el reloj es ambigua:
// se toma la segunda, salvo que al descargar el fichero (`now`) todavía no haya llegado.
// Una hora que no existe o que está en el futuro no es válida.
function publicationTime(stamp, now) {
  const [, year, month, day, hour, minute, second] = stamp.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/).map(Number);
  const valid = new Date(Date.UTC(year, month - 1, day, hour, minute, second)).toISOString().replace(/\D/g, "").startsWith(stamp);
  const instants = valid ? madridInstants(year, month, day, hour, minute, second) : [];
  const instant = instants.findLast((candidate) => candidate <= now + CLOCK_SKEW_MS);
  if (instant === undefined) throw new Error(`Invalid traffic publication time: ${stamp}`);
  return new Date(instant).toISOString();
}

// Una sola línea que no encaje invalida el fichero: es un cambio de formato o una descarga cortada.
function parseRow(line) {
  const [, tramoId, stamp, code] = line.match(/^(\d+)#(\d{14})#([^#]*)#[^#]*$/) ?? [];
  if (!tramoId) throw new Error("Unexpected traffic file format");
  return { tramoId, stamp, code };
}

/*
 * Traduce TRAMS_TRAMS.dat (idTram#AAAAMMDDHHMMSS#estatActual#estatPrevist) al formato que entiende
 * normalizeTrafficFeed. Solo llegan los Tramos con estado y geometría; `omitted` identifica los que
 * se quedan fuera por un hueco del catálogo o un código desconocido, para registrarlos.
 */
export function trafficFeedFromOpenDataBcn(dat, { source = TRAFFIC_CANONICAL_SOURCE, now = Date.now() } = {}) {
  const rows = String(dat).trim().split(/\r?\n/).map(parseRow)
    .map(({ tramoId, stamp, code }) => ({ tramoId, code, publishedAt: publicationTime(stamp, now) }));
  return {
    source,
    publishedAt: rows.map(({ publishedAt }) => publishedAt).sort().at(-1),
    observations: rows.filter(({ tramoId, code }) => catalogue.has(tramoId) && STATES[code])
      .map(({ tramoId, code, publishedAt }) => ({ tramoId, ...catalogue.get(tramoId), state: STATES[code], observedAt: publishedAt, publishedAt })),
    omitted: {
      withoutGeometry: rows.filter(({ tramoId }) => !catalogue.has(tramoId)).map(({ tramoId }) => tramoId),
      unknownStates: rows.filter(({ code }) => code !== NO_DATA && !STATES[code]).map(({ tramoId, code }) => ({ tramoId, code }))
    }
  };
}
