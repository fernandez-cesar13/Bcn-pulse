import { barrios } from "../src/fixtures/barrios.js";
import { createMapProjection, fitBounds, geometryBounds, interpolateView, ringsFor, isTap, labelAnchor, labelLevel, mapToScreen, panBy, screenToMap, viewBoxFor, zoomAt, zoomLimits } from "../src/map-view.js";
import { clusterCellSize, clusterMarkers, worstAirCategory } from "../src/marker-clusters.js";
import { deviceLocationBounds, requestApproximateLocation } from "../src/location.js";
import { createSelectionStore, createPublicDataSeam, AIR_CATEGORY_IDS, DATA_STATUS, TRAFFIC_STATES, describeDataStatus, describeAirCategory, BICING_REFRESH_INTERVAL_MS, createNeighborhoodSummary, buildNeighborhoodHistory, buildLayerCsv, buildChartImage, renderHistoryChart, filterAirObservationsByBarrio, filterBicingObservationsByBarrio, filterTrafficObservationsByBarrio, filterWorksObservationsByBarrio, findBarrioAt } from "../src/domain.js";
import { createLanguageStore, translate } from "../src/i18n.js";
import { DATA_LAYERS, applyStoredLayerSelection, createLayerSelectionStore } from "../src/layer-selection.js";
import { SHEET_STATES, dragSheetHeight, lowerSheet, raiseSheet, settleSheet } from "../src/bottom-sheet.js";
import { describeSearchResults, moveActiveResult, searchBarrios } from "../src/barrio-search.js";

const store = createSelectionStore();
const languageStore = createLanguageStore();
const layerSelection = createLayerSelectionStore();
const restoredLayers = applyStoredLayerSelection(document, layerSelection);
let language = languageStore.read();
const t = (key, values) => translate(language, key, values);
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
  renderLegend();
  renderMapLayers();
  if (!searchList.hidden || searchStatus.textContent) showSearchResults();
});
const searchInput = document.querySelector("#barrio-search");
const searchList = document.querySelector("#barrio-options");
const searchStatus = document.querySelector("#barrio-search-status");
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

