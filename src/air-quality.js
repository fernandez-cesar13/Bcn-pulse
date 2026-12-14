export const ICQA_TABLE_VERSION = "icqa-generalitat-2022-consulted-2026-11-30";

export const AIR_CALCULATED_PROVENANCE = "BCN Pulse calculó la categoría ICQA a partir de concentraciones oficiales. No es una categoría publicada por la Generalitat. Los datos pueden ser provisionales y cambiar si la fuente revisa la concentración.";

export const AIR_HOURLY_AVERAGE_LIMITATION = "PM10, PM2,5 y O₃ horarios no clasifican: la fuente no define la ventana de la media.";

const CATEGORIES = Object.freeze([
  { id: "bona", rank: 1, productLabel: "buena", alertsAirBad: false, es: "Buena", ca: "Bona", icon: "1" },
  { id: "raonablement-bona", rank: 2, productLabel: "buena", alertsAirBad: false, es: "Razonablemente buena", ca: "Raonablement bona", icon: "2" },
  { id: "regular", rank: 3, productLabel: "regular", alertsAirBad: false, es: "Regular", ca: "Regular", icon: "3" },
  { id: "desfavorable", rank: 4, productLabel: "mala", alertsAirBad: true, es: "Desfavorable", ca: "Desfavorable", icon: "4" },
  { id: "molt-desfavorable", rank: 5, productLabel: "mala", alertsAirBad: true, es: "Muy desfavorable", ca: "Molt desfavorable", icon: "5" },
  { id: "extremadament-desfavorable", rank: 6, productLabel: "mala", alertsAirBad: true, es: "Extremadamente desfavorable", ca: "Extremadament desfavorable", icon: "6" }
]);

const ABSENCE = Object.freeze({
  "no-es-mesura": { es: "No se mide", ca: "No es mesura", icon: "–" },
  "sense-dades": { es: "Sin datos", ca: "Sense dades", icon: "?" }
});

const BY_TEXT = Object.freeze({
  NO2: "NO2",
  PM10: "PM10",
  "PM2.5": "PM2.5",
  O3: "O3",
  SO2: "SO2",
  CO: "CO",
  C6H6: "C6H6",
  H2S: "H2S"
});

const BY_MAGNITUD = Object.freeze({
  8: "NO2",
  10: "PM10",
  9: "PM2.5",
  14: "O3",
  1: "SO2",
  6: "CO",
  30: "C6H6",
  65: "H2S"
});

const HOURLY = new Set(["NO2", "SO2", "CO", "C6H6", "H2S"]);
const AVERAGE_24H = new Set(["PM10", "PM2.5"]);
const AVERAGE_8H = new Set(["O3"]);

const THRESHOLDS = Object.freeze({
  NO2: bands([[0, 40, "bona"], [41, 90, "raonablement-bona"], [91, 120, "regular"], [121, 230, "desfavorable"], [231, 340, "molt-desfavorable"], [340, "extremadament-desfavorable"]]),
  SO2: bands([[0, 100, "bona"], [101, 200, "raonablement-bona"], [201, 350, "regular"], [351, 500, "desfavorable"], [501, 750, "molt-desfavorable"], [750, "extremadament-desfavorable"]]),
  CO: bands([[0, 2, "bona"], [3, 5, "raonablement-bona"], [6, 10, "regular"], [11, 20, "desfavorable"], [21, 50, "molt-desfavorable"], [50, "extremadament-desfavorable"]]),
  C6H6: bands([[0, 5, "bona"], [6, 10, "raonablement-bona"], [11, 20, "regular"], [21, 50, "desfavorable"], [51, 100, "molt-desfavorable"], [100, "extremadament-desfavorable"]]),
  H2S: bands([[0, 25, "bona"], [26, 50, "raonablement-bona"], [51, 100, "regular"], [101, 200, "desfavorable"], [201, 500, "molt-desfavorable"], [500, "extremadament-desfavorable"]]),
  PM10: bands([[0, 20, "bona"], [21, 40, "raonablement-bona"], [41, 50, "regular"], [51, 100, "desfavorable"], [101, 150, "molt-desfavorable"], [150, "extremadament-desfavorable"]]),
  "PM2.5": bands([[0, 10, "bona"], [11, 20, "raonablement-bona"], [21, 25, "regular"], [26, 50, "desfavorable"], [51, 75, "molt-desfavorable"], [75, "extremadament-desfavorable"]]),
  O3: bands([[0, 50, "bona"], [51, 100, "raonablement-bona"], [101, 130, "regular"], [131, 240, "desfavorable"], [241, 380, "molt-desfavorable"], [380, "extremadament-desfavorable"]])
});

