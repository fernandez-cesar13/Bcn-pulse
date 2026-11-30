import test from "node:test";
import assert from "node:assert/strict";
import { AIR_CANONICAL_SOURCE, DATA_STATUS, describeAirCategory, normalizeAirQualityFeed } from "../src/domain.js";
import { ALERT_CONDITIONS, createAlertService } from "../src/alerts.js";
import { barrios } from "../src/fixtures/barrios.js";

function reading({ value, contaminant = "NO2", unit = "µg/m3", basis, observedAt = "2026-11-30T01:00:00", ...rest }) {
  return normalizeAirQualityFeed({
    data: [{
      stationId: "A1",
      name: "Estación Norte",
      lat: 41.4,
      lon: 2.17,
      contaminant,
      unit,
      basis,
      value,
      observedAt,
      ...rest
    }]
  }, Date.parse("2026-12-01T12:00:00Z"));
}

test("NO2 horario cae en cada categoría oficial, dentro del tramo y en los extremos impresos", () => {
  const cases = [
    [0, "bona"],
    [20, "bona"],
    [40, "bona"],
    [41, "raonablement-bona"],
    [60, "raonablement-bona"],
    [90, "raonablement-bona"],
    [91, "regular"],
    [100, "regular"],
    [120, "regular"],
    [121, "desfavorable"],
    [150, "desfavorable"],
    [230, "desfavorable"],
    [231, "molt-desfavorable"],
    [300, "molt-desfavorable"],
    [340, "molt-desfavorable"],
    [340.1, "extremadament-desfavorable"],
    [500, "extremadament-desfavorable"],
    [1000, "extremadament-desfavorable"]
  ];

  for (const [value, category] of cases) {
    assert.equal(reading({ value }).observations[0].category, category, `NO2 ${value}`);
  }
});

test("SO2, CO, C6H6 y H2S horarios usan los extremos impresos y no rellenan huecos", () => {
  const cases = [
    ["SO2", "µg/m³", [[0, "bona"], [100, "bona"], [100.5, null], [101, "raonablement-bona"], [200, "raonablement-bona"], [201, "regular"], [350, "regular"], [351, "desfavorable"], [500, "desfavorable"], [501, "molt-desfavorable"], [750, "molt-desfavorable"], [750.1, "extremadament-desfavorable"]]],
    ["CO", "mg/m3", [[0, "bona"], [2, "bona"], [2.5, null], [3, "raonablement-bona"], [5, "raonablement-bona"], [6, "regular"], [10, "regular"], [11, "desfavorable"], [20, "desfavorable"], [21, "molt-desfavorable"], [50, "molt-desfavorable"], [50.1, "extremadament-desfavorable"]]],
    ["C6H6", "ug/m3", [[0, "bona"], [5, "bona"], [5.5, null], [6, "raonablement-bona"], [10, "raonablement-bona"], [11, "regular"], [20, "regular"], [21, "desfavorable"], [50, "desfavorable"], [51, "molt-desfavorable"], [100, "molt-desfavorable"], [100.1, "extremadament-desfavorable"]]],
    ["H2S", "μg/m³", [[0, "bona"], [25, "bona"], [25.5, null], [26, "raonablement-bona"], [50, "raonablement-bona"], [51, "regular"], [100, "regular"], [101, "desfavorable"], [200, "desfavorable"], [201, "molt-desfavorable"], [500, "molt-desfavorable"], [500.1, "extremadament-desfavorable"]]]
  ];

  for (const [contaminant, unit, points] of cases) {
    for (const [value, category] of points) {
      const observation = reading({ contaminant, unit, value }).observations[0];
      assert.equal(observation.category, category ?? "sense-dades", `${contaminant} ${value}`);
      if (category === null) assert.equal(observation.productLabel, null, `${contaminant} ${value} no debe llevar semáforo`);
    }
  }
});

