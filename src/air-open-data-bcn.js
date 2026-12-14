import { AIR_CANONICAL_SOURCE } from "./domain.js";
import { airStations } from "./fixtures/air-stations.js";

export const AIR_OPEN_DATA_BCN_URL = "https://opendata-ajuntament.barcelona.cat/data/dataset/0582a266-ea06-4cc5-a219-913b22484e40/resource/c2032e7c-10ee-4c69-84d3-9e8caf9ca97a/download";

// El CSV no trae unidades: son las del catálogo oficial contaminants-estacions-mesura-qualitat-aire,
// por código (SO2, CO, NO2, PM2,5, PM10 y O3). El resto del feed (NO, NOx, equipos duplicados,
// medidas internas) no interviene en el ICQA y no se traduce.
const UNITS = Object.freeze({ 1: "µg/m³", 6: "mg/m³", 8: "µg/m³", 9: "µg/m³", 10: "µg/m³", 14: "µg/m³" });

const REQUIRED_COLUMNS = ["ESTACIO", "CODI_CONTAMINANT", "ANY", "MES", "DIA", "H01", "V01", "H24", "V24"];

const madridClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "Europe/Madrid", hourCycle: "h23",
  year: "numeric", month: "numeric", day: "numeric", hour: "numeric"
});

function madridOffsetMs(instant) {
  const parts = Object.fromEntries(madridClock.formatToParts(instant).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour) - instant;
}

// La fuente publica horas de reloj de Barcelona, sin zona; H24 es la medianoche del día siguiente.
// Devuelve null para la hora que no existe al adelantar el reloj. Al atrasarlo, la hora repetida
// es ambigua en la fuente y se toma la segunda.
function madridInstant(year, month, day, hour) {
  const clock = Date.UTC(year, month - 1, day, hour);
  const instant = clock - madridOffsetMs(clock - madridOffsetMs(clock));
  return instant + madridOffsetMs(instant) === clock ? new Date(instant).toISOString() : null;
}

function parseRows(csv) {
  const [header = "", ...lines] = String(csv).replace(/^﻿/, "").trim().split(/\r?\n/);
  const columns = header.split(",");
  if (!REQUIRED_COLUMNS.every((name) => columns.includes(name))) throw new Error("Unexpected air quality CSV format");
  return lines.map((line) => {
    const cells = line.split(",");
    return Object.fromEntries(columns.map((name, index) => [name, cells[index] ?? ""]));
  });
}

// Solo cuentan las horas que la fuente marca como validadas (V). La hora de la lectura es la única
// que publica la fuente, así que también es su hora publicada.
function validatedReadings(row, measurement) {
  return Array.from({ length: 24 }, (_, index) => String(index + 1).padStart(2, "0")).flatMap((hour) => {
    const value = row[`H${hour}`];
    if (value === "" || row[`V${hour}`] !== "V") return [];
    const readingTime = madridInstant(Number(row.ANY), Number(row.MES), Number(row.DIA), Number(hour));
    return readingTime ? [{ ...measurement, value, observedAt: readingTime, publishedAt: readingTime }] : [];
  });
}

/*
 * Traduce el CSV horario de Open Data BCN al formato que entiende
 * normalizeAirQualityFeed. Solo traduce: clasificar y decidir qué lectura
 * sigue siendo actual es cosa del dominio.
 */
export function airFeedFromOpenDataBcn(csv, { source = AIR_CANONICAL_SOURCE } = {}) {
  const observations = parseRows(csv).flatMap((row) => {
    const station = airStations[Number(row.ESTACIO)];
    const magnitud = Number(row.CODI_CONTAMINANT);
    if (!station || !UNITS[magnitud]) return [];
    const measurement = { ...station, magnitud, unit: UNITS[magnitud], basis: "1h" };
    const readings = validatedReadings(row, measurement);
    // Sin lecturas validadas, la estación sigue en el mapa, sin datos.
    return readings.length ? readings : [{ ...measurement, value: null, observedAt: null }];
  });
  const publishedAt = observations.map((reading) => reading.publishedAt).filter(Boolean).sort().at(-1);
  if (!publishedAt) throw new Error("Air quality CSV without validated readings");
  return { source, publishedAt, observations };
}