const PUBLISHED_CATEGORY_FIELDS = ["category", "qualityCategory", "qualitat", "indexCategory"];
const PUBLISHED_INDEX_FIELDS = ["index", "airQualityIndex", "ica", "valueIndex"];
const BAD_AIR_LABELS = new Set(["mala", "dolenta", "bad", "desfavorable", "molt-desfavorable", "extremadament-desfavorable"]);

function bands(ranges) {
  return Object.freeze(ranges.map(([min, max, category]) => (
    category === undefined
      ? Object.freeze({ above: min, category: max })
      : Object.freeze({ min, max, category })
  )));
}

function categoryById(id) {
  return CATEGORIES.find((category) => category.id === id) ?? null;
}

// Categorías ICQA publicadas, de mejor a peor.
export const AIR_CATEGORY_IDS = Object.freeze(CATEGORIES.map(({ id }) => id));

// Categoría ICQA publicada con su orden oficial (1 = Bona), o null si no es una categoría publicada.
export function officialAirCategory(category) {
  const official = categoryById(String(category ?? "").trim().toLowerCase());
  return official ? { id: official.id, rank: official.rank } : null;
}

function firstValue(record, names) {
  return names.map((name) => record?.[name]).find((value) => value !== undefined && value !== null && value !== "");
}

function normalizePollutantText(value) {
  return String(value)
    .trim()
    .toUpperCase()
    .replaceAll("₂", "2")
    .replaceAll("₃", "3")
    .replaceAll("₆", "6")
    .replaceAll("₅", "5")
    .replaceAll(" ", "")
    .replaceAll(",", ".");
}

export function pollutantIdFromSource({ contaminant, magnitud } = {}) {
  if (contaminant !== undefined && contaminant !== null && String(contaminant).trim() !== "") {
    return BY_TEXT[normalizePollutantText(contaminant)] ?? null;
  }
  if (magnitud === undefined || magnitud === null || magnitud === "") return null;
  const code = Number(magnitud);
  return Number.isInteger(code) ? BY_MAGNITUD[code] ?? null : null;
}

function hasPollutantIdentity(record) {
  return (record?.contaminant !== undefined && record?.contaminant !== null && String(record.contaminant).trim() !== "")
    || (record?.pollutant !== undefined && record?.pollutant !== null && String(record.pollutant).trim() !== "")
    || (record?.contaminante !== undefined && record?.contaminante !== null && String(record.contaminante).trim() !== "")
    || (record?.magnitud !== undefined && record?.magnitud !== null && record?.magnitud !== "")
    || (record?.magnitude !== undefined && record?.magnitude !== null && record?.magnitude !== "");
}

function acceptedUnitKind(unit) {
  const folded = String(unit ?? "")
    .trim()
    .toLowerCase()
    .replaceAll(" ", "")
    .replaceAll("µ", "u")
    .replaceAll("μ", "u")
    .replaceAll("³", "3");
  if (folded === "ug/m3") return "ug";
  if (folded === "mg/m3") return "mg";
  return null;
}

function unitAccepted(pollutantId, unit) {
  const kind = acceptedUnitKind(unit);
  if (pollutantId === "CO") return kind === "mg";
  return kind === "ug";
}

function normalizeBasis(value) {
  if (value === undefined || value === null || value === "") return null;
  const text = String(value).trim().toLowerCase().normalize("NFD").replaceAll(/\p{M}/gu, "");
  if (/24\s*h|24\s*hora|media\s*24|mean-?24|24-hour/.test(text)) return "24h";
  if (/(^|[^0-9])8\s*h|8\s*hora|media\s*8|mean-?8|8-hour/.test(text)) return "8h";
  if (/1\s*h|1\s*hora|hourly|horaria|horari/.test(text)) return "1h";
  return "other";
}

function requiredBasis(pollutantId) {
  if (HOURLY.has(pollutantId)) return "1h";
  if (AVERAGE_24H.has(pollutantId)) return "24h";
  if (AVERAGE_8H.has(pollutantId)) return "8h";
  return null;
}

