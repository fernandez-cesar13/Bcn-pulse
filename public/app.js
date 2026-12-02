import { barrios } from "../src/fixtures/barrios.js";
import { createMapProjection } from "../src/map.js";
import { centerMapViewport, requestApproximateLocation } from "../src/location.js";
import { createSelectionStore, createPublicDataSeam, DATA_STATUS, describeDataStatus, describeAirCategory, BICING_REFRESH_INTERVAL_MS, createNeighborhoodSummary, buildNeighborhoodHistory, buildLayerCsv, buildChartImage, renderHistoryChart, filterAirObservationsByBarrio, filterBicingObservationsByBarrio, filterTrafficObservationsByBarrio, filterWorksObservationsByBarrio, findBarrioAt } from "../src/domain.js";
import { createLanguageStore, translate } from "../src/i18n.js";
import { applyStoredLayerSelection, createLayerSelectionStore } from "../src/layer-selection.js";
import { SHEET_STATES, dragSheetHeight, lowerSheet, raiseSheet, settleSheet } from "../src/bottom-sheet.js";

const store = createSelectionStore();
const languageStore = createLanguageStore();
const layerSelection = createLayerSelectionStore();
const restoredLayers = applyStoredLayerSelection(document, layerSelection);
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
  renderLocationCopy();
}
const CITY_VIEWBOX = "0 0 100 100";
const MAP_FRAME = { left: 12, top: 8, width: 76, height: 84 };
let locationRequestId = 0;
let locationCopy = null;
let mapCenteredOnDevice = false;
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
let neighborhoodHistories = null;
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
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function selectedExportElement(layer, barrio) {
  const index = document.querySelector("#export-element").value;
  if (index === "") return { element: null, elementLabel: null };
  const observation = filteredExportResult(layer, barrio).observations[Number(index)];
  if (!observation) return { element: null, elementLabel: null };
  const element = layer === "traffic"
    ? observation.tramoId ?? observation.name
    : layer === "works"
      ? observation.officialId ?? observation.location ?? observation.description
      : observation.stationId ?? observation.name;
  return { element, elementLabel: elementLabel(observation) };
}

function exportImage(layer, barrio, history, from, to) {
  const { element, elementLabel: label } = selectedExportElement(layer, barrio);
  const svg = buildChartImage({ barrio, layer, history, element, elementLabel: label, from, to });
  document.querySelector("#export-preview").innerHTML = svg;
  downloadFile(svg, `bcn-pulse-${barrio.id}-${layer}.svg`, "image/svg+xml;charset=utf-8");
}

async function exportCurrentSelection(kind) {
  const barrio = barrios.find((item) => item.id === store.read());
  if (!barrio) {
    document.querySelector("#export-note").textContent = "Selecciona un Barrio antes de exportar.";
    return;
  }
  const layer = document.querySelector("#export-layer").value;
  const from = document.querySelector("#export-from").value || null;
  const to = document.querySelector("#export-to").value || null;
  if (kind === "image") {
    if (neighborhoodHistories?.[layer]?.barrio?.id !== barrio.id) {
      document.querySelector("#export-note").textContent = "Cargando el gráfico. Pulsa de nuevo para descargar la imagen.";
      await refreshHistory(barrio);
      renderExportPreview(barrio);
      return;
    }
    exportImage(layer, barrio, neighborhoodHistories[layer], from, to);
    document.querySelector("#export-note").textContent = "Imagen descargada en formato SVG. No requiere registro.";
    return;
  }
  if (!resultFor(layer)) {
    document.querySelector("#export-note").textContent = "Cargando los datos de la Capa…";
    await loadAllLayers();
  }
  const result = restrictElement(filteredExportResult(layer, barrio), document.querySelector("#export-element").value);
  const periodResult = restrictPeriod(result, from, to);
  downloadFile(buildLayerCsv({ barrio, layer, result: periodResult, from: null, to: null }), `bcn-pulse-${barrio.id}-${layer}.csv`, "text/csv;charset=utf-8");
  document.querySelector("#export-note").textContent = "CSV descargado con la consulta filtrada y su Procedencia.";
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
  document.querySelector("#selected-name").textContent = barrio.name;
  document.querySelector("#selected-district").textContent = barrio.district;
  document.querySelector("#geometry-version").textContent = `Geometría ${barrio.geometryVersion}`;
  document.querySelector("#geometry-version").title = `Fuente: ${barrio.geometrySource}`;
  document.querySelector("#remembered").textContent = isRemembered ? "Tu última selección se ha recuperado en este dispositivo." : "Selección guardada solo en este dispositivo.";
  summary.hidden = false;
  document.querySelector("#welcome").hidden = true;
  document.querySelector("#export").hidden = false;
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
  return renderHistoryChart(history).replace("<svg ", "<svg class=\"history-chart\" ");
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
      if (chart.firstElementChild) card.append(chart.firstElementChild);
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
  neighborhoodHistories = histories;
  if (store.read() === barrio.id) {
    renderHistory(histories, barrio);
    renderExportPreview(barrio);
  }
}

