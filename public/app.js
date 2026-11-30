import { barrios } from "../src/fixtures/barrios.js";
import { createMapProjection } from "../src/map.js";
import { createSelectionStore, createPublicDataSeam, DATA_STATUS, describeDataStatus, describeAirCategory, BICING_REFRESH_INTERVAL_MS, createNeighborhoodSummary, buildNeighborhoodHistory, buildLayerCsv, filterAirObservationsByBarrio, filterBicingObservationsByBarrio, filterTrafficObservationsByBarrio, filterWorksObservationsByBarrio } from "../src/domain.js";
import { createLanguageStore, translate } from "../src/i18n.js";

const store = createSelectionStore();
const languageStore = createLanguageStore();
let language = languageStore.read();
const t = (key) => translate(language, key);
function applyLanguage() {
  document.documentElement.lang = language;
  document.querySelectorAll("[data-i18n]").forEach((element) => { element.textContent = t(element.dataset.i18n); });
  document.querySelectorAll("[data-i18n-attr]").forEach((element) => {
    element.dataset.i18nAttr.split(",").forEach((entry) => {
      const [attribute, key] = entry.split(":");
      element.setAttribute(attribute, t(key));
    });
  });
  document.title = t("app.title");
}
applyLanguage();
const languageSelect = document.querySelector("#language");
languageSelect.value = language;
languageSelect.addEventListener("change", () => {
  language = languageStore.write(languageSelect.value);
  applyLanguage();
  layers = [[t("layer.bicing"), "bicing"], [t("layer.air"), "air"], [t("layer.traffic"), "traffic"], [t("layer.works"), "works"]];
  historyNames = { bicing: t("layer.bicing"), air: t("layer.air"), traffic: t("layer.traffic"), works: t("layer.works") };
  if (store.read()) render(store.read());
});
const select = document.querySelector("#barrio");
const summary = document.querySelector("#summary");
let layers = [
  [t("layer.bicing"), "bicing"], [t("layer.air"), "air"], [t("layer.traffic"), "traffic"], [t("layer.works"), "works"]
];
const seam = createPublicDataSeam();
const mapProjection = createMapProjection(barrios);
let bicingResult = null;
let airResult = null;
let trafficResult = null;
let worksResult = null;
let bicingTimer = null;
const resultFor = (layer) => ({ bicing: bicingResult, air: airResult, traffic: trafficResult, works: worksResult }[layer]);

function filteredExportResult(layer, barrio) {
  const result = resultFor(layer) ?? { status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null, source: null };
  const filter = { bicing: filterBicingObservationsByBarrio, air: filterAirObservationsByBarrio, traffic: filterTrafficObservationsByBarrio, works: filterWorksObservationsByBarrio }[layer];
  return filter(result, barrio);
}

function elementLabel(item) {
  return item.name ?? item.location ?? item.tramoId ?? item.stationId ?? item.officialId ?? "Elemento";
}

function updateExportElements() {
  const layer = document.querySelector("#export-layer").value;
  const barrio = barrios.find((item) => item.id === store.read());
  const element = document.querySelector("#export-element");
  element.replaceChildren(new Option("Todos", ""));
  if (!barrio) return;
  const result = filteredExportResult(layer, barrio);
  result.observations.forEach((item, index) => element.append(new Option(elementLabel(item), String(index))));
}

function restrictElement(result, elementIndex) {
  if (elementIndex === "") return result;
  const observation = result.observations[Number(elementIndex)];
  return { ...result, observations: observation ? [observation] : [] };
}

function restrictPeriod(result, from, to) {
  if (!from && !to) return result;
  const start = from ? Date.parse(from) : -Infinity;
  const end = to ? Date.parse(to) + 24 * 60 * 60 * 1000 - 1 : Infinity;
  return { ...result, observations: result.observations.filter((item) => {
    const time = Date.parse(item.observedAt ?? item.publishedAt ?? "");
    return Number.isFinite(time) && time >= start && time <= end;
  }) };
}