function parseConcentration(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;
  if (/^[+-]?\d+$/.test(text)) return Number(text);
  if (/^[+-]?\d+\.\d+$/.test(text)) return Number(text);
  if (/^[+-]?\d+,\d+$/.test(text)) return Number(text.replace(",", "."));
  return null;
}

function classifyConcentration(pollutantId, value) {
  const table = THRESHOLDS[pollutantId];
  if (!table || value === null || value < 0) return null;
  for (const band of table) {
    if (band.above !== undefined) {
      if (value > band.above) return band.category;
      continue;
    }
    if (value >= band.min && value <= band.max) return band.category;
  }
  return null;
}

export function isOfficialAirSource(source) {
  if (source === undefined || source === null || source === "") return false;
  const value = String(source);
  return value.includes("qualitat-aire-detall-bcn")
    || value.includes("gencat.cat")
    || value.includes("transparenciacatalunya.cat")
    || value.includes("tasf-thgu");
}

function isManual(record) {
  return /manual/i.test(String(record?.tipus_estacio ?? record?.stationType ?? record?.tipus ?? ""));
}

function isForecast(record) {
  if (record?.forecast === true || record?.pronostic === true || record?.previsio === true) return true;
  return /pronost|previs/i.test(String(record?.tipus_dada ?? record?.kind ?? ""));
}

function isManualDataset(source) {
  return String(source ?? "").includes("qg74-87s9");
}

function publishedCategory(record) {
  return firstValue(record, PUBLISHED_CATEGORY_FIELDS) ?? null;
}

function publishedIndex(record) {
  const value = firstValue(record, PUBLISHED_INDEX_FIELDS);
  return value === undefined ? null : value;
}

function stationIdentity(record) {
  const stationId = firstValue(record, ["stationId", "station_id", "codi_eoi", "codi", "id"]);
  const name = firstValue(record, ["name", "stationName", "nom_estacio", "nom", "estacio"]) ?? "Estación sin nombre";
  const latitude = Number(firstValue(record, ["latitude", "lat", "latitud", "y"]));
  const longitude = Number(firstValue(record, ["longitude", "lon", "lng", "longitud", "x"]));
  return {
    stationId: stationId === undefined ? "" : String(stationId),
    name,
    latitude: Number.isFinite(latitude) ? latitude : null,
    longitude: Number.isFinite(longitude) ? longitude : null
  };
}

function feedRows(feed) {
  if (Array.isArray(feed)) return feed;
  const rows = feed?.observations ?? feed?.data?.observations ?? feed?.data ?? [];
  return Array.isArray(rows) ? rows : [];
}

function hourKey(date, hour) {
  return `${date}T${String(hour).padStart(2, "0")}`;
}

function civilDate(value) {
  const text = String(value ?? "");
  const match = text.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : null;
}

function isTasfRow(row) {
  return Object.keys(row ?? {}).some((key) => /^h([01]\d|2[0-4])$/i.test(key));
}

function readingFromFields(row, { value, unit, basis, observedAt, hourKey: slot, present, hourlyAverageRow = false }) {
  const contaminant = firstValue(row, ["contaminant", "pollutant", "contaminante"]);
  const magnitud = firstValue(row, ["magnitud", "magnitude"]);
  const pollutantId = pollutantIdFromSource({ contaminant, magnitud });
  return {
    ...stationIdentity(row),
    contaminant: contaminant ?? null,
    magnitud: magnitud ?? null,
    pollutantId,
    identified: hasPollutantIdentity(row) || pollutantId !== null,
    value,
    unit: unit ?? null,
    basis,
    observedAt: observedAt ?? null,
    publishedAt: row.publishedAt ?? null,
    hourKey: slot ?? observedAt ?? "",
    present,
    hourlyAverageRow,
    publishedCategory: publishedCategory(row),
    index: publishedIndex(row),
    manual: isManual(row),
    forecast: isForecast(row)
  };
}