test("PM10, PM2.5 y O3 solo clasifican si la media ya viene identificada", () => {
  const identified = [
    ["PM10", "24h", 0, "bona"],
    ["PM10", "24h", 20, "bona"],
    ["PM10", "24h", 21, "raonablement-bona"],
    ["PM10", "24h", 50, "regular"],
    ["PM10", "24h", 51, "desfavorable"],
    ["PM10", "24h", 150, "molt-desfavorable"],
    ["PM10", "24h", 150.1, "extremadament-desfavorable"],
    ["PM10", "24h", 40, "raonablement-bona"],
    ["PM10", "24h", 41, "regular"],
    ["PM10", "24h", 100, "desfavorable"],
    ["PM10", "24h", 101, "molt-desfavorable"],
    ["PM2.5", "24 horas", 0, "bona"],
    ["PM2.5", "24 horas", 10, "bona"],
    ["PM2.5", "24 horas", 10.5, null],
    ["PM2.5", "24 horas", 11, "raonablement-bona"],
    ["PM2.5", "24 horas", 20, "raonablement-bona"],
    ["PM2.5", "24 horas", 21, "regular"],
    ["PM2.5", "24 horas", 25, "regular"],
    ["PM2.5", "24 horas", 26, "desfavorable"],
    ["PM2.5", "24 horas", 50, "desfavorable"],
    ["PM2.5", "24 horas", 51, "molt-desfavorable"],
    ["PM2.5", "24 horas", 75, "molt-desfavorable"],
    ["PM2.5", "24 horas", 75.1, "extremadament-desfavorable"],
    ["O3", "8h", 0, "bona"],
    ["O3", "8h", 50, "bona"],
    ["O3", "8h", 50.5, null],
    ["O3", "8h", 51, "raonablement-bona"],
    ["O3", "8h", 100, "raonablement-bona"],
    ["O3", "8h", 101, "regular"],
    ["O3", "8h", 130, "regular"],
    ["O3", "8 horas", 131, "desfavorable"],
    ["O3", "8 horas", 240, "desfavorable"],
    ["O3", "8 horas", 241, "molt-desfavorable"],
    ["O3", "8 horas", 380, "molt-desfavorable"],
    ["O3", "8 horas", 380.1, "extremadament-desfavorable"]
  ];
  for (const [contaminant, basis, value, category] of identified) {
    const observation = reading({ contaminant, basis, value, unit: "µg/m3" }).observations[0];
    assert.equal(observation.category, category ?? "sense-dades", `${contaminant} ${basis} ${value}`);
  }

  const hours = Object.fromEntries(Array.from({ length: 24 }, (_, index) => [`h${String(index + 1).padStart(2, "0")}`, "200"]));
  for (const contaminant of ["PM10", "PM2.5", "O3"]) {
    const result = normalizeAirQualityFeed({
      data: [{
        codi_eoi: "08019043",
        nom_estacio: "Eixample",
        latitud: "41.385",
        longitud: "2.154",
        data: "2026-11-30T00:00:00.000",
        contaminant,
        unitats: "ug/m3",
        ...hours
      }]
    }, Date.parse("2026-12-01T12:00:00Z"));
    assert.equal(result.observations[0].category, "sense-dades", contaminant);
    assert.equal(result.observations[0].productLabel, null);
    assert.equal(result.observations[0].observedAt, "2026-11-30T24:00:00");
    assert.ok(result.observations[0].limitations.some((item) => /no clasifican/i.test(item)));
  }
});

test("la hora publicada es la de la concentración usada y las partículas horarias no la tapan", () => {
  const latest = normalizeAirQualityFeed([{
    codi_eoi: "08019043",
    nom_estacio: "Eixample",
    latitud: "41.385",
    longitud: "2.154",
    data: "2026-11-30T00:00:00.000",
    contaminant: "NO2",
    unitats: "ug/m3",
    h01: "10",
    h02: "200"
  }], Date.parse("2026-12-01T12:00:00Z")).observations[0];
  assert.equal(latest.category, "desfavorable");
  assert.equal(latest.observedAt, "2026-11-30T02:00:00");

  const hours = Object.fromEntries(Array.from({ length: 24 }, (_, index) => [`h${String(index + 1).padStart(2, "0")}`, "200"]));
  const withParticles = normalizeAirQualityFeed([
    {
      codi_eoi: "08019043",
      nom_estacio: "Eixample",
      latitud: "41.385",
      longitud: "2.154",
      data: "2026-11-30T00:00:00.000",
      contaminant: "NO2",
      unitats: "ug/m3",
      h01: "10"
    },
    {
      codi_eoi: "08019043",
      nom_estacio: "Eixample",
      latitud: "41.385",
      longitud: "2.154",
      data: "2026-11-30T00:00:00.000",
      contaminant: "PM10",
      unitats: "µg/m3",
      ...hours
    }
  ]).observations[0];
  assert.equal(withParticles.category, "bona");
  assert.equal(withParticles.observedAt, "2026-11-30T01:00:00");
  assert.deepEqual(withParticles.determinants, ["NO2"]);
  assert.ok(withParticles.limitations.some((item) => /no clasifican/i.test(item)));
  assert.equal(withParticles.values.NO2.value, 10);
  assert.deepEqual(withParticles.values.PM10, { value: 200, unit: "µg/m3" });
});