function renderExportPreview(barrio) {
  const preview = document.querySelector("#export-preview");
  if (!preview || !barrio || !neighborhoodHistories) return;
  const layer = document.querySelector("#export-layer").value;
  const history = neighborhoodHistories[layer];
  if (!history) return;
  const { element, elementLabel: label } = selectedExportElement(layer, barrio);
  const from = document.querySelector("#export-from").value || null;
  const to = document.querySelector("#export-to").value || null;
  preview.innerHTML = buildChartImage({ barrio, layer, history, element, elementLabel: label, from, to });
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
  locationRequestId += 1;
  document.querySelector("#locate").disabled = false;
  clearDeviceLocation();
  store.write(select.value);
  render(select.value);
  revealPanel();
  loadAllLayers();
});

function rememberLayer(layer, active) {
  if (active) layerSelection.activate(layer);
  else layerSelection.deactivate(layer);
}

document.querySelector("#bicing-toggle").addEventListener("change", async (event) => {
  rememberLayer("bicing", event.target.checked);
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
  rememberLayer("air", event.target.checked);
  if (event.target.checked && !airResult) await refreshAir();
  const selected = store.read();
  const barrio = selected && barrios.find((item) => item.id === selected);
  renderAirMarkers(barrio ? filterAirObservationsByBarrio(airResult, barrio) : airResult);
});

document.querySelector("#traffic-toggle").addEventListener("change", async (event) => {
  rememberLayer("traffic", event.target.checked);
  if (event.target.checked && !trafficResult) await refreshTraffic();
  const selected = store.read();
  const barrio = selected && barrios.find((item) => item.id === selected);
  renderTraffic(barrio ? filterTrafficObservationsByBarrio(trafficResult, barrio) : trafficResult);
});

document.querySelector("#works-toggle").addEventListener("change", async (event) => {
  rememberLayer("works", event.target.checked);
  if (event.target.checked && !worksResult) await refreshWorks();
  const selected = store.read();
  const barrio = selected && barrios.find((item) => item.id === selected);
  renderWorks(barrio ? filterWorksObservationsByBarrio(worksResult, barrio) : worksResult);
});

function renderLocationCopy() {
  const note = document.querySelector("#location-note");
  note.textContent = locationCopy
    ? t(locationCopy.key).replace("{name}", locationCopy.name ?? "")
    : t("location.note");
  document.querySelector(".map-footnote").textContent = mapCenteredOnDevice ? t("location.footnote") : t("map.footnote");
}

function applyMapViewport(viewBox) {
  for (const id of ["#barrio-map", "#traffic-segments"]) {
    document.querySelector(id).setAttribute("viewBox", viewBox);
  }
  const [minX, minY, width, height] = viewBox.split(" ").map(Number);
  for (const id of ["#bicing-markers", "#air-markers", "#works-markers", "#user-location"]) {
    const layer = document.querySelector(id);
    layer.style.inset = "auto";
    layer.style.left = `${MAP_FRAME.left - (minX / width) * MAP_FRAME.width}%`;
    layer.style.top = `${MAP_FRAME.top - (minY / height) * MAP_FRAME.height}%`;
    layer.style.width = `${(100 / width) * MAP_FRAME.width}%`;
    layer.style.height = `${(100 / height) * MAP_FRAME.height}%`;
  }
}

function showDevicePosition(position) {
  const projected = mapProjection.project([position.longitude, position.latitude]);
  const dot = document.querySelector("#user-location-dot");
  dot.style.left = `${projected.x}%`;
  dot.style.top = `${projected.y}%`;
  document.querySelector("#user-location").hidden = false;
  document.querySelector(".city-label").hidden = true;
  mapCenteredOnDevice = true;
  applyMapViewport(centerMapViewport(position, mapProjection));
  renderLocationCopy();
}

function clearDeviceLocation() {
  mapCenteredOnDevice = false;
  locationCopy = null;
  document.querySelector("#user-location").hidden = true;
  document.querySelector(".city-label").hidden = false;
  applyMapViewport(CITY_VIEWBOX);
  renderLocationCopy();
}