function explicitReadings(row) {
  const values = row.values ?? row.pollutants;
  if (values && typeof values === "object" && !Array.isArray(values)) {
    return Object.entries(values).map(([contaminant, item]) => {
      const reading = typeof item === "object" && item !== null ? item : { value: item };
      return readingFromFields({ ...row, contaminant, magnitud: reading.magnitud ?? row.magnitud }, {
        value: reading.value ?? reading.valor ?? null,
        unit: reading.unit ?? reading.unitats ?? row.unit ?? row.unitats ?? null,
        basis: reading.basis ?? reading.base ?? reading.temporalBasis ?? row.basis ?? row.base ?? null,
        observedAt: reading.observedAt ?? row.observedAt ?? row.observed_at ?? null,
        present: true
      });
    });
  }
  if (!hasPollutantIdentity(row)) {
    return [readingFromFields(row, {
      value: null,
      unit: null,
      basis: null,
      observedAt: firstValue(row, ["observedAt", "observed_at", "timestamp", "data"]) ?? null,
      present: false
    })];
  }
  return [readingFromFields(row, {
    value: firstValue(row, ["value", "valor", "concentracio", "concentration"]) ?? null,
    unit: firstValue(row, ["unit", "unitats", "units", "unidad"]) ?? null,
    basis: firstValue(row, ["basis", "base", "temporalBasis", "base_temporal"]) ?? null,
    observedAt: firstValue(row, ["observedAt", "observed_at", "timestamp"]) ?? null,
    present: true
  })];
}

function tasfReadings(row) {
  const date = civilDate(firstValue(row, ["data", "date", "fecha"])) ?? "";
  const unit = firstValue(row, ["unitats", "unit", "units", "unidad"]) ?? null;
  const readings = [];
  for (let hour = 1; hour <= 24; hour += 1) {
    const key = `h${String(hour).padStart(2, "0")}`;
    const rawKey = Object.keys(row).find((name) => name.toLowerCase() === key);
    if (!rawKey || !(rawKey in row)) continue;
    const slot = date ? hourKey(date, hour) : key;
    const observedAt = date ? `${date}T${hour === 24 ? "24" : String(hour).padStart(2, "0")}:00:00` : null;
    readings.push(readingFromFields(row, {
      value: row[rawKey],
      unit,
      basis: "1h",
      observedAt,
      hourKey: slot,
      present: true,
      hourlyAverageRow: true
    }));
  }
  if (readings.length) return readings;
  return [readingFromFields(row, {
    value: null,
    unit,
    basis: "1h",
    observedAt: date || null,
    hourKey: date,
    present: true,
    hourlyAverageRow: true
  })];
}

function expandRow(row) {
  return isTasfRow(row) ? tasfReadings(row) : explicitReadings(row);
}

function basisAllows(reading) {
  const required = requiredBasis(reading.pollutantId);
  const basis = normalizeBasis(reading.basis);
  if (!required) return false;
  if (basis === "other") return false;
  if (basis === null) return required === "1h" && !reading.hourlyAverageRow;
  if (reading.hourlyAverageRow && required !== "1h") return false;
  return basis === required;
}

function classifyReading(reading) {
  if (!reading.pollutantId || reading.manual || reading.forecast) {
    return { category: null, excludedHourlyAverage: false };
  }
  const required = requiredBasis(reading.pollutantId);
  const basis = normalizeBasis(reading.basis);
  const hourlyAverageExcluded = reading.hourlyAverageRow && required !== "1h";
  if (!basisAllows(reading) || !unitAccepted(reading.pollutantId, reading.unit)) {
    return { category: null, excludedHourlyAverage: hourlyAverageExcluded };
  }
  const value = parseConcentration(reading.value);
  if (value === null) return { category: null, excludedHourlyAverage: hourlyAverageExcluded };
  return {
    category: classifyConcentration(reading.pollutantId, value),
    excludedHourlyAverage: hourlyAverageExcluded,
    value,
    unit: reading.unit,
    pollutantId: reading.pollutantId
  };
}

function productFromPublished(category) {
  const id = String(category ?? "").trim().toLowerCase();
  const official = categoryById(id);
  if (official) return official.productLabel;
  if (["buena", "bona", "good"].includes(id)) return "buena";
  if (id === "regular") return "regular";
  if (BAD_AIR_LABELS.has(id)) return "mala";
  return null;
}

function alertsFromPublished(category) {
  const id = String(category ?? "").trim().toLowerCase();
  return categoryById(id)?.alertsAirBad === true || BAD_AIR_LABELS.has(id);
}