test("la estación toma la categoría más desfavorable y conserva el empate", () => {
  const worst = normalizeAirQualityFeed({
    data: [
      { stationId: "A1", name: "Eixample", lat: 41.39, lon: 2.15, contaminant: "NO2", unit: "ug/m3", value: 10, observedAt: "2026-11-30T01:00:00" },
      { stationId: "A1", name: "Eixample", lat: 41.39, lon: 2.15, contaminant: "SO2", unit: "µg/m3", value: 201, observedAt: "2026-11-30T01:00:00" }
    ]
  }).observations[0];
  assert.equal(worst.category, "regular");
  assert.deepEqual(worst.determinants, ["SO2"]);

  const tie = normalizeAirQualityFeed({
    data: [
      { stationId: "A1", name: "Eixample", lat: 41.39, lon: 2.15, contaminant: "NO2", unit: "ug/m3", value: 100, observedAt: "2026-11-30T01:00:00" },
      { stationId: "A1", name: "Eixample", lat: 41.39, lon: 2.15, contaminant: "SO2", unit: "ug/m3", value: 250, observedAt: "2026-11-30T01:00:00" }
    ]
  }).observations[0];
  assert.equal(tie.category, "regular");
  assert.deepEqual(tie.determinants, ["NO2", "SO2"]);
});

test("un contaminante ausente no cambia la categoría y se reconocen los textos publicados", () => {
  const onlyNo2 = reading({ value: 40 }).observations[0];
  assert.equal(onlyNo2.category, "bona");
  assert.deepEqual(onlyNo2.determinants, ["NO2"]);

  const recognized = normalizeAirQualityFeed({
    data: [
      { stationId: "A1", name: "Eixample", lat: 41.39, lon: 2.15, contaminant: "NO2", unit: "ug/m3", value: 10, observedAt: "2026-11-30T01:00:00" },
      { stationId: "A1", name: "Eixample", lat: 41.39, lon: 2.15, contaminant: "C6H6", unit: "µg/m³", value: 6, observedAt: "2026-11-30T01:00:00" }
    ]
  }).observations[0];
  assert.equal(recognized.category, "raonablement-bona");
  assert.deepEqual(recognized.determinants, ["C6H6"]);

  const byCode = normalizeAirQualityFeed([{
    codi_eoi: "08019043",
    nom_estacio: "Eixample",
    latitud: "41.385",
    longitud: "2.154",
    data: "2026-11-30T00:00:00.000",
    magnitud: "8",
    unitats: "ug/m3",
    h01: "40"
  }]).observations[0];
  assert.equal(byCode.category, "bona");
  assert.equal(byCode.determinants[0], "NO2");
});

test("no asigna semáforo si la lectura es insuficiente o incompatible", () => {
  const noneOfEight = reading({ contaminant: "NO", value: 80, unit: "ug/m3" }).observations[0];
  assert.equal(noneOfEight.category, "no-es-mesura");
  assert.equal(noneOfEight.productLabel, null);

  const allNull = normalizeAirQualityFeed([{
    codi_eoi: "08019043",
    nom_estacio: "Eixample",
    latitud: "41.385",
    longitud: "2.154",
    data: "2026-11-30T00:00:00.000",
    contaminant: "NO2",
    unitats: "ug/m3",
    h01: null,
    h02: null
  }]).observations[0];
  assert.equal(allNull.category, "sense-dades");
  assert.equal(allNull.productLabel, null);

  assert.equal(reading({ value: -1 }).observations[0].category, "sense-dades");
  assert.equal(reading({ value: 40, unit: "ppm" }).observations[0].category, "sense-dades");
  assert.equal(reading({ value: 40, unit: "ng/m3" }).observations[0].category, "sense-dades");
  assert.equal(reading({ value: 40.5 }).observations[0].category, "sense-dades");
  assert.equal(reading({ contaminant: "CO", unit: "mg/m3", value: 2.5 }).observations[0].category, "sense-dades");
  assert.equal(reading({ contaminant: "CO", unit: "µg/m3", value: 2 }).observations[0].category, "sense-dades");
  assert.equal(reading({ value: null }).observations[0].category, "sense-dades");
  assert.notEqual(reading({ value: null }).observations[0].category, "bona");

  assert.equal(reading({ value: 40, forecast: true }).observations[0].category, null);
  assert.equal(reading({ value: 40, forecast: true }).observations[0].productLabel, null);
  const manual = reading({ value: 40, tipus_estacio: "manual" }).observations[0];
  assert.equal(manual.category, null);
  assert.equal(manual.productLabel, null);
});