function render(id, isRemembered = false) {
  const barrio = barrios.find((item) => item.id === id);
  if (!barrio) return;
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
      DETAIL_RENDERERS[layer](displayResult);
      renderMapLayer(layer);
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

// ---------- Capas: listas del panel para el barrio elegido ----------
const isLayerActive = (layer) => document.querySelector(`#${layer}-toggle`).getAttribute("aria-pressed") === "true";

function renderWorksDetails(selectedResult) {
  const details = document.querySelector("#works-details");
  details.replaceChildren();
  details.hidden = !isLayerActive("works") || !selectedResult?.observations?.length;
  if (details.hidden) return;
  selectedResult.observations.forEach((work) => {
    const item = document.createElement("article");
    item.className = `work ${work.isNew ? "work-new" : ""}`;
    const impact = work.impacts.length ? work.impacts.join(" y ") : "No publicado";
    item.innerHTML = `<strong>${published(work.location)}</strong><span>${published(work.description)}</span><span>Inicio: ${published(work.startDate)} · Fin: ${published(work.endDate)}</span><span>Afectación: ${impact}</span><small>${work.isNew ? "Obra nueva · " : ""}${selectedResult.status === DATA_STATUS.STALE ? "⚠ Dato desactualizado · " : ""}${published(work.publishedAt ?? selectedResult.publishedAt)} · ${published(selectedResult.source)}</small>`;
    details.append(item);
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

function renderAirDetails(selectedResult) {
  const details = document.querySelector("#air-details");
  details.replaceChildren();
  details.hidden = !isLayerActive("air") || !selectedResult?.observations?.length;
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
  });
}

function renderTrafficDetails(selectedResult) {
  const details = document.querySelector("#traffic-details");
  details.replaceChildren();
  details.hidden = !isLayerActive("traffic") || !selectedResult?.observations?.length;
  if (details.hidden) return;
  selectedResult.observations.forEach((tramo) => {
    const item = document.createElement("article");
    item.className = `traffic-tramo traffic-${tramo.state}`;
    item.innerHTML = `<strong>${tramo.name}</strong><span>Estado: ${tramo.state}</span><small>${selectedResult.status === DATA_STATUS.STALE ? "⚠ Dato desactualizado · " : ""}${selectedResult.publishedAt ?? "sin hora publicada"} · ${selectedResult.source ?? "Fuente canónica no publicada"}</small>`;
    details.append(item);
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
  renderMapLayer("air");
}

async function refreshTraffic() {
  try {
    const response = await fetch("/api/traffic");
    trafficResult = await response.json();
  } catch {
    if (!trafficResult) trafficResult = { status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null, source: null };
  }
  const selected = store.read();
  if (selected) render(selected);
  renderMapLayer("traffic");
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
  renderMapLayer("works");
}

function renderBicingDetails(selectedResult) {
  const details = document.querySelector("#bicing-details");
  details.replaceChildren();
  details.hidden = !isLayerActive("bicing") || !selectedResult?.observations?.length;
  if (details.hidden) return;
  selectedResult.observations.forEach((station) => {
    const item = document.createElement("article");
    item.className = "bicing-station";
    item.innerHTML = `<strong>${station.name}</strong><span>${station.mechanicalBikes} mecánicas · ${station.electricBikes} eléctricas · ${station.docksAvailable} anclajes</span><small>${selectedResult.publishedAt ?? "sin hora publicada"} · ${selectedResult.source ?? "Fuente canónica no publicada"}</small>`;
    details.append(item);
  });
}

const DETAIL_RENDERERS = { bicing: renderBicingDetails, air: renderAirDetails, traffic: renderTrafficDetails, works: renderWorksDetails };
const LAYER_FILTERS = { bicing: filterBicingObservationsByBarrio, air: filterAirObservationsByBarrio, traffic: filterTrafficObservationsByBarrio, works: filterWorksObservationsByBarrio };

// ---------- Capas en el mapa: toda la Capa, agrupada; lo de fuera del barrio elegido, atenuado ----------
// La agrupación está en src/marker-clusters.js; aquí solo se dibuja.
const POINT_LAYERS = ["works", "air", "bicing"];
const CLUSTER_ZOOM_FACTOR = 2.5;
// Capa → { result, cacheKey, items, elements }: los botones visibles por clave de grupo. Mientras no
// cambien los datos, el escalón de zoom, el barrio ni el idioma, desplazar solo añade o quita botones.
const markerLayers = new Map();
const markerGroups = new WeakMap();

const coordinate = (value) => (value === null || value === undefined || value === "" ? NaN : Number(value));

function locatedItems(result) {
  return (result?.observations ?? []).flatMap((observation) => {
    const longitude = coordinate(observation.longitude);
    const latitude = coordinate(observation.latitude);
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return [];
    return [{ ...mapProjection.project([longitude, latitude]), observation }];
  });
}

const selectedMapBarrio = () => barrios.find((barrio) => barrio.id === selectedBarrioId) ?? null;
const inBarrio = (observation, barrio) => findBarrioAt({ longitude: coordinate(observation.longitude), latitude: coordinate(observation.latitude) }, [barrio]) !== null;

function markerSpan(className, text = "") {
  const span = document.createElement("span");
  span.className = className;
  span.setAttribute("aria-hidden", "true");
  span.textContent = text;
  return span;
}

function markerButton(className, group, label, barrio) {
  const outside = barrio && !group.items.some(({ observation }) => inBarrio(observation, barrio));
  const button = document.createElement("button");
  button.type = "button";
  button.className = `map-marker ${className}${outside ? " is-outside" : ""}`;
  button.style.left = `${group.x / mapProjection.width * 100}%`;
  button.style.top = `${group.y / mapProjection.height * 100}%`;
  const accessible = outside ? `${label} (${t("marker.outside")})` : label;
  button.setAttribute("aria-label", accessible);
  button.title = accessible;
  button.append(markerSpan("marker-shape"));
  markerGroups.set(button, group);
  return button;
}

// Un marcador individual muestra su información como hasta ahora (title y aria-label);
// la ficha en el panel llega con el ticket 06.
function singleMarker(layer, group, result, barrio) {
  const { observation } = group.items[0];
  if (layer === "bicing") {
    const bikes = [observation.mechanicalBikes, observation.electricBikes].every(Number.isFinite)
      ? observation.mechanicalBikes + observation.electricBikes
      : "?";
    const label = `${observation.name}: ${observation.mechanicalBikes} mecánicas · ${observation.electricBikes} eléctricas · ${observation.docksAvailable} anclajes · ${result.publishedAt ?? "sin hora publicada"} · ${result.source ?? "Fuente canónica no publicada"}`;
    const button = markerButton("marker-bicing", group, label, barrio);
    button.append(markerSpan("marker-text", bikes));
    return button;
  }
  if (layer === "air") {
    const presentation = describeAirCategory(observation.category, language);
    // Si el barrio no tiene estación, la más cercana es su zona de referencia (como en el panel).
    const reference = barrio && filterAirObservationsByBarrio(result, barrio).observations.find((station) => station.isReference);
    const isReference = reference && (reference.stationId ?? reference.name) === (observation.stationId ?? observation.name);
    const label = `${observation.name}: ${presentation.text}${isReference ? ` · zona de referencia, a ${formatDistance(reference.distanceKm)}` : ""}`;
    const button = markerButton(`marker-air air-${presentation.id ?? "unknown"}`, group, label, barrio);
    button.append(markerSpan("marker-text", presentation.icon));
    return button;
  }
  const label = `${published(observation.location)}: ${published(observation.description)}${observation.isNew ? ` · ${t("legend.worksNew")}` : ""}`;
  const button = markerButton("marker-works", group, label, barrio);
  button.append(markerSpan("marker-text", observation.isNew ? "N" : "!"));
  return button;
}

// Un grupo: círculo blanco con anillo del color de la Capa y el número de elementos.
// El de aire añade la peor categoría publicada de sus estaciones, nunca una media.
function clusterMarker(layer, group, barrio) {
  const count = group.items.length;
  let label = t(`cluster.${layer}`, { count });
  let worst = null;
  if (layer === "air") {
    worst = worstAirCategory(group.items.map(({ observation }) => observation.category));
    label = worst
      ? t("cluster.air", { count, worst: describeAirCategory(worst, language).text })
      : t("cluster.airUnclassified", { count });
  }
  const button = markerButton(`marker-cluster marker-${layer}`, group, label, barrio);
  button.style.setProperty("--size", `${Math.min(48, 30 + Math.sqrt(count) * 2.5)}px`);
  button.append(markerSpan("marker-text", count));
  if (worst) button.append(markerSpan(`marker-worst air-${worst}`, describeAirCategory(worst, language).icon));
  button.addEventListener("click", () => zoomToGroup(layer, group, document.activeElement === button));
  return button;
}

// Acerca el mapa sobre el grupo y lo lleva al centro de la parte visible. Si el grupo tenía el foco,
// lo pasa al marcador que ahora contiene su primer elemento.
function zoomToGroup(layer, group, hadFocus) {
  const at = mapToScreen(view, group);
  const center = freeCenter();
  const zoomed = zoomAt(view, CLUSTER_ZOOM_FACTOR, at, currentLimits());
  animateTo(panBy(zoomed, center.x - at.x, center.y - at.y), FRAME_DURATION_MS, () => {
    if (!hadFocus) return;
    const first = group.items[0];
    const elements = markerLayers.get(layer)?.elements.values() ?? [];
    for (const element of elements) {
      if (markerGroups.get(element)?.items.includes(first)) {
        element.focus();
        return;
      }
    }
  });
}

function renderPointLayer(layer) {
  const container = document.querySelector(`#${layer}-markers`);
  const result = resultFor(layer);
  if (!view || !isLayerActive(layer) || !result) {
    container.replaceChildren();
    markerLayers.delete(layer);
    return;
  }
  const cacheKey = `${clusterCellSize(view.scale)}|${selectedBarrioId}|${language}`;
  let state = markerLayers.get(layer);
  if (state?.result !== result || state.cacheKey !== cacheKey) {
    container.replaceChildren();
    state = { result, cacheKey, items: state?.result === result ? state.items : locatedItems(result), elements: new Map() };
    markerLayers.set(layer, state);
  }
  const barrio = selectedMapBarrio();
  const groups = clusterMarkers(state.items, { view, viewport });
  const visible = new Set(groups.map(({ key }) => key));
  for (const [key, element] of state.elements) {
    if (visible.has(key)) continue;
    element.remove();
    state.elements.delete(key);
  }
  for (const group of groups) {
    if (state.elements.has(group.key)) continue;
    const element = group.items.length === 1 ? singleMarker(layer, group, result, barrio) : clusterMarker(layer, group, barrio);
    state.elements.set(group.key, element);
    container.append(element);
  }
}

function renderPointLayers() {
  POINT_LAYERS.forEach(renderPointLayer);
}

// Tramos: una línea por Tramo con un trazo distinto por estado; se enfocan y tienen aria-label.
function renderTrafficLines() {
  const svg = document.querySelector("#traffic-segments");
  svg.replaceChildren();
  if (!isLayerActive("traffic") || !trafficResult?.observations?.length) return;
  const barrio = selectedMapBarrio();
  const inside = barrio ? new Set(filterTrafficObservationsByBarrio(trafficResult, barrio).observations) : null;
  for (const tramo of trafficResult.observations) {
    const geometry = tramo.geometry;
    const lines = geometry?.type === "LineString" ? [geometry.coordinates] : geometry?.type === "MultiLineString" ? geometry.coordinates : [];
    const path = lines.filter((line) => line.length >= 2).map((line) => `M${line.map((point) => {
      const position = mapProjection.project(point);
      return `${position.x.toFixed(1)},${position.y.toFixed(1)}`;
    }).join("L")}`).join("");
    if (!path) continue;
    const outside = inside && !inside.has(tramo);
    const label = `${tramo.name}: ${t(`traffic.${tramo.state}`)}${outside ? ` (${t("marker.outside")})` : ""}`;
    const group = document.createElementNS(SVG_NS, "g");
    group.setAttribute("class", `traffic-tramo-line traffic-${tramo.state}${outside ? " is-outside" : ""}`);
    group.setAttribute("tabindex", "0");
    // Sin acción todavía: la ficha del Tramo llega con el ticket 06.
    group.setAttribute("role", "img");
    group.setAttribute("aria-label", label);
    const title = document.createElementNS(SVG_NS, "title");
    title.textContent = label;
    const line = document.createElementNS(SVG_NS, "path");
    line.setAttribute("class", `traffic-line traffic-${tramo.state}`);
    line.setAttribute("d", path);
    const hit = document.createElementNS(SVG_NS, "path");
    hit.setAttribute("class", "traffic-hit");
    hit.setAttribute("d", path);
    group.append(title, line, hit);
    svg.append(group);
  }
}

function renderMapLayer(layer) {
  if (layer === "traffic") renderTrafficLines();
  else renderPointLayer(layer);
}

function renderMapLayers() {
  DATA_LAYERS.forEach(renderMapLayer);
}

// Leyenda de las Capas activas de aire, tráfico y obras: en el mapa en escritorio y en el panel en móvil.
function legendSection(title, entries) {
  const section = document.createElement("div");
  section.className = "legend-section";
  const heading = document.createElement("h3");
  heading.textContent = title;
  const list = document.createElement("ul");
  list.className = "legend-items";
  list.append(...entries.map(([swatch, text]) => {
    const item = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = text;
    item.append(swatch, label);
    return item;
  }));
  section.append(heading, list);
  return section;
}

function trafficSwatch(state) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "legend-line");
  svg.setAttribute("viewBox", "0 0 32 8");
  svg.setAttribute("aria-hidden", "true");
  const line = document.createElementNS(SVG_NS, "line");
  line.setAttribute("class", `traffic-line traffic-${state}`);
  for (const [name, value] of Object.entries({ x1: 3, y1: 4, x2: 29, y2: 4 })) line.setAttribute(name, value);
  svg.append(line);
  return svg;
}

function legendSections() {
  const sections = [];
  if (isLayerActive("air")) {
    sections.push(legendSection(t("legend.air"), AIR_CATEGORY_IDS.map((id) => {
      const presentation = describeAirCategory(id, language);
      return [markerSpan(`legend-air air-${id}`, presentation.icon), presentation.name];
    })));
  }
  if (isLayerActive("traffic")) {
    sections.push(legendSection(t("legend.traffic"), TRAFFIC_STATES.map((state) => [trafficSwatch(state), t(`traffic.${state}`)])));
  }
  if (isLayerActive("works")) {
    sections.push(legendSection(t("legend.works"), [
      [markerSpan("legend-works", "!"), t("legend.worksActive")],
      [markerSpan("legend-works", "N"), t("legend.worksNew")]
    ]));
  }
  return sections;
}

function renderLegend() {
  for (const id of ["#map-legend", "#panel-legend"]) document.querySelector(id).replaceChildren(...legendSections());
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
  renderMapLayer("bicing");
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

// ---------- Mapa: polígonos, vista (zoom, desplazamiento, encuadre) y selección ----------
// La lógica de la vista está en src/map-view.js; aquí solo se conecta con el DOM.
const SVG_NS = "http://www.w3.org/2000/svg";
const mapElement = document.querySelector("#map");
const mapWorld = document.querySelector("#map-world");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const CITY_PADDING_PX = 16;
const FRAME_PADDING_PX = 32;
const BUTTON_ZOOM_FACTOR = 1.8;
const WHEEL_ZOOM_RATE = 0.002;
const FRAME_DURATION_MS = 380;
const BUTTON_ZOOM_DURATION_MS = 260;
const SHEET_SETTLE_TIMEOUT_MS = 400;
const barrioShapes = new Map();
const cityBounds = { minX: 0, minY: 0, maxX: mapProjection.width, maxY: mapProjection.height };
let viewport = null;
let view = null;
let baseCityView = null;
let viewAnimation = 0;
let selectedBarrioId = null;
let shownLabels = null;

function percentOnMap(coordinate) {
  const { x, y } = mapProjection.project(coordinate);
  return { left: x / mapProjection.width * 100, top: y / mapProjection.height * 100 };
}

function placeOnMap(element, coordinate) {
  const { left, top } = percentOnMap(coordinate);
  element.style.left = `${left}%`;
  element.style.top = `${top}%`;
}

function drawOfficialMap() {
  const svg = document.querySelector("#barrio-map");
  barrios.forEach((barrio) => {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", ringsFor(barrio.geometry).map((ring) => `M${ring.map((coordinate) => {
      const position = mapProjection.project(coordinate);
      return `${position.x.toFixed(1)},${position.y.toFixed(1)}`;
    }).join("L")}Z`).join(""));
    path.setAttribute("class", "barrio");
    path.setAttribute("fill-rule", "evenodd");
    path.dataset.id = barrio.id;
    const title = document.createElementNS(SVG_NS, "title");
    title.textContent = `${barrio.name} · ${barrio.district}`;
    path.append(title);
    svg.append(path);
    barrioShapes.set(barrio.id, {
      path,
      bounds: geometryBounds(barrio.geometry, mapProjection),
      anchor: labelAnchor(barrio.geometry, mapProjection)
    });
  });
}
drawOfficialMap();

const districtAnchors = [...new Set(barrios.map((barrio) => barrio.district))].map((district) => {
  const anchors = barrios.filter((barrio) => barrio.district === district).map((barrio) => barrioShapes.get(barrio.id).anchor);
  return {
    name: district,
    anchor: {
      x: anchors.reduce((sum, anchor) => sum + anchor.x, 0) / anchors.length,
      y: anchors.reduce((sum, anchor) => sum + anchor.y, 0) / anchors.length
    }
  };
});

// Distritos a escala de ciudad, barrios al acercarse y el barrio elegido siempre rotulado.
function renderMapLabels() {
  const level = labelLevel(view, baseCityView);
  shownLabels = `${level}|${selectedBarrioId}`;
  const label = (text, anchor, className) => {
    const element = document.createElement("span");
    element.className = `map-label ${className}`;
    element.textContent = text;
    element.style.left = `${anchor.x / mapProjection.width * 100}%`;
    element.style.top = `${anchor.y / mapProjection.height * 100}%`;
    return element;
  };
  const labels = level === "districts"
    ? districtAnchors.map(({ name, anchor }) => label(name, anchor, "map-label-district"))
    : barrios.filter((barrio) => barrio.id !== selectedBarrioId).map((barrio) => label(barrio.name, barrioShapes.get(barrio.id).anchor, ""));
  const selected = barrios.find((barrio) => barrio.id === selectedBarrioId);
  if (selected) labels.push(label(selected.name, barrioShapes.get(selected.id).anchor, "map-label-selected"));
  document.querySelector("#map-labels").replaceChildren(...labels);
}

function setView(next) {
  view = next;
  const viewBox = viewBoxFor(view, viewport);
  for (const id of ["#barrio-map", "#traffic-segments"]) document.querySelector(id).setAttribute("viewBox", viewBox);
  mapWorld.style.width = `${mapProjection.width / view.scale}px`;
  mapWorld.style.height = `${mapProjection.height / view.scale}px`;
  mapWorld.style.transform = `translate(${-view.x / view.scale}px, ${-view.y / view.scale}px)`;
  if (shownLabels !== `${labelLevel(view, baseCityView)}|${selectedBarrioId}`) renderMapLabels();
  renderPointLayers();
}

function animateTo(target, duration = FRAME_DURATION_MS, onDone = () => {}) {
  cancelAnimationFrame(viewAnimation);
  if (reducedMotion.matches || !view) {
    setView(target);
    onDone();
    return;
  }
  const from = view;
  const start = performance.now();
  const step = (now) => {
    const progress = Math.min(1, (now - start) / duration);
    const eased = 1 - (1 - progress) ** 3;
    setView(progress === 1 ? target : interpolateView(from, target, eased, viewport));
    if (progress < 1) viewAnimation = requestAnimationFrame(step);
    else onDone();
  };
  viewAnimation = requestAnimationFrame(step);
}

// Lo que tapa el mapa (chips, controles y, en móvil, la hoja inferior): cada elemento con
// data-map-cover="top|right|bottom|left" que se solapa con el mapa descuenta su parte.
function mapInsets() {
  const map = mapElement.getBoundingClientRect();
  const insets = { top: 0, right: 0, bottom: 0, left: 0 };
  for (const element of document.querySelectorAll("[data-map-cover]")) {
    const box = element.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    if (box.right <= map.left || box.left >= map.right || box.bottom <= map.top || box.top >= map.bottom) continue;
    const side = element.dataset.mapCover;
    if (side === "top") insets.top = Math.max(insets.top, box.bottom - map.top);
    if (side === "right") insets.right = Math.max(insets.right, map.right - box.left);
    if (side === "bottom") insets.bottom = Math.max(insets.bottom, map.bottom - box.top);
    if (side === "left") insets.left = Math.max(insets.left, box.right - map.left);
  }
  return insets;
}

function framedView(bounds) {
  return fitBounds(bounds, viewport, { insets: mapInsets(), padding: FRAME_PADDING_PX, limits: currentLimits() });
}

function cityView() {
  return fitBounds(cityBounds, viewport, { insets: mapInsets(), padding: CITY_PADDING_PX });
}

// Los límites se miden sobre la ciudad entera en toda la zona del mapa; si la interfaz tapa parte
// (la hoja a media altura), «Ver toda Barcelona» se aleja más y el límite lo acompaña.
function currentLimits() {
  return zoomLimits({ scale: Math.max(baseCityView.scale, cityView().scale) });
}

function measureViewport() {
  const box = mapElement.getBoundingClientRect();
  viewport = { width: Math.max(box.width, 1), height: Math.max(box.height, 1) };
  // El nivel de rótulos se mide respecto a la ciudad entera en toda la zona del mapa.
  baseCityView = fitBounds(cityBounds, viewport, { padding: CITY_PADDING_PX });
}

// Al cambiar el tamaño de la ventana, el punto del mapa que estaba en el centro sigue en el centro.
new ResizeObserver(() => {
  const previous = viewport;
  measureViewport();
  if (!view || !previous) return;
  const center = screenToMap(view, { x: previous.width / 2, y: previous.height / 2 });
  setView({ x: center.x - viewport.width / 2 * view.scale, y: center.y - viewport.height / 2 * view.scale, scale: view.scale });
}).observe(mapElement);

function freeCenter() {
  const insets = mapInsets();
  return { x: (insets.left + viewport.width - insets.right) / 2, y: (insets.top + viewport.height - insets.bottom) / 2 };
}

function localPoint(event) {
  const box = mapElement.getBoundingClientRect();
  return { x: event.clientX - box.left, y: event.clientY - box.top };
}

// Arrastre, pellizco y pulso. Un pulso sobre un polígono lo elige; si el puntero se desplaza, es un arrastre.
const pointers = new Map();
let gesture = null;

function startGesture(barrioId) {
  const points = [...pointers.values()];
  if (points.length === 1) {
    gesture = { kind: "pan", start: points[0], view, barrioId, moved: false };
    return;
  }
  const [a, b] = points;
  gesture = { kind: "pinch", limits: currentLimits(), distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, view };
}

mapElement.addEventListener("pointerdown", (event) => {
  if (event.pointerType === "mouse" && event.button !== 0) return;
  if (event.target.closest("button, a")) return;
  cancelAnimationFrame(viewAnimation);
  mapElement.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, localPoint(event));
  startGesture(event.target.closest(".barrio")?.dataset.id ?? null);
});

mapElement.addEventListener("pointermove", (event) => {
  if (!pointers.has(event.pointerId) || !gesture) return;
  pointers.set(event.pointerId, localPoint(event));
  const points = [...pointers.values()];
  if (gesture.kind === "pinch" && points.length >= 2) {
    const [a, b] = points;
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const zoomed = zoomAt(gesture.view, Math.hypot(a.x - b.x, a.y - b.y) / gesture.distance, gesture.middle, gesture.limits);
    setView(panBy(zoomed, middle.x - gesture.middle.x, middle.y - gesture.middle.y));
    return;
  }
  if (gesture.kind !== "pan") return;
  const [point] = points;
  if (!gesture.moved && isTap(gesture.start, point)) return;
  gesture.moved = true;
  mapElement.classList.add("dragging");
  setView(panBy(gesture.view, point.x - gesture.start.x, point.y - gesture.start.y));
});

function endPointer(event) {
  if (!pointers.delete(event.pointerId)) return;
  if (pointers.size) {
    // Queda un dedo tras un pellizco: sigue como arrastre, nunca como pulso.
    gesture = { kind: "pan", start: [...pointers.values()][0], view, barrioId: null, moved: true };
    return;
  }
  const tapped = event.type === "pointerup" && gesture?.kind === "pan" && !gesture.moved ? gesture.barrioId : null;
  gesture = null;
  mapElement.classList.remove("dragging");
  if (tapped) chooseBarrio(tapped);
}

mapElement.addEventListener("pointerup", endPointer);
mapElement.addEventListener("pointercancel", endPointer);
mapElement.addEventListener("wheel", (event) => {
  event.preventDefault();
  cancelAnimationFrame(viewAnimation);
  const pixelsPerDeltaUnit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.height : 1;
  setView(zoomAt(view, Math.exp(-event.deltaY * pixelsPerDeltaUnit * WHEEL_ZOOM_RATE), localPoint(event), currentLimits()));
}, { passive: false });

document.querySelector("#zoom-in").addEventListener("click", () => animateTo(zoomAt(view, BUTTON_ZOOM_FACTOR, freeCenter(), currentLimits()), BUTTON_ZOOM_DURATION_MS));
document.querySelector("#zoom-out").addEventListener("click", () => animateTo(zoomAt(view, 1 / BUTTON_ZOOM_FACTOR, freeCenter(), currentLimits()), BUTTON_ZOOM_DURATION_MS));
document.querySelector("#zoom-city").addEventListener("click", () => animateTo(cityView()));

function highlightBarrio(id) {
  barrioShapes.get(selectedBarrioId)?.path.classList.remove("selected");
  selectedBarrioId = id;
  const shape = barrioShapes.get(id);
  if (shape) {
    shape.path.classList.add("selected");
    // Al final del SVG, para que los bordes blancos de los vecinos no tapen el suyo.
    shape.path.parentNode.append(shape.path);
  }
  if (view) {
    renderMapLabels();
    renderMapLayers();
  }
}

// En móvil, elegir un barrio puede subir la hoja: se encuadra cuando la hoja ya tiene su altura final.
function afterSheetSettles(callback) {
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    panel.removeEventListener("transitionend", onEnd);
    callback();
  };
  const onEnd = (event) => {
    if (event.target === panel && event.propertyName === "height") finish();
  };
  panel.addEventListener("transitionend", onEnd);
  setTimeout(finish, SHEET_SETTLE_TIMEOUT_MS);
}

// Vía común a las tres formas de elegir barrio: polígono, buscador y ubicación.
function selectBarrio(id) {
  const sheetBefore = panel.dataset.sheet;
  store.write(id);
  showSelectedInSearch();
  render(id);
  highlightBarrio(id);
  revealPanel();
  loadAllLayers();
  const frame = () => {
    if (selectedBarrioId === id) animateTo(framedView(barrioShapes.get(id).bounds));
  };
  if (panel.dataset.sheet !== sheetBefore) afterSheetSettles(frame);
  else frame();
}

// Elegir a mano (polígono o buscador) descarta una ubicación pedida o mostrada.
function chooseBarrio(id) {
  locationRequestId += 1;
  document.querySelector("#locate").disabled = false;
  clearDeviceLocation();
  selectBarrio(id);
}

// Buscador: combobox ARIA con lista de sugerencias (patrón "list autocomplete" de WAI-ARIA APG).
let searchResults = [];
let activeResult = -1;

function showSelectedInSearch() {
  searchInput.value = barrios.find((barrio) => barrio.id === store.read())?.name ?? "";
}

function closeSearchResults() {
  searchResults = [];
  activeResult = -1;
  searchList.hidden = true;
  searchList.replaceChildren();
  searchInput.setAttribute("aria-expanded", "false");
  searchInput.removeAttribute("aria-activedescendant");
  searchStatus.textContent = "";
}

function showSearchResults() {
  const text = searchInput.value.trim();
  searchResults = searchBarrios(barrios, text);
  activeResult = -1;
  searchInput.removeAttribute("aria-activedescendant");
  searchList.replaceChildren(...searchResults.map((barrio, index) => {
    const option = document.createElement("li");
    option.id = `barrio-option-${barrio.id}`;
    option.className = "barrio-option";
    option.setAttribute("role", "option");
    option.setAttribute("aria-selected", "false");
    const name = document.createElement("span");
    name.className = "barrio-option-name";
    name.textContent = barrio.name;
    const district = document.createElement("span");
    district.className = "barrio-option-district";
    district.textContent = barrio.district;
    option.append(name, district);
    // Sin esto, pulsar una opción quitaría el foco al buscador y cerraría la lista antes del clic.
    option.addEventListener("pointerdown", (event) => event.preventDefault());
    option.addEventListener("click", () => chooseSearchResult(index));
    return option;
  }));
  searchList.hidden = searchResults.length === 0;
  searchInput.setAttribute("aria-expanded", String(searchResults.length > 0));
  const status = describeSearchResults(text, searchResults.length);
  // El recuento solo lo oye el lector de pantalla; la falta de resultados se ve.
  searchStatus.classList.toggle("visually-hidden", !status?.empty);
  searchStatus.textContent = status ? t(status.key, status.values) : "";
}

function setActiveResult(index) {
  activeResult = index;
  [...searchList.children].forEach((option, position) => {
    const active = position === index;
    option.setAttribute("aria-selected", String(active));
    option.classList.toggle("active", active);
    if (active) {
      searchInput.setAttribute("aria-activedescendant", option.id);
      option.scrollIntoView({ block: "nearest" });
    }
  });
}

function chooseSearchResult(index) {
  const barrio = searchResults[index];
  if (!barrio) return;
  closeSearchResults();
  chooseBarrio(barrio.id);
}

searchInput.addEventListener("input", showSearchResults);
searchInput.addEventListener("focus", revealPanel);
// Al salir sin elegir, el buscador vuelve a mostrar el barrio seleccionado (o queda vacío).
searchInput.addEventListener("blur", () => {
  closeSearchResults();
  showSelectedInSearch();
});
searchInput.addEventListener("keydown", (event) => {
  const open = !searchList.hidden;
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    if (!open) showSearchResults();
    if (searchResults.length) setActiveResult(moveActiveResult(activeResult, searchResults.length, event.key === "ArrowDown" ? 1 : -1));
  } else if (event.key === "Enter" && open) {
    event.preventDefault();
    chooseSearchResult(activeResult === -1 ? 0 : activeResult);
  } else if (event.key === "Escape") {
    event.preventDefault();
    if (!open) searchInput.value = "";
    closeSearchResults();
  }
});

function rememberLayer(layer, active) {
  if (active) layerSelection.activate(layer);
  else layerSelection.deactivate(layer);
}

// Chips de Capa: botones con aria-pressed; la selección se guarda en este dispositivo.
const LAYER_REFRESHERS = { bicing: refreshBicing, air: refreshAir, traffic: refreshTraffic, works: refreshWorks };

async function setLayerActive(layer, active) {
  document.querySelector(`#${layer}-toggle`).setAttribute("aria-pressed", String(active));
  rememberLayer(layer, active);
  renderLegend();
  renderMapLayer(layer);
  if (active && !resultFor(layer)) await LAYER_REFRESHERS[layer]();
  // Se vuelve a leer el chip: pudo desactivarse mientras llegaban los datos.
  const stillActive = isLayerActive(layer);
  if (layer === "bicing" && stillActive && !bicingTimer) bicingTimer = setInterval(refreshBicing, BICING_REFRESH_INTERVAL_MS);
  if (layer === "bicing" && !stillActive && bicingTimer) {
    clearInterval(bicingTimer);
    bicingTimer = null;
  }
  const barrio = barrios.find((item) => item.id === store.read());
  const result = resultFor(layer);
  DETAIL_RENDERERS[layer](barrio && result ? LAYER_FILTERS[layer](result, barrio) : null);
  renderMapLayer(layer);
}

for (const layer of DATA_LAYERS) {
  document.querySelector(`#${layer}-toggle`).addEventListener("click", () => setLayerActive(layer, !isLayerActive(layer)));
}

function renderLocationCopy() {
  const note = document.querySelector("#location-note");
  note.textContent = locationCopy
    ? t(locationCopy.key, { name: locationCopy.name ?? "" })
    : t("location.note");
  document.querySelector(".map-footnote").textContent = mapCenteredOnDevice ? t("location.footnote") : t("map.footnote");
}

// Muestra el punto del dispositivo; el encuadre lo decide quien llama (su barrio o la zona alrededor).
function showDevicePosition(position, centered) {
  placeOnMap(document.querySelector("#user-location-dot"), [position.longitude, position.latitude]);
  document.querySelector("#user-location").hidden = false;
  mapCenteredOnDevice = centered;
  renderLocationCopy();
}

function clearDeviceLocation() {
  mapCenteredOnDevice = false;
  locationCopy = null;
  document.querySelector("#user-location").hidden = true;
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
    showDevicePosition(result, !barrio);
    if (barrio) selectBarrio(barrio.id);
    else animateTo(framedView(deviceLocationBounds(result, mapProjection)));
  } finally {
    if (requestId === locationRequestId) button.disabled = false;
  }
});

document.querySelector("#alert-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const barrioId = store.read();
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

measureViewport();
const previous = store.read();
if (previous) {
  showSelectedInSearch();
  render(previous, true);
  loadAllLayers();
}
if (barrioShapes.has(previous)) {
  highlightBarrio(previous);
  setView(framedView(barrioShapes.get(previous).bounds));
} else {
  setView(cityView());
}
renderLegend();
for (const layer of restoredLayers) setLayerActive(layer, true);