function downloadFile(content, filename, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function exportImage(layer, barrio, result, from, to) {
  const lines = [
    `BCN Pulse · ${barrio.name}`,
    `Capa: ${layer}`,
    `Periodo: ${from ?? "inicio"} — ${to ?? "fin"}`,
    `Fuente canónica: ${result.source ?? "No publicada"}`,
    `Hora publicada: ${result.publishedAt ?? "No disponible"}`,
    ...result.observations.map((item) => `${elementLabel(item)} · Hora publicada: ${item.publishedAt ?? "sin hora publicada"} · Hora de captura (interna): ${item.capturedAt ?? "no disponible"} · ${item.state ?? item.category ?? item.description ?? item.value ?? Object.entries(item.values ?? {}).map(([key, value]) => `${key}: ${value?.value ?? value}${value?.unit ? ` ${value.unit}` : ""}`).join(", ")}`)
  ];
  const escaped = lines.map((line, index) => `<text x="24" y="${34 + index * 24}">${line.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")}</text>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${Math.max(120, 58 + lines.length * 24)}" viewBox="0 0 900 ${Math.max(120, 58 + lines.length * 24)}"><rect width="100%" height="100%" fill="#f7f8f3"/><g font-family="Arial,sans-serif" font-size="16" fill="#17211b">${escaped}</g></svg>`;
  downloadFile(svg, `bcn-pulse-${barrio.id}-${layer}.svg`, "image/svg+xml;charset=utf-8");
}

async function exportCurrentSelection(kind) {
  const barrio = barrios.find((item) => item.id === store.read());
  if (!barrio) {
    document.querySelector("#export-note").textContent = "Selecciona un Barrio antes de exportar.";
    return;
  }
  const layer = document.querySelector("#export-layer").value;
  if (!resultFor(layer)) {
    document.querySelector("#export-note").textContent = "Cargando los datos de la Capa…";
    await loadAllLayers();
  }
  const result = restrictElement(filteredExportResult(layer, barrio), document.querySelector("#export-element").value);
  const from = document.querySelector("#export-from").value || null;
  const to = document.querySelector("#export-to").value || null;
  const periodResult = restrictPeriod(result, from, to);
  if (kind === "csv") {
    downloadFile(buildLayerCsv({ barrio, layer, result: periodResult, from: null, to: null }), `bcn-pulse-${barrio.id}-${layer}.csv`, "text/csv;charset=utf-8");
    document.querySelector("#export-note").textContent = "CSV descargado con la consulta filtrada y su Procedencia.";
  } else {
    exportImage(layer, barrio, periodResult, from, to);
    document.querySelector("#export-note").textContent = "Imagen descargada en formato SVG.";
  }
}

for (const district of [...new Set(barrios.map((barrio) => barrio.district))]) {
  const group = document.createElement("optgroup");
  group.label = district;
  barrios.filter((barrio) => barrio.district === district).forEach((barrio) => {
    const option = new Option(barrio.name, barrio.id);
    group.append(option);
  });
  select.append(group);
}

function render(id, isRemembered = false) {
  const barrio = barrios.find((item) => item.id === id);
  if (!barrio) return;
  select.value = barrio.id;
  document.querySelector("#map-label").textContent = barrio.name;
  document.querySelector("#selected-name").textContent = barrio.name;
  document.querySelector("#selected-district").textContent = barrio.district;
  document.querySelector("#geometry-version").textContent = `Geometría ${barrio.geometryVersion}`;
  document.querySelector("#geometry-version").title = `Fuente: ${barrio.geometrySource}`;
  document.querySelector("#remembered").textContent = isRemembered ? "Tu última selección se ha recuperado en este dispositivo." : "Selección guardada solo en este dispositivo.";
  summary.hidden = false;
  document.querySelector("#data-grid").replaceChildren(...layers.map(([name, layer]) => {
    const card = document.createElement("article");
    card.className = "data-card unavailable";
    card.innerHTML = `<span class="data-icon" aria-hidden="true">—</span><div><h3>${name}</h3><p>${describeDataStatus({ status: DATA_STATUS.UNAVAILABLE })}</p><small>No hay observaciones para mostrar.</small></div>`;
      const resultPromise = layer === "bicing" && bicingResult
        ? Promise.resolve(bicingResult)
        : layer === "air" && airResult
          ? Promise.resolve(airResult)
        : layer === "traffic" && trafficResult
          ? Promise.resolve(trafficResult)
        : layer === "works" && worksResult
          ? Promise.resolve(worksResult)
        : seam.query({ barrioId: barrio.id, layer });
      resultPromise.then((result) => {
      const displayResult = layer === "bicing"
        ? filterBicingObservationsByBarrio(result, barrio)
        : layer === "air" ? filterAirObservationsByBarrio(result, barrio)
          : layer === "traffic" ? filterTrafficObservationsByBarrio(result, barrio)
            : layer === "works" ? filterWorksObservationsByBarrio(result, barrio) : result;
      card.classList.toggle("stale", displayResult.status === DATA_STATUS.STALE);
      card.querySelector("p").textContent = describeDataStatus(displayResult);
       card.querySelector("small").textContent = displayResult.observations.length
         ? `${displayResult.observations.length} ${layer === "traffic" ? "Tramo(s)" : layer === "works" ? "obra(s)" : "estación(es)"} · ${displayResult.publishedAt ?? "sin hora publicada"} · ${displayResult.source ?? "Fuente canónica no publicada"}`
         : "No hay observaciones para mostrar.";
      if (layer === "bicing") renderBicingMarkers(result, displayResult);
      if (layer === "air") renderAirMarkers(displayResult);
       if (layer === "traffic") renderTraffic(displayResult);
       if (layer === "works") renderWorks(displayResult);
       renderSummaryCards(barrio);
     });
     return card;
   }));
  updateExportElements();
  refreshHistory(barrio);
}

function layerStateLabel(layer) {
  return { empty: "Sin elementos activos", unavailable: "Datos no disponibles", available: "Elementos activos", stale: "Datos desactualizados" }[layer] ?? layer;
}

function renderSummaryCards(barrio) {
  const summaryData = createNeighborhoodSummary({
    barrio, bicing: bicingResult, air: airResult, traffic: trafficResult, works: worksResult
  });
  document.querySelector("#data-grid").replaceChildren(...[
    ["Bicing", "bicing", summaryData.bicing],
    ["Calidad del aire", "air", summaryData.air],
    ["Tráfico", "traffic", summaryData.traffic],
    ["Obras activas", "works", summaryData.works]
  ].map(([name, layer, data]) => {
    const card = document.createElement("article");
    card.className = `data-card ${data.status}`;
    const icon = document.createElement("span");
    icon.className = "data-icon";
    icon.textContent = layer === "bicing" ? "🚲" : layer === "air" ? "◌" : layer === "traffic" ? "↝" : "⌂";
    const content = document.createElement("div");
    const heading = document.createElement("h3");
    heading.textContent = name;
    const state = document.createElement("p");
    state.textContent = layerStateLabel(data.state);
    content.append(heading, state);
    if (data.state === "available" || data.state === "empty" || data.state === "stale") {
      const detail = document.createElement("div");
      detail.className = "summary-detail";
      if (layer === "bicing") detail.textContent = data.state === "empty"
        ? "No hay estaciones activas en este barrio."
        : `${data.stationCount} estaciones (agregado) · ${data.bikes} bicicletas · ${data.docksAvailable} anclajes`;
      if (layer === "traffic") detail.textContent = data.state === "empty"
        ? "No hay tramos activos en este barrio."
        : `${data.total} tramos · ${Object.entries(data.byState).map(([key, count]) => `${count} ${key}`).join(" · ")}`;
      if (layer === "air") {
        detail.textContent = data.state === "empty" ? "No hay estaciones relevantes." : data.stations
          .map((station) => {
            const presentation = describeAirCategory(station.category, language);
            return `${presentation.icon} ${station.name}: ${presentation.text}${station.isReference ? ` (${formatDistance(station.distanceKm)} fuera del barrio)` : ""}`;
          })
          .join(" · ");
      }
      if (layer === "works") detail.textContent = data.state === "empty" ? "No hay obras activas." : data.items
        .map((work) => `${work.location ?? "Ubicación no publicada"} · ${work.description ?? "Descripción no publicada"} · Inicio: ${work.startDate ?? "no publicado"} · Fin: ${work.endDate ?? "no publicado"} · Afectación: ${work.impacts?.join(" y ") || "no publicada"}`)
        .join(" · ");
      if (data.state === "stale" && !data.observations.length) detail.textContent = "La fuente no confirma elementos activos actualmente.";
      content.append(detail);
    }
    const published = document.createElement("small");
    published.textContent = `${data.status === DATA_STATUS.STALE ? "⚠ Dato desactualizado · " : ""}Publicado: ${publishedLabel(data.publishedAt)}`;
    content.append(published);
    card.append(icon, content);
    return card;
  }));
}

let historyNames = { bicing: t("layer.bicing"), air: t("layer.air"), traffic: t("layer.traffic"), works: t("layer.works") };
const historyUnits = { bicing: "bicicletas y anclajes", air: "categoría ICQA", traffic: "estado categórico", works: "cambios publicados" };

function historyValueLabel(layer, value) {
  if (layer === "bicing") return `mec. ${value.mechanicalBikes ?? "—"} · eléct. ${value.electricBikes ?? "—"} · ancl. ${value.docksAvailable ?? "—"}`;
  return value ?? "cambio publicado";
}

function historyChart(history) {
  if (history.layer === "works") return "";
  if (history.layer === "traffic") return categoricalHistoryChart(history);
  const width = 520, height = 140, padding = 18;
  const metrics = history.layer === "bicing"
    ? ["mechanicalBikes", "electricBikes", "docksAvailable"]
    : ["value"];
  const valueFor = (point, metric) => history.layer === "bicing"
    ? Number(point.value?.[metric])
    : Number(point.value);
  const values = history.series.flatMap((series) => series.points.flatMap((point) => metrics.map((metric) => valueFor(point, metric))));
  const finite = values.filter(Number.isFinite);
  if (!finite.length) return `<div class="history-empty">La fuente publica estados categóricos, no una escala numérica.</div>`;
  const min = Math.min(...finite), max = Math.max(...finite) === min ? min + 1 : Math.max(...finite);
  const timeFor = (point) => Date.parse(point.publishedAt ?? "");
  const dates = history.series.flatMap((series) => series.points.map(timeFor)).filter(Number.isFinite);
  const first = Math.min(...dates), last = Math.max(...dates) === first ? first + 1 : Math.max(...dates);
  const lines = history.series.flatMap((series) => metrics.map((metric) => {
    const segments = [];
    let segment = [];
    series.points.forEach((point, index) => {
      const value = valueFor(point, metric);
      const time = timeFor(point);
      const previousTime = index ? timeFor(series.points[index - 1]) : time;
      if (!Number.isFinite(value) || !Number.isFinite(time) || time - previousTime > 60 * 60 * 1000) {
        if (segment.length > 1) segments.push(segment.join(" "));
        segment = [];
        return;
      }
      segment.push(`${padding + (time - first) / (last - first) * (width - padding * 2)},${height - padding - (value - min) / (max - min) * (height - padding * 2)}`);
    });
    if (segment.length > 1) segments.push(segment.join(" "));
    return segments;
  }).flat()).filter(Boolean);
  return `<svg class="history-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Serie histórica"><line x1="${padding}" y1="${height - padding}" x2="${width - padding}" y2="${height - padding}" stroke="#dce2d9"/><g>${lines.map((line) => `<polyline points="${line}"/>`).join("")}</g></svg>`;
}

function categoricalHistoryChart(history) {
  const width = 520, height = 140, left = 92, right = 18;
  const lanes = ["fluido", "denso", "congestionado", "cortado"];
  const dates = history.series.flatMap((series) => series.points.map((point) => Date.parse(point.publishedAt ?? ""))).filter(Number.isFinite);
  if (!dates.length) return `<div class="history-empty">La fuente no publica observaciones fechadas.</div>`;
  const first = Math.min(...dates), last = Math.max(...dates) === first ? first + 1 : Math.max(...dates);
  const yFor = (state) => {
    const lane = lanes.indexOf(state);
    return lane < 0 ? null : 18 + lane * 31;
  };
  const lines = history.series.flatMap((series) => {
    let segments = [], segment = [];
    series.points.forEach((point, index) => {
      const y = yFor(point.value);
      const time = Date.parse(point.publishedAt ?? "");
      const previousTime = index ? Date.parse(series.points[index - 1].publishedAt ?? "") : time;
      if (y === null || !Number.isFinite(time) || time - previousTime > 60 * 60 * 1000) {
        if (segment.length > 1) segments.push(segment.join(" "));
        segment = [];
        return;
      }
      segment.push(`${left + (time - first) / (last - first) * (width - left - right)},${y}`);
    });
    if (segment.length > 1) segments.push(segment.join(" "));
    return segments;
  });
  const labels = lanes.map((lane, index) => `<text x="4" y="${18 + index * 31 + 4}" font-size="9">${lane}</text>`).join("");
  return `<svg class="history-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Histórico categórico por Tramo">${labels}${lanes.map((_, index) => `<line x1="${left}" y1="${18 + index * 31}" x2="${width - right}" y2="${18 + index * 31}" stroke="#dce2d9"/>`).join("")}${lines.map((line) => `<polyline points="${line}"/>`).join("")}</svg>`;
}

function renderHistory(history, barrio) {
  const section = document.querySelector("#history");
  const grid = document.querySelector("#history-grid");
  section.hidden = false;
  document.querySelector("#history-title").textContent = barrio.name;
  grid.replaceChildren(...Object.entries(history).map(([layer, data]) => {
    const card = document.createElement("article");
    card.className = `history-card ${layer === "works" ? "history-works" : ""}`;
    const title = document.createElement("h3");
    title.textContent = historyNames[layer];
    const meta = document.createElement("p");
    meta.textContent = data.hasHistory ? `${data.series.length} serie(s) · ${historyUnits[layer]}` : "Este Barrio no tiene histórico disponible.";
    card.append(title, meta);
    if (!data.hasHistory) {
      const empty = document.createElement("div");
      empty.className = "history-empty";
      empty.textContent = "Este Barrio no tiene histórico disponible para esta Capa.";
      card.append(empty);
      return card;
    }
    if (layer !== "works") {
      const chart = document.createElement("div");
      chart.innerHTML = historyChart(data);
      card.append(chart.firstElementChild);
    }
    data.series.forEach((series) => {
      const item = document.createElement("div");
      item.className = `history-series ${layer === "works" ? "history-event" : ""}`;
      const values = series.points.map((point) => `Hora publicada: ${point.publishedAt ?? "sin hora publicada"} · ${historyValueLabel(layer, point.value)} · ${point.origin === "captured" ? `capturado por BCN Pulse (${point.capturedAt ?? "hora interna no disponible"})` : "histórico publicado"}${point.limitations?.length ? ` · Limitaciones: ${point.limitations.join("; ")}` : ""}`).join(" · ");
      item.innerHTML = `<strong></strong><small></small>`;
      item.querySelector("strong").textContent = series.label;
      item.querySelector("small").textContent = values;
      card.append(item);
    });
    if (data.gaps.length) {
      const gap = document.createElement("p");
      gap.className = "history-gap";
      gap.textContent = `${data.gaps.length} hueco(s) de datos conservado(s); no se han interpolado.`;
      card.append(gap);
    }
    const provenance = document.createElement("p");
    provenance.className = "history-meta";
    const limitations = data.provenance.limitations?.length ? ` · Limitaciones: ${data.provenance.limitations.join("; ")}` : "";
    provenance.textContent = `Procedencia: ${data.provenance.source ?? "no publicada"} · Hora publicada: ${data.provenance.publishedAt ?? "no disponible"}${limitations}`;
    card.append(provenance);
    return card;
  }));
}

async function refreshHistory(barrio) {
  const histories = {};
  for (const layer of Object.keys(historyNames)) {
    try {
      const response = await fetch(`/api/history?layer=${layer}&barrio=${encodeURIComponent(barrio.id)}`);
      const result = await response.json();
      histories[layer] = buildNeighborhoodHistory({ barrio, layer, result });
    } catch {
      histories[layer] = buildNeighborhoodHistory({ barrio, layer, result: resultFor(layer) ?? { observations: [], status: DATA_STATUS.UNAVAILABLE } });
    }
  }
  if (store.read() === barrio.id) renderHistory(histories, barrio);
}

function published(value) {
  return value === null || value === undefined || value === "" ? "No publicado" : value;
}

function publishedLabel(value) {
  return value === null || value === undefined || value === "" ? "hora no disponible" : value;
}

function renderWorks(selectedResult) {
  const container = document.querySelector("#works-markers");
  const details = document.querySelector("#works-details");
  container.replaceChildren();
  details.replaceChildren();
  details.hidden = !document.querySelector("#works-toggle").checked || !selectedResult?.observations?.length;
  if (details.hidden) return;
  selectedResult.observations.forEach((work) => {
    const item = document.createElement("article");
    item.className = `work ${work.isNew ? "work-new" : ""}`;
    const impact = work.impacts.length ? work.impacts.join(" y ") : "No publicado";
    item.innerHTML = `<strong>${published(work.location)}</strong><span>${published(work.description)}</span><span>Inicio: ${published(work.startDate)} · Fin: ${published(work.endDate)}</span><span>Afectación: ${impact}</span><small>${work.isNew ? "Obra nueva · " : ""}${selectedResult.status === DATA_STATUS.STALE ? "⚠ Dato desactualizado · " : ""}${published(work.publishedAt ?? selectedResult.publishedAt)} · ${published(selectedResult.source)}</small>`;
    details.append(item);
    if (work.latitude === null || work.longitude === null) return;
    const marker = document.createElement("button");
    marker.className = "work-marker";
    const position = mapProjection.project([work.longitude, work.latitude]);
    marker.style.left = `${position.x}%`;
    marker.style.top = `${position.y}%`;
    marker.textContent = work.isNew ? "N" : "•";
    marker.title = `${published(work.location)}: ${published(work.description)}`;
    marker.setAttribute("aria-label", marker.title);
    container.append(marker);
  });
}

function formatDistance(distanceKm) {
  return distanceKm < 1 ? `${Math.round(distanceKm * 1000)} m` : `${distanceKm.toFixed(1)} km`;
}

function formatAirValues(values) {
  return Object.entries(values ?? {}).map(([key, value]) => {
    if (value && typeof value === "object") return `${key}: ${value.value ?? "—"}${value.unit ? ` ${value.unit}` : ""}`;
    return `${key}: ${value}`;
  }).join(" · ");
}

function renderAirMarkers(selectedResult) {
  const container = document.querySelector("#air-markers");
  const details = document.querySelector("#air-details");
  container.replaceChildren();
  details.replaceChildren();
  details.hidden = !document.querySelector("#air-toggle").checked || !selectedResult?.observations?.length;
  if (details.hidden) return;
  selectedResult.observations.forEach((station) => {
    const presentation = describeAirCategory(station.category, language);
    const item = document.createElement("article");
    item.className = `air-station air-${presentation.id ?? "unknown"}`;
    const name = document.createElement("strong");
    name.textContent = station.name;
    const categoryLine = document.createElement("span");
    categoryLine.className = "air-category";
    const icon = document.createElement("span");
    icon.className = "air-category-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = presentation.icon;
    const label = document.createElement("span");
    const indexText = station.index !== null && station.index !== undefined && station.index !== ""
      ? ` · índice ${station.index}`
      : "";
    label.textContent = `${presentation.text}${indexText}`;
    categoryLine.append(icon, label);
    const values = document.createElement("span");
    const reference = station.isReference ? ` · estación cercana (${formatDistance(station.distanceKm)}) · zona de referencia` : "";
    values.textContent = `${formatAirValues(station.values) || "Valores no publicados"}${reference}`;
    const meta = document.createElement("small");
    const determinants = station.determinants?.length ? `Determinan la categoría: ${station.determinants.join(", ")}` : null;
    const tableVersion = station.tableVersion ? `Tabla ${station.tableVersion}` : null;
    const extra = [determinants, tableVersion, station.provenance, ...(station.limitations ?? [])].filter(Boolean).join(" · ");
    meta.textContent = `${selectedResult.status === DATA_STATUS.STALE ? "⚠ Dato desactualizado · " : ""}${station.observedAt ?? selectedResult.publishedAt ?? "sin hora publicada"} · ${selectedResult.source ?? "Fuente canónica no publicada"}${extra ? ` · ${extra}` : ""}`;
    item.append(name, categoryLine, values, meta);
    details.append(item);
    const marker = document.createElement("button");
    marker.type = "button";
    marker.className = `air-marker air-${presentation.id ?? "unknown"}`;
    const position = mapProjection.project([station.longitude, station.latitude]);
    marker.style.left = `${position.x}%`;
    marker.style.top = `${position.y}%`;
    marker.textContent = presentation.icon;
    const accessible = `${station.name}: ${presentation.text}${station.isReference ? ` · zona de referencia, a ${formatDistance(station.distanceKm)}` : ""}`;
    marker.title = accessible;
    marker.setAttribute("aria-label", accessible);
    container.append(marker);
  });
}

function renderTraffic(selectedResult) {
  const svg = document.querySelector("#traffic-segments");
  const details = document.querySelector("#traffic-details");
  svg.replaceChildren();
  details.replaceChildren();
  details.hidden = !document.querySelector("#traffic-toggle").checked || !selectedResult?.observations?.length;
  if (details.hidden) return;
  selectedResult.observations.forEach((tramo) => {
    const item = document.createElement("article");
    item.className = `traffic-tramo traffic-${tramo.state}`;
    item.innerHTML = `<strong>${tramo.name}</strong><span>Estado: ${tramo.state}</span><small>${selectedResult.status === DATA_STATUS.STALE ? "⚠ Dato desactualizado · " : ""}${selectedResult.publishedAt ?? "sin hora publicada"} · ${selectedResult.source ?? "Fuente canónica no publicada"}</small>`;
    details.append(item);
    const coordinates = tramo.geometry?.type === "LineString" ? tramo.geometry.coordinates : [];
    if (coordinates.length < 2) return;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
    line.setAttribute("points", coordinates.map((coordinate) => {
      const position = mapProjection.project(coordinate);
      return `${position.x},${position.y}`;
    }).join(" "));
    line.setAttribute("class", `traffic-line traffic-${tramo.state}`);
    line.setAttribute("aria-label", `${tramo.name}: ${tramo.state}`);
    svg.append(line);
  });
}

async function refreshAir() {
  try {
    const response = await fetch("/api/air");
    airResult = await response.json();
  } catch {
    if (!airResult) airResult = { status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null, source: null };
  }
  const selected = store.read();
  if (selected) render(selected);
}

async function refreshTraffic() {
  try {
    const response = await fetch("/api/traffic");
    trafficResult = await response.json();
  } catch {
    if (!trafficResult) trafficResult = { status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null, source: null };
  }
  const selected = store.read();
  const barrio = selected && barrios.find((item) => item.id === selected);
  renderTraffic(barrio ? filterTrafficObservationsByBarrio(trafficResult, barrio) : trafficResult);
}

async function refreshWorks() {
  try {
    const response = await fetch("/api/works");
    worksResult = await response.json();
  } catch {
    if (!worksResult) worksResult = { status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null, source: null };
  }
  const selected = store.read();
  if (selected) render(selected);
}

function renderBicingMarkers(result, selectedResult = result) {
  const container = document.querySelector("#bicing-markers");
  const details = document.querySelector("#bicing-details");
  container.replaceChildren();
  details.replaceChildren();
  details.hidden = !document.querySelector("#bicing-toggle").checked || !selectedResult?.observations?.length;
  if (details.hidden) return;
  selectedResult.observations.forEach((station) => {
    const item = document.createElement("article");
    item.className = "bicing-station";
    item.innerHTML = `<strong>${station.name}</strong><span>${station.mechanicalBikes} mecánicas · ${station.electricBikes} eléctricas · ${station.docksAvailable} anclajes</span><small>${selectedResult.publishedAt ?? "sin hora publicada"} · ${selectedResult.source ?? "Fuente canónica no publicada"}</small>`;
    details.append(item);
  });
  const groups = new Map();
  result.observations.forEach((station) => {
    const position = mapProjection.project([station.longitude, station.latitude]);
    const left = Math.round(position.x);
    const top = Math.round(position.y);
    const key = `${left},${top}`;
    groups.set(key, [...(groups.get(key) ?? []), station]);
  });
  groups.forEach((stations, key) => {
    const [left, top] = key.split(",");
    const marker = document.createElement("button");
    marker.className = "bicing-marker";
    marker.style.left = `${left}%`;
    marker.style.top = `${top}%`;
    const details = stations.map((station) => `${station.name}: ${station.mechanicalBikes} mecánicas · ${station.electricBikes} eléctricas · ${station.docksAvailable} anclajes · ${bicingResult.publishedAt ?? "sin hora publicada"} · ${bicingResult.source ?? "Fuente canónica no publicada"}`).join("\n");
    marker.title = stations.length > 1 ? `${stations.length} estaciones Bicing\n${details}` : details;
    marker.setAttribute("aria-label", marker.title);
    marker.textContent = stations.length > 1 ? stations.length : "🚲";
    marker.addEventListener("click", () => {
      marker.title = details;
    });
    container.append(marker);
  });
}

async function refreshBicing() {
  try {
    const response = await fetch("/api/bicing");
    bicingResult = await response.json();
  } catch {
    if (!bicingResult) bicingResult = { status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null, source: null };
  }
  const selected = store.read();
  if (selected) render(selected);
  renderBicingMarkers(bicingResult, selected ? filterBicingObservationsByBarrio(bicingResult, barrios.find((barrio) => barrio.id === selected)) : bicingResult);
}

async function loadAllLayers() {
  const requests = [
    ["bicing", "/api/bicing"],
    ["air", "/api/air"],
    ["traffic", "/api/traffic"],
    ["works", "/api/works"]
  ];
  await Promise.all(requests.map(async ([layer, url]) => {
    if (resultFor(layer)) return;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error("Layer unavailable");
      const result = await response.json();
      if (layer === "bicing") bicingResult = result;
      if (layer === "air") airResult = result;
      if (layer === "traffic") trafficResult = result;
      if (layer === "works") worksResult = result;
    } catch {
      const unavailable = { status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null, source: null };
      if (layer === "bicing") bicingResult = unavailable;
      if (layer === "air") airResult = unavailable;
      if (layer === "traffic") trafficResult = unavailable;
      if (layer === "works") worksResult = unavailable;
    }
  }));
  const selected = store.read();
  if (selected) render(selected);
}

function drawOfficialMap() {
  const svg = document.querySelector("#barrio-map");
  const ringsFor = (geometry) => geometry.type === "Polygon" ? geometry.coordinates : geometry.coordinates.flat();
  barrios.forEach(({ geometry, name }) => ringsFor(geometry).forEach((ring) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", `M ${ring.map((coordinate) => {
      const position = mapProjection.project(coordinate);
      return `${position.x.toFixed(2)},${position.y.toFixed(2)}`;
    }).join(" L ")} Z`);
    path.setAttribute("aria-label", name);
    svg.append(path);
  }));
}
drawOfficialMap();

select.addEventListener("change", () => {
  if (!select.value) return;
  store.write(select.value);
  render(select.value);
  loadAllLayers();
});

document.querySelector("#bicing-toggle").addEventListener("change", async (event) => {
  if (event.target.checked && !bicingResult) await refreshBicing();
  const selected = store.read();
  renderBicingMarkers(bicingResult, selected ? filterBicingObservationsByBarrio(bicingResult, barrios.find((barrio) => barrio.id === selected)) : bicingResult);
  if (event.target.checked && !bicingTimer) bicingTimer = setInterval(refreshBicing, BICING_REFRESH_INTERVAL_MS);
  if (!event.target.checked && bicingTimer) {
    clearInterval(bicingTimer);
    bicingTimer = null;
  }
});

document.querySelector("#air-toggle").addEventListener("change", async (event) => {
  if (event.target.checked && !airResult) await refreshAir();
  const selected = store.read();
  const barrio = selected && barrios.find((item) => item.id === selected);
  renderAirMarkers(barrio ? filterAirObservationsByBarrio(airResult, barrio) : airResult);
});

document.querySelector("#traffic-toggle").addEventListener("change", async (event) => {
  if (event.target.checked && !trafficResult) await refreshTraffic();
  const selected = store.read();
  const barrio = selected && barrios.find((item) => item.id === selected);
  renderTraffic(barrio ? filterTrafficObservationsByBarrio(trafficResult, barrio) : trafficResult);
});

document.querySelector("#works-toggle").addEventListener("change", async (event) => {
  if (event.target.checked && !worksResult) await refreshWorks();
  const selected = store.read();
  const barrio = selected && barrios.find((item) => item.id === selected);
  renderWorks(barrio ? filterWorksObservationsByBarrio(worksResult, barrio) : worksResult);
});

document.querySelector("#locate").addEventListener("click", () => {
  const note = document.querySelector("#location-note");
  if (!navigator.geolocation) { note.textContent = "Este dispositivo no ofrece ubicación. Puedes elegir el barrio manualmente."; return; }
  note.textContent = "Solicitando permiso…";
  navigator.geolocation.getCurrentPosition(() => { note.textContent = "Ubicación recibida. Elige el barrio que quieras consultar."; }, () => { note.textContent = "No hemos podido acceder a tu ubicación. Puedes elegir el barrio manualmente."; });
});

document.querySelector("#alert-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const barrioId = store.read() ?? select.value;
  const note = document.querySelector("#alert-note");
  if (!barrioId) {
    note.textContent = "Selecciona un Barrio antes de crear la Alerta.";
    return;
  }
  try {
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/alerts/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: form.get("email"), condition: form.get("condition"), barrioId })
    });
    note.textContent = response.ok
      ? "Si el correo puede recibir Alertas, te enviaremos un enlace de confirmación."
      : "No hemos podido procesar la solicitud.";
  } catch {
    note.textContent = "No hemos podido procesar la solicitud.";
  }
});

document.querySelector("#export-csv").addEventListener("click", () => exportCurrentSelection("csv"));
document.querySelector("#export-image").addEventListener("click", () => exportCurrentSelection("image"));
document.querySelector("#export-layer").addEventListener("change", updateExportElements);

const previous = store.read();
if (previous) {
  render(previous, true);
  loadAllLayers();
}