test("cero es bona y null no se convierte en cero", () => {
  assert.equal(reading({ value: 0 }).observations[0].category, "bona");
  assert.equal(reading({ value: 0 }).observations[0].values.NO2.value, 0);
  const missing = reading({ value: null }).observations[0];
  assert.equal(missing.category, "sense-dades");
  assert.equal(missing.values.NO2, undefined);
});

test("conserva la categoría publicada por la fuente canónica y no adopta la de otra fuente", () => {
  const published = normalizeAirQualityFeed({
    source: AIR_CANONICAL_SOURCE,
    data: [{
      stationId: "A1",
      name: "Eixample",
      lat: 41.39,
      lon: 2.15,
      category: "bona",
      index: 72,
      contaminant: "NO2",
      unit: "ug/m3",
      value: 100,
      observedAt: "2026-11-30T01:00:00"
    }]
  }).observations[0];
  assert.equal(published.category, "bona");
  assert.equal(published.index, 72);
  assert.deepEqual(published.values.NO2, { value: 100, unit: "ug/m3" });
  assert.equal(published.classificationSource, "published");
  assert.equal(published.classificationDiscrepancy.calculated, "regular");
  assert.equal(published.tableVersion, null);

  const foreign = normalizeAirQualityFeed({
    source: "https://waqi.info/barcelona",
    data: [{
      stationId: "A1",
      name: "Eixample",
      lat: 41.39,
      lon: 2.15,
      category: "good",
      contaminant: "NO2",
      unit: "ug/m3",
      value: 100,
      observedAt: "2026-11-30T01:00:00"
    }]
  }).observations[0];
  assert.equal(foreign.category, "regular");
  assert.equal(foreign.ignoredForeignCategory, "good");
  assert.equal(foreign.index, null);

  const foreignOnly = normalizeAirQualityFeed({
    source: "https://waqi.info/barcelona",
    data: [{ stationId: "A1", name: "Eixample", lat: 41.39, lon: 2.15, category: "good", value: 14 }]
  }).observations[0];
  assert.equal(foreignOnly.category, null);
  assert.equal(foreignOnly.index, null);

  const unsourced = normalizeAirQualityFeed({
    data: [{
      stationId: "A1",
      name: "Eixample",
      lat: 41.39,
      lon: 2.15,
      category: "bona",
      contaminant: "NO2",
      unit: "ug/m3",
      value: 100,
      observedAt: "2026-11-30T01:00:00"
    }]
  }).observations[0];
  assert.equal(unsourced.category, "regular");
  assert.equal(unsourced.classificationSource, "calculated");
});

test("la categoría calculada guarda versión, hora publicada, valores y procedencia sin inventar el índice", () => {
  const observation = reading({ value: 40, unit: "ug/m3" }).observations[0];
  assert.equal(observation.category, "bona");
  assert.equal(observation.productLabel, "buena");
  assert.equal(observation.alertsAirBad, false);
  assert.equal(observation.index, null);
  assert.deepEqual(observation.values.NO2, { value: 40, unit: "ug/m3" });
  assert.equal(observation.observedAt, "2026-11-30T01:00:00");
  assert.equal(observation.tableVersion, "icqa-generalitat-2022-consulted-2026-11-30");
  assert.match(observation.provenance, /BCN Pulse calculó la categoría/);
  assert.match(observation.provenance, /No es una categoría publicada por la Generalitat/);
});