document.querySelector("#locate").addEventListener("click", async () => {
  const requestId = ++locationRequestId;
  const button = document.querySelector("#locate");
  button.disabled = true;
  locationCopy = { key: "location.requesting" };
  renderLocationCopy();
  try {
    const result = await requestApproximateLocation(navigator.geolocation);
    if (requestId !== locationRequestId) return;
    if (result.status !== "granted") {
      locationCopy = { key: result.status === "denied" ? "location.denied" : "location.unavailable" };
      renderLocationCopy();
      return;
    }
    const barrio = findBarrioAt(result);
    locationCopy = barrio
      ? { key: "location.identified", name: barrio.name }
      : { key: "location.outside" };
    showDevicePosition(result);
    if (!barrio) return;
    store.write(barrio.id);
    render(barrio.id);
    revealPanel();
    loadAllLayers();
  } finally {
    if (requestId === locationRequestId) button.disabled = false;
  }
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

document.querySelector("#reactivation-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const note = document.querySelector("#reactivation-note");
  try {
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/alerts/reactivation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: form.get("email") })
    });
    note.textContent = response.ok
      ? "Si ese correo tiene Alertas pausadas, te enviaremos un enlace para confirmarlo."
      : "No hemos podido procesar la solicitud.";
  } catch {
    note.textContent = "No hemos podido procesar la solicitud.";
  }
});

document.querySelector("#export-csv").addEventListener("click", () => exportCurrentSelection("csv"));
document.querySelector("#export-image").addEventListener("click", () => exportCurrentSelection("image"));
document.querySelector("#export-layer").addEventListener("change", () => {
  updateExportElements();
  const selected = store.read();
  const barrio = selected && barrios.find((item) => item.id === selected);
  if (barrio) renderExportPreview(barrio);
});
for (const id of ["#export-element", "#export-from", "#export-to"]) {
  document.querySelector(id).addEventListener("change", () => {
    const selected = store.read();
    const barrio = selected && barrios.find((item) => item.id === selected);
    if (barrio) renderExportPreview(barrio);
  });
}

// Mobile bottom sheet: two buttons and a draggable handle move it between peek, half and full.
const panel = document.querySelector("#panel");
const sheetHandle = document.querySelector("#sheet-handle");
const sheetUp = document.querySelector("#sheet-up");
const sheetDown = document.querySelector("#sheet-down");
// Same breakpoint as the "Móvil" section of styles.css: change both together.
const mobileLayout = matchMedia("(max-width: 767px)");
let sheetDrag = null;

function setSheet(state) {
  panel.dataset.sheet = state;
  sheetUp.setAttribute("aria-disabled", String(state === raiseSheet(state)));
  sheetDown.setAttribute("aria-disabled", String(state === lowerSheet(state)));
}

const isActiveSheetDrag = (event) => sheetDrag?.pointerId === event.pointerId;

function revealPanel() {
  if (mobileLayout.matches && panel.dataset.sheet === SHEET_STATES[0]) setSheet(raiseSheet(SHEET_STATES[0]));
}

// The heights live in the CSS; measure them while transitions are off (the panel is being dragged).
function measureSheetHeights() {
  const current = panel.dataset.sheet;
  const heights = {};
  for (const state of SHEET_STATES) {
    panel.dataset.sheet = state;
    heights[state] = panel.getBoundingClientRect().height;
  }
  panel.dataset.sheet = current;
  return heights;
}

function finishSheetDrag(event) {
  if (!isActiveSheetDrag(event)) return;
  const { height, heights } = sheetDrag;
  sheetDrag = null;
  panel.style.height = "";
  panel.classList.remove("dragging");
  setSheet(settleSheet(height, heights));
}

sheetUp.addEventListener("click", () => setSheet(raiseSheet(panel.dataset.sheet)));
sheetDown.addEventListener("click", () => setSheet(lowerSheet(panel.dataset.sheet)));
sheetHandle.addEventListener("pointerdown", (event) => {
  if (!mobileLayout.matches) return;
  panel.classList.add("dragging");
  const height = panel.getBoundingClientRect().height;
  sheetDrag = { pointerId: event.pointerId, startY: event.clientY, startHeight: height, height, heights: measureSheetHeights() };
  sheetHandle.setPointerCapture(event.pointerId);
});
sheetHandle.addEventListener("pointermove", (event) => {
  if (!isActiveSheetDrag(event)) return;
  sheetDrag.height = dragSheetHeight({ ...sheetDrag, currentY: event.clientY }, sheetDrag.heights);
  panel.style.height = `${sheetDrag.height}px`;
});
sheetHandle.addEventListener("pointerup", finishSheetDrag);
sheetHandle.addEventListener("pointercancel", finishSheetDrag);
setSheet(panel.dataset.sheet);

const previous = store.read();
if (previous) {
  render(previous, true);
  loadAllLayers();
}
for (const layer of restoredLayers) {
  document.querySelector(`#${layer}-toggle`).dispatchEvent(new Event("change"));
}