function stationKey(reading) {
  if (reading.stationId) return `id:${reading.stationId}`;
  return `geo:${reading.name}:${reading.latitude}:${reading.longitude}`;
}

function chosenSlot(readings) {
  const slots = new Map();
  for (const reading of readings) {
    const key = reading.hourKey || "";
    if (!slots.has(key)) slots.set(key, []);
    slots.get(key).push(reading);
  }
  const ordered = [...slots.keys()].sort();
  let chosen = null;
  for (const key of ordered) {
    if (classifySlot(slots.get(key)).category) chosen = key;
  }
  if (chosen === null) {
    for (const key of ordered) {
      if (slots.get(key).some((reading) => reading.pollutantId && reading.present)) chosen = key;
    }
  }
  return { slots, chosen, ordered };
}

function valuesAt(slotReadings) {
  const values = {};
  for (const reading of slotReadings) {
    const parsed = parseConcentration(reading.value);
    if (parsed === null) continue;
    const key = reading.pollutantId ?? (reading.contaminant ? String(reading.contaminant) : null);
    if (!key || values[key]) continue;
    values[key] = { value: parsed, unit: reading.unit ?? null };
  }
  return values;
}

function classifySlot(slotReadings) {
  const classified = [];
  let excludedHourlyAverage = false;
  for (const reading of slotReadings) {
    const result = classifyReading(reading);
    if (result.excludedHourlyAverage) excludedHourlyAverage = true;
    if (!result.category) continue;
    classified.push({ ...result, rank: categoryById(result.category).rank });
  }
  if (!classified.length) return { category: null, determinants: [], excludedHourlyAverage };
  const worst = Math.max(...classified.map((item) => item.rank));
  const determinants = [];
  for (const item of classified) {
    if (item.rank === worst && !determinants.includes(item.pollutantId)) determinants.push(item.pollutantId);
  }
  return { category: classified.find((item) => item.rank === worst).category, determinants, excludedHourlyAverage };
}

function classifyStation(readings, source) {
  const identity = readings.find((reading) => reading.latitude !== null && reading.longitude !== null) ?? readings[0];
  const canonical = isOfficialAirSource(source) && !isManualDataset(source);
  const published = canonical ? readings.map((reading) => reading.publishedCategory).find(Boolean) ?? null : null;
  const ignoredForeignCategory = source && !canonical
    ? readings.map((reading) => reading.publishedCategory).find(Boolean) ?? null
    : null;
  const index = readings.map((reading) => reading.index).find((value) => value !== undefined && value !== null && value !== "") ?? null;
  const manual = readings.some((reading) => reading.manual);
  const forecast = readings.some((reading) => reading.forecast);
  const automatic = readings.filter((reading) => !reading.manual && !reading.forecast);
  const { slots, chosen } = chosenSlot(automatic);
  const slotReadings = chosen === null ? [] : slots.get(chosen);
  const calculated = classifySlot(slotReadings);
  const measuresEight = automatic.some((reading) => reading.pollutantId);
  const measuresOther = automatic.some((reading) => reading.identified && !reading.pollutantId);
  const limitations = [];
  if (calculated.excludedHourlyAverage || automatic.some((reading) => normalizeBasis(reading.basis) === "1h" && reading.pollutantId && requiredBasis(reading.pollutantId) !== "1h")) {
    limitations.push(AIR_HOURLY_AVERAGE_LIMITATION);
  }
  if (manual && !automatic.some((reading) => reading.pollutantId)) limitations.push("Estación manual: el ICQA no se calcula con captadores manuales.");
  if (forecast && !automatic.some((reading) => reading.pollutantId)) limitations.push("El pronóstico no es una observación medida.");

  let category = null;
  let classificationSource = "none";
  let determinants = [];
  let tableVersion = null;
  let provenance = null;
  let classificationDiscrepancy = null;

  if (published) {
    category = published;
    classificationSource = "published";
    if (calculated.category && String(published).trim().toLowerCase() !== calculated.category) {
      classificationDiscrepancy = {
        published,
        calculated: calculated.category,
        tableVersion: ICQA_TABLE_VERSION
      };
    }
  } else if (calculated.category) {
    category = calculated.category;
    classificationSource = "calculated";
    determinants = calculated.determinants;
    tableVersion = ICQA_TABLE_VERSION;
    provenance = AIR_CALCULATED_PROVENANCE;
  } else if (measuresEight) {
    category = "sense-dades";
  } else if (measuresOther) {
    category = "no-es-mesura";
  }

  const official = categoryById(String(category ?? "").trim().toLowerCase());
  const observedAt = slotReadings.find((reading) => reading.observedAt)?.observedAt ?? null;
  const publishedAt = slotReadings.find((reading) => reading.publishedAt)?.publishedAt ?? null;
  return {
    stationId: identity.stationId,
    name: identity.name,
    latitude: identity.latitude,
    longitude: identity.longitude,
    category,
    productLabel: official?.productLabel ?? productFromPublished(category),
    index,
    values: valuesAt(slotReadings.length ? slotReadings : automatic),
    determinants,
    observedAt,
    ...(publishedAt ? { publishedAt } : {}),
    tableVersion,
    provenance,
    limitations,
    alertsAirBad: official ? official.alertsAirBad : alertsFromPublished(category),
    classificationSource,
    ...(classificationDiscrepancy ? { classificationDiscrepancy } : {}),
    ...(ignoredForeignCategory ? { ignoredForeignCategory } : {})
  };
}