test("la etiqueta de producto y la alerta siguen la agrupación oficial", async () => {
  const groups = [
    ["bona", "buena", false],
    ["raonablement-bona", "buena", false],
    ["regular", "regular", false],
    ["desfavorable", "mala", true],
    ["molt-desfavorable", "mala", true],
    ["extremadament-desfavorable", "mala", true]
  ];
  const samples = { bona: 10, "raonablement-bona": 41, regular: 91, desfavorable: 121, "molt-desfavorable": 231, "extremadament-desfavorable": 341 };
  for (const [category, label, alerts] of groups) {
    const observation = reading({ value: samples[category] }).observations[0];
    assert.equal(observation.category, category);
    assert.equal(observation.productLabel, label);
    assert.equal(observation.alertsAirBad, alerts);
  }

  const sent = [];
  const service = createAlertService({ now: () => new Date("2026-11-30T10:00:00Z"), sendEmail: (message) => sent.push(message) });
  await service.requestAlert({ email: "ana@example.com", barrioId: barrios[0].id, condition: ALERT_CONDITIONS.AIR_BAD });
  service.verifyEmail(service.pendingVerificationTokens()[0]);
  const alert = service.activeAlerts()[0];
  await service.evaluateAndNotify({
    alertId: alert.id,
    observations: [reading({ value: 91 }).observations[0]],
    barrio: barrios[0],
    publishedAt: "2026-11-30T01:00:00",
    source: AIR_CANONICAL_SOURCE
  });
  assert.equal(sent.filter((message) => message.kind === "alert").length, 0);
  await service.evaluateAndNotify({
    alertId: alert.id,
    observations: [reading({ value: 121 }).observations[0]],
    barrio: barrios[0],
    publishedAt: "2026-11-30T01:00:00",
    source: AIR_CANONICAL_SOURCE
  });
  assert.equal(sent.filter((message) => message.kind === "alert").length, 1);
});

test("la hora 24:00 se conserva y no evita la advertencia de dato desactualizado", () => {
  const row = {
    codi_eoi: "08019043",
    nom_estacio: "Eixample",
    latitud: "41.385",
    longitud: "2.154",
    data: "2026-11-30T00:00:00.000",
    contaminant: "NO2",
    unitats: "ug/m3",
    h24: "40"
  };
  const endOfDay = new Date("2026-11-30T00:00:00");
  endOfDay.setDate(endOfDay.getDate() + 1);
  const fresh = normalizeAirQualityFeed([row], endOfDay.getTime() + 30 * 60 * 1000);
  const stale = normalizeAirQualityFeed([row], endOfDay.getTime() + 2 * 60 * 60 * 1000);

  assert.equal(fresh.observations[0].observedAt, "2026-11-30T24:00:00");
  assert.equal(fresh.observations[0].category, "bona");
  assert.equal(fresh.status, DATA_STATUS.AVAILABLE);
  assert.equal(stale.observations[0].category, "bona");
  assert.equal(stale.status, DATA_STATUS.STALE);
});

test("la presentación usa el nombre oficial y un icono, no solo el color ni solo buena", () => {
  const reasonablyGood = describeAirCategory("raonablement-bona", "es");
  assert.equal(reasonablyGood.name, "Razonablemente buena");
  assert.match(reasonablyGood.text, /Razonablemente buena/);
  assert.notEqual(reasonablyGood.text, "buena");
  assert.ok(reasonablyGood.icon);
  assert.equal(reasonablyGood.hasText, true);
  assert.equal(reasonablyGood.hasIcon, true);

  assert.equal(describeAirCategory("raonablement-bona", "ca").name, "Raonablement bona");
  assert.equal(describeAirCategory("bona", "es").text, "Buena");
  assert.equal(describeAirCategory("desfavorable", "es").icon, "4");
  assert.equal(describeAirCategory("extremadament-desfavorable", "ca").name, "Extremadament desfavorable");
  assert.equal(describeAirCategory("no-es-mesura", "es").text, "No se mide");
  assert.equal(describeAirCategory("no-es-mesura", "es").productLabel, null);
  assert.equal(describeAirCategory("sense-dades", "ca").text, "Sense dades");
  assert.equal(describeAirCategory("sense-dades", "es").productLabel, null);
  assert.equal(describeAirCategory(null, "es").text, "Categoría no publicada");
  assert.notEqual(describeAirCategory(null, "es").text, "buena");
});