export function observationsFromAirFeed(feed) {
  const source = Array.isArray(feed) ? null : feed?.source ?? null;
  const blocked = isManualDataset(source);
  const grouped = new Map();
  for (const row of feedRows(feed)) {
    for (const reading of expandRow(row)) {
      if (reading.latitude === null || reading.longitude === null) continue;
      const key = stationKey(reading);
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(reading);
    }
  }
  return [...grouped.values()].map((readings) => {
    if (!blocked) return classifyStation(readings, source);
    return {
      ...classifyStation(readings.map((reading) => ({ ...reading, publishedCategory: null })), null),
      category: null,
      productLabel: null,
      determinants: [],
      tableVersion: null,
      provenance: null,
      alertsAirBad: false,
      classificationSource: "none",
      limitations: ["El ICQA no se calcula con captadores manuales."]
    };
  });
}

function productText(label, language) {
  if (label === "buena") return language === "ca" ? "bona" : "buena";
  if (label === "mala") return language === "ca" ? "dolenta" : "mala";
  if (label === "regular") return "regular";
  return null;
}

export function describeAirCategory(category, language = "es") {
  const lang = language === "ca" ? "ca" : "es";
  const id = category === undefined || category === null || String(category).trim() === ""
    ? null
    : String(category).trim().toLowerCase();
  const official = id ? categoryById(id) : null;
  if (official) {
    const name = official[lang];
    const semaphore = productText(official.productLabel, lang);
    const text = name.toLocaleLowerCase(lang) === semaphore.toLocaleLowerCase(lang) ? name : `${name} · ${semaphore}`;
    return {
      id: official.id,
      name,
      productLabel: official.productLabel,
      productText: semaphore,
      icon: official.icon,
      text,
      hasText: true,
      hasIcon: true
    };
  }
  const absence = id ? ABSENCE[id] : null;
  if (absence) {
    return {
      id,
      name: absence[lang],
      productLabel: null,
      productText: null,
      icon: absence.icon,
      text: absence[lang],
      hasText: true,
      hasIcon: true
    };
  }
  if (id) {
    const published = String(category).trim();
    const productLabel = productFromPublished(published);
    return {
      id: null,
      name: published,
      productLabel,
      productText: productText(productLabel, lang),
      icon: productLabel === "buena" ? "✓" : productLabel === "regular" ? "!" : productLabel === "mala" ? "×" : "?",
      text: published,
      hasText: true,
      hasIcon: true
    };
  }
  const missing = lang === "ca" ? "Categoria no publicada" : "Categoría no publicada";
  return {
    id: null,
    name: missing,
    productLabel: null,
    productText: null,
    icon: "?",
    text: missing,
    hasText: true,
    hasIcon: true
  };
}

export function airReadingActivatesBadAlert(observation) {
  if (!observation || typeof observation !== "object") return false;
  if (observation.alertsAirBad === true) return true;
  if (observation.alertsAirBad === false) return false;
  const category = String(observation.category ?? "").trim().toLowerCase();
  const product = String(observation.productLabel ?? "").trim().toLowerCase();
  return BAD_AIR_LABELS.has(category) || product === "mala";
}
