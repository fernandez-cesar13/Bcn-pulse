import { barrios } from "../src/fixtures/barrios.js";
import { createMapProjection, fitBounds, geometryBounds, interpolateView, ringsFor, isTap, labelAnchor, labelLevel, mapToScreen, panBy, screenToMap, viewBoxFor, zoomAt, zoomLimits } from "../src/map-view.js";
import { clusterCellSize, clusterMarkers, worstAirCategory } from "../src/marker-clusters.js";
import { deviceLocationBounds, requestApproximateLocation } from "../src/location.js";
import { createSelectionStore, historyIdentity, AIR_CATEGORY_IDS, DATA_STATUS, TRAFFIC_STATES, describeAirCategory, BICING_REFRESH_INTERVAL_MS, createNeighborhoodSummary, buildNeighborhoodHistory, buildLayerCsv, buildChartImage, renderHistoryChart, filterAirObservationsByBarrio, filterBicingObservationsByBarrio, filterTrafficObservationsByBarrio, filterWorksObservationsByBarrio, findBarrioAt } from "../src/domain.js";
import { createLanguageStore, translate } from "../src/i18n.js";
import { DATA_LAYERS, applyStoredLayerSelection, createLayerSelectionStore } from "../src/layer-selection.js";
import { SHEET_STATES, dragSheetHeight, lowerSheet, raiseSheet, settleSheet } from "../src/bottom-sheet.js";
import { describeSearchResults, moveActiveResult, searchBarrios } from "../src/barrio-search.js";
import { PANEL_TABS, moveTab } from "../src/panel-tabs.js";
import { describeSummaryCard, formatDistance, formatPublishedAt } from "../src/summary-cards.js";
import { barrioOfElement, describeElementDetail, filterElementHistory } from "../src/element-detail.js";
import { formatUrlState, resolveStartState } from "../src/url-state.js";

const store = createSelectionStore();
const languageStore = createLanguageStore();
const layerSelection = createLayerSelectionStore();
const currentSelection = () => ({ barrioId: store.read(), layers: layerSelection.read() });
// Al cargar, el fragmento de la URL (#barrio=<id>&capas=<lista>) manda sobre lo guardado; lo elegido se sigue guardando.
const startState = resolveStartState({
  hash: window.location.hash,
  stored: currentSelection(),
  barrioIds: barrios.map((barrio) => barrio.id)
});
if (startState.barrioId) store.write(startState.barrioId);
else store.clear();
for (const layer of DATA_LAYERS) {
  if (startState.layers.includes(layer)) layerSelection.activate(layer);
  else layerSelection.deactivate(layer);
}
const restoredLayers = applyStoredLayerSelection(document, layerSelection);

// Refleja el barrio y las Capas activas en el fragmento sin añadir entradas al historial.
function updateUrlState() {
  window.history.replaceState(window.history.state, "", formatUrlState(currentSelection()));
}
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
  historyNames = { bicing: t("layer.bicing"), air: t("layer.air"), traffic: t("layer.traffic"), works: t("layer.works") };
  const barrio = selectedBarrio();
  if (barrio) {
    renderBarrioHead(barrio);
    renderSummaryCards();
    if (neighborhoodHistories) renderHistory(neighborhoodHistories);
  }
  renderElementView();
  renderLegend();
  renderMapLayers();
  if (!searchList.hidden || searchStatus.textContent) showSearchResults();
});
const searchInput = document.querySelector("#barrio-search");
const searchList = document.querySelector("#barrio-options");
const searchStatus = document.querySelector("#barrio-search-status");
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
  const barrio = selectedBarrio();
  const element = document.querySelector("#export-element");
  const previous = element.value;
  element.replaceChildren(new Option("Todos", ""));
  if (!barrio) return;
  const result = filteredExportResult(layer, barrio);
  result.observations.forEach((item, index) => element.append(new Option(elementLabel(item), String(index))));
  // Al llegar datos nuevos se conserva el elemento elegido si sigue en la lista.
  if ([...element.options].some((option) => option.value === previous)) element.value = previous;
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
  const barrio = selectedBarrio();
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

// ---------- Vista del barrio: cabecera y pestañas Ahora, Histórico, Exportar y Alertas ----------
const barrioView = document.querySelector("#barrio-view");
const tabButtons = new Map(PANEL_TABS.map((tab) => [tab, document.querySelector(`#tab-${tab}`)]));
function selectTab(tab, { focus = false } = {}) {
  // Cambiar de pestaña vuelve al histórico del barrio entero.
  if (tab !== "history") showBarrioHistory();
  for (const [name, button] of tabButtons) {
    const selected = name === tab;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
    document.querySelector(`#${button.getAttribute("aria-controls")}`).hidden = !selected;
  }
  if (focus) tabButtons.get(tab).focus();
}

for (const [tab, button] of tabButtons) {
  button.addEventListener("click", () => selectTab(tab));
  button.addEventListener("keydown", (event) => {
    const next = moveTab(tab, event.key);
    if (!next) return;
    event.preventDefault();
    selectTab(next, { focus: true });
  });
}

const selectedBarrio = () => barrios.find((item) => item.id === store.read()) ?? null;

function renderBarrioHead(barrio) {
  document.querySelector("#barrio-name").textContent = barrio.name;
  document.querySelector("#barrio-district").textContent = barrio.district;
  document.querySelector("#geometry-version").textContent = t("barrio.geometry", { version: barrio.geometryVersion, source: barrio.geometrySource });
  document.querySelector("#close-barrio").setAttribute("aria-label", t("barrio.close", { name: barrio.name }));
  document.querySelector(".tabs").setAttribute("aria-label", t("tabs.label", { name: barrio.name }));
  document.querySelector("#alerts-barrio").textContent = t("alerts.forBarrio", { name: barrio.name });
}

// Pinta el barrio elegido; los datos de las Capas llegan después y vuelven a pintar las tarjetas.
function render(id, isRemembered = false) {
  const barrio = barrios.find((item) => item.id === id);
  if (!barrio) return;
  // Elegir barrio cierra la ficha y vuelve al histórico del barrio entero.
  closeElementDetail({ restoreFocus: false });
  elementHistory = null;
  renderBarrioHead(barrio);
  document.querySelector("#remembered").textContent = isRemembered ? "Tu última selección se ha recuperado en este dispositivo." : "Selección guardada solo en este dispositivo.";
  document.querySelector("#welcome").hidden = true;
  barrioView.hidden = false;
  document.querySelector("#history-element").hidden = true;
  document.querySelector("#history-grid").replaceChildren(historyLoading());
  document.querySelector("#export-preview").replaceChildren();
  document.querySelector("#export-note").textContent = "";
  renderSummaryCards();
  updateExportElements();
  refreshHistory(barrio);
}

function historyLoading() {
  const note = document.createElement("p");
  note.className = "hint";
  note.textContent = t("history.loading");
  return note;
}

// Cerrar el barrio vuelve a la vista de toda la ciudad.
function closeBarrio() {
  closeElementDetail({ restoreFocus: false });
  elementHistory = null;
  store.clear();
  updateUrlState();
  barrioView.hidden = true;
  document.querySelector("#welcome").hidden = false;
  document.querySelector("#remembered").textContent = "";
  showSelectedInSearch();
  highlightBarrio(null);
  animateTo(cityView());
  searchInput.focus();
}

document.querySelector("#close-barrio").addEventListener("click", closeBarrio);

// Pestaña Ahora: el Resumen de barrio, una tarjeta por Capa (src/summary-cards.js da su contenido).
function summaryCard(card) {
  const article = document.createElement("article");
  article.id = `card-${card.layer}`;
  article.className = `summary-card status-${card.status.id}`;
  article.tabIndex = -1;
  article.setAttribute("aria-labelledby", `card-${card.layer}-title`);

  const head = document.createElement("div");
  head.className = "card-head";
  const icon = document.createElement("span");
  icon.className = "card-icon";
  const chipIcon = document.querySelector(`#${card.layer}-toggle .chip-icon`);
  if (chipIcon) icon.append(chipIcon.cloneNode(true));
  const title = document.createElement("h3");
  title.id = `card-${card.layer}-title`;
  title.textContent = card.title;
  const status = document.createElement("span");
  status.className = `status-pill status-${card.status.id}`;
  status.append(markerSpan("status-icon", card.status.icon), card.status.text);
  head.append(icon, title, status);
  article.append(head);

  const paragraph = (className, text) => {
    if (!text) return;
    const element = document.createElement("p");
    element.className = className;
    element.textContent = text;
    article.append(element);
  };
  paragraph("card-main", card.main);
  paragraph("card-aggregate", card.aggregate);
  paragraph("card-note", card.note);

  if (card.items.length) {
    const details = document.createElement("details");
    details.className = "card-items";
    details.dataset.layer = card.layer;
    const summary = document.createElement("summary");
    summary.textContent = t("card.items", { count: card.items.length });
    const list = document.createElement("ul");
    list.className = "item-list";
    list.append(...card.items.map((item) => {
      const entry = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "item-button";
      button.dataset.element = elementKey(card.layer, item.observation);
      const name = document.createElement("strong");
      name.textContent = item.name;
      const meta = document.createElement("span");
      meta.textContent = item.meta;
      button.append(name, meta);
      button.addEventListener("click", () => openElementDetail(card.layer, item.observation, button));
      entry.append(button);
      return entry;
    }));
    details.append(summary, list);
    article.append(details);
  }

  paragraph("card-foot", card.provenance);

  if (card.showOnMap) {
    const show = document.createElement("button");
    show.type = "button";
    show.className = "button button-secondary button-small";
    show.textContent = t("card.showOnMap");
    show.addEventListener("click", async () => {
      await setLayerActive(card.layer, true);
      // El botón desaparece al activarse la Capa: el foco pasa a su tarjeta.
      document.querySelector(`#card-${card.layer}`)?.focus();
    });
    article.append(show);
  }
  return article;
}

function renderSummaryCards() {
  const barrio = selectedBarrio();
  if (!barrio) return;
  const container = document.querySelector("#summary-cards");
  // Las listas abiertas siguen abiertas cuando llegan datos nuevos.
  const open = new Set([...container.querySelectorAll("details[open]")].map((details) => details.dataset.layer));
  const summaryData = createNeighborhoodSummary({ barrio, bicing: bicingResult, air: airResult, traffic: trafficResult, works: worksResult });
  // Datos nuevos: la ficha abierta muestra los de su elemento.
  renderElementView();
  container.replaceChildren(...DATA_LAYERS.map((layer) => {
    const article = summaryCard(describeSummaryCard(summaryData, layer, { active: isLayerActive(layer), loading: !resultFor(layer), language }));
    if (open.has(layer)) article.querySelector("details")?.setAttribute("open", "");
    return article;
  }));
}

// ---------- Ficha de elemento (estación, Tramo u obra) ----------
// Sustituye la vista del barrio en el panel; src/element-detail.js da su contenido.
const elementView = document.querySelector("#element-view");
// { layer, identity, observation, reference, barrioId, title, trigger } mientras hay una ficha abierta.
let openElement = null;
// { layer, identity, label, barrioId } cuando la pestaña Histórico muestra un solo elemento.
let elementHistory = null;

// Clave de un elemento en el DOM (data-element) y para compararlo con la ficha abierta.
const keyOf = (layer, identity) => `${layer}|${identity}`;
const elementKey = (layer, observation) => keyOf(layer, historyIdentity(layer, observation));
const isOpenElement = (layer, observation) => openElement !== null && observation !== undefined
  && elementKey(layer, observation) === keyOf(openElement.layer, openElement.identity);

function renderElementView() {
  if (!openElement) return;
  const { layer, identity } = openElement;
  // Con datos nuevos de la Capa (Bicing se refresca solo), la ficha muestra los del mismo elemento.
  const fresh = resultFor(layer)?.observations?.find((item) => historyIdentity(layer, item) === identity);
  if (fresh) openElement.observation = { ...fresh, ...openElement.reference };
  const selected = selectedBarrio();
  const barrio = barrioOfElement(layer, openElement.observation, { selected });
  const detail = describeElementDetail({ layer, observation: openElement.observation, result: resultFor(layer), barrio, language });
  openElement.barrioId = barrio?.id ?? null;
  openElement.title = detail.title;

  document.querySelector("#element-back").textContent = selected ? t("detail.back", { name: selected.name }) : t("detail.backHome");
  const icon = document.querySelector(`#${layer}-toggle .chip-icon`);
  document.querySelector("#element-icon").replaceChildren(...(icon ? [icon.cloneNode(true)] : []));
  document.querySelector("#element-layer").textContent = detail.layerName;
  document.querySelector("#element-title").textContent = detail.title;
  const status = document.querySelector("#element-status");
  status.className = `status-pill status-${detail.status.id}`;
  status.replaceChildren(markerSpan("status-icon", detail.status.icon), detail.status.text);
  const note = document.querySelector("#element-note");
  note.hidden = !detail.note;
  note.textContent = detail.note ?? "";
  document.querySelector("#element-rows").replaceChildren(...detail.rows.flatMap(({ label, value }) => {
    const term = document.createElement("dt");
    term.textContent = label;
    const definition = document.createElement("dd");
    definition.textContent = value;
    return [term, definition];
  }));
  document.querySelector("#element-barrio").textContent = detail.barrio;
  document.querySelector("#element-provenance").textContent = detail.provenance;
  // Sin barrio conocido no hay histórico de barrio del que filtrar su serie.
  document.querySelector("#element-history").hidden = !barrio;
  const historyNote = document.querySelector("#element-history-note");
  historyNote.hidden = !barrio || !selected || barrio.id === selected.id;
  historyNote.textContent = historyNote.hidden ? "" : t("detail.historyIn", { name: barrio.name });
}

function openElementDetail(layer, observation, trigger = null) {
  openElement = {
    layer,
    identity: historyIdentity(layer, observation),
    observation,
    // La estación de referencia lo es respecto al barrio elegido: se conserva al refrescar los datos.
    reference: observation.isReference ? { isReference: true, distanceKm: observation.distanceKm } : null,
    barrioId: null,
    title: null,
    trigger
  };
  renderElementView();
  document.querySelector("#welcome").hidden = true;
  barrioView.hidden = true;
  elementView.hidden = false;
  revealPanel();
  highlightOpenElement();
  document.querySelector("#element-back").focus();
}

// Vuelve a la vista del barrio (o a la bienvenida). El foco vuelve a lo que abrió la ficha
// o, si ya no existe, a otro botón visible del mismo elemento.
function closeElementDetail({ restoreFocus = true } = {}) {
  if (!openElement) return;
  const { layer, identity, trigger } = openElement;
  openElement = null;
  elementView.hidden = true;
  if (selectedBarrio()) barrioView.hidden = false;
  else document.querySelector("#welcome").hidden = false;
  highlightOpenElement();
  if (!restoreFocus) return;
  const visible = (element) => element?.isConnected && !element.closest("[hidden], details:not([open]) > ul");
  const target = visible(trigger)
    ? trigger
    : [...document.querySelectorAll(`[data-element="${CSS.escape(keyOf(layer, identity))}"]`)].find(visible);
  (target ?? (selectedBarrio() ? tabButtons.get(currentTab()) : searchInput)).focus();
}

const currentTab = () => [...tabButtons].find(([, button]) => button.getAttribute("aria-selected") === "true")?.[0] ?? PANEL_TABS[0];

document.querySelector("#element-back").addEventListener("click", () => closeElementDetail());
document.addEventListener("keydown", (event) => {
  // El buscador usa Esc para cerrar sus sugerencias.
  if (event.key !== "Escape" || !openElement || event.defaultPrevented || event.target === searchInput) return;
  event.preventDefault();
  closeElementDetail();
});

// "Ver histórico de este elemento": la pestaña Histórico del barrio del elemento, solo con su serie.
document.querySelector("#element-history").addEventListener("click", () => {
  if (!openElement?.barrioId) return;
  const { layer, identity, title, barrioId } = openElement;
  closeElementDetail({ restoreFocus: false });
  if (store.read() !== barrioId) chooseBarrio(barrioId);
  selectTab("history");
  elementHistory = { layer, identity, label: title, barrioId };
  renderHistoryView();
  document.querySelector("#history-back").focus();
});

function showBarrioHistory() {
  if (!elementHistory) return;
  elementHistory = null;
  renderHistoryView();
}

document.querySelector("#history-back").addEventListener("click", () => {
  showBarrioHistory();
  tabButtons.get("history").focus();
});

// Destaca en el mapa el marcador (o el grupo que lo contiene) y el Tramo del elemento abierto.
function highlightOpenElement() {
  for (const [layer, state] of markerLayers) {
    for (const element of state.elements.values()) {
      element.classList.toggle("is-open", markerGroups.get(element)?.items.some(({ observation }) => isOpenElement(layer, observation)) ?? false);
    }
  }
  for (const line of document.querySelectorAll("#traffic-segments .traffic-tramo-line")) {
    const open = isOpenElement("traffic", tramoLines.get(line));
    line.classList.toggle("is-open", open);
    // Encima de los demás Tramos, para que se vea entero.
    if (open && line.nextSibling) line.parentNode.append(line);
  }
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

function renderHistoryView() {
  if (neighborhoodHistories) renderHistory(neighborhoodHistories);
  else if (elementHistory) document.querySelector("#history-element").hidden = false;
}

// Pestaña Histórico: el del barrio entero o, tras "Ver histórico de este elemento", solo la serie de ese elemento.
function renderHistory(histories) {
  const grid = document.querySelector("#history-grid");
  const header = document.querySelector("#history-element");
  const element = elementHistory;
  header.hidden = !element;
  if (!element) {
    grid.replaceChildren(...Object.entries(histories).map(([layer, data]) => historyCard(layer, data)));
    return;
  }
  const barrio = barrios.find((item) => item.id === element.barrioId);
  document.querySelector("#history-element-title").textContent = t("history.elementTitle", { name: element.label });
  document.querySelector("#history-back").textContent = t("history.backToBarrio", { name: barrio?.name ?? "" });
  const history = histories[element.layer];
  // Mientras llega el histórico del barrio del elemento, no se muestra el de otro barrio.
  if (history?.barrio?.id !== element.barrioId) {
    grid.replaceChildren(historyLoading());
    return;
  }
  grid.replaceChildren(historyCard(element.layer, filterElementHistory(history, element), { single: true }));
}

function historyCard(layer, data, { single = false } = {}) {
  const card = document.createElement("article");
  card.className = `history-card ${layer === "works" ? "history-works" : ""}`;
  const title = document.createElement("h3");
  title.textContent = historyNames[layer];
  const meta = document.createElement("p");
  meta.textContent = data.hasHistory ? `${data.series.length} serie(s) · ${historyUnits[layer]}` : "Este Barrio no tiene histórico disponible.";
  if (single) meta.textContent = historyUnits[layer];
  card.append(title, meta);
  if (!data.hasHistory) {
    const empty = document.createElement("div");
    empty.className = "history-empty";
    empty.textContent = single ? t("history.elementEmpty") : "Este Barrio no tiene histórico disponible para esta Capa.";
    card.append(empty);
    return card;
  }
  if (layer !== "works") {
    const chart = document.createElement("div");
    chart.innerHTML = historyChart(data);
    if (chart.firstElementChild) card.append(chart.firstElementChild);
  }
  data.series.forEach((series) => {
    if (layer === "works") {
      card.append(worksEvents(series));
      return;
    }
    const item = document.createElement("div");
    item.className = "history-series";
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
}

// Una obra no es una línea: cada cambio publicado es un evento con su fecha.
function worksEvents(series) {
  const item = document.createElement("div");
  item.className = "history-series history-event";
  const name = document.createElement("strong");
  name.textContent = series.label;
  const list = document.createElement("ol");
  list.className = "history-events";
  list.append(...series.points.map((point) => {
    const entry = document.createElement("li");
    const time = document.createElement("time");
    if (point.publishedAt) time.dateTime = point.publishedAt;
    time.textContent = formatPublishedAt(point.publishedAt, language) ?? point.publishedAt ?? t("card.publishedMissing");
    const parts = [point.value ?? t("history.workChange")];
    if (point.origin === "captured") parts.push(t("history.captured"));
    if (point.limitations?.length) parts.push(t("card.limitations", { list: point.limitations.join("; ") }));
    entry.append(time, ` · ${parts.join(" · ")}`);
    return entry;
  }));
  item.append(name, list);
  return item;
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
    renderHistory(histories);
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

// ---------- Capas: datos de cada fuente ----------
const isLayerActive = (layer) => document.querySelector(`#${layer}-toggle`).getAttribute("aria-pressed") === "true";

async function refreshAir() {
  try {
    const response = await fetch("/api/air");
    airResult = await response.json();
  } catch {
    if (!airResult) airResult = { status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null, source: null };
  }
  renderSummaryCards();
  renderMapLayer("air");
}

async function refreshTraffic() {
  try {
    const response = await fetch("/api/traffic");
    trafficResult = await response.json();
  } catch {
    if (!trafficResult) trafficResult = { status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null, source: null };
  }
  renderSummaryCards();
  renderMapLayer("traffic");
}

async function refreshWorks() {
  try {
    const response = await fetch("/api/works");
    worksResult = await response.json();
  } catch {
    if (!worksResult) worksResult = { status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null, source: null };
  }
  renderSummaryCards();
  renderMapLayer("works");
}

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

function markerButton(layer, className, group, label, barrio) {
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
  button.classList.toggle("is-open", group.items.some(({ observation }) => isOpenElement(layer, observation)));
  return button;
}

// Un marcador individual abre la ficha de su elemento en el panel.
function singleMarker(layer, group, result, barrio) {
  const button = singleMarkerButton(layer, group, result, barrio);
  const { observation } = group.items[0];
  button.dataset.element = elementKey(layer, observation);
  button.addEventListener("click", () => openElementDetail(layer, observation, button));
  return button;
}

function singleMarkerButton(layer, group, result, barrio) {
  const { observation } = group.items[0];
  if (layer === "bicing") {
    const bikes = [observation.mechanicalBikes, observation.electricBikes].every(Number.isFinite)
      ? observation.mechanicalBikes + observation.electricBikes
      : "?";
    const label = `${observation.name}: ${observation.mechanicalBikes} mecánicas · ${observation.electricBikes} eléctricas · ${observation.docksAvailable} anclajes · ${result.publishedAt ?? "sin hora publicada"} · ${result.source ?? "Fuente canónica no publicada"}`;
    const button = markerButton(layer, "marker-bicing", group, label, barrio);
    button.append(markerSpan("marker-text", bikes));
    return button;
  }
  if (layer === "air") {
    const presentation = describeAirCategory(observation.category, language);
    // Si el barrio no tiene estación, la más cercana es su zona de referencia (como en el panel).
    const reference = barrio && filterAirObservationsByBarrio(result, barrio).observations.find((station) => station.isReference);
    const isReference = reference && historyIdentity("air", reference) === historyIdentity("air", observation);
    const label = `${observation.name}: ${presentation.text}${isReference ? ` · ${t("card.air.referenceTag", { distance: formatDistance(reference.distanceKm, language) })}` : ""}`;
    const button = markerButton(layer, `marker-air air-${presentation.id ?? "unknown"}`, group, label, barrio);
    button.append(markerSpan("marker-text", presentation.icon));
    return button;
  }
  const label = `${published(observation.location)}: ${published(observation.description)}${observation.isNew ? ` · ${t("legend.worksNew")}` : ""}`;
  const button = markerButton(layer, "marker-works", group, label, barrio);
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
  const button = markerButton(layer, `marker-cluster marker-${layer}`, group, label, barrio);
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

// Tramos: una línea por Tramo con un trazo distinto por estado; se enfocan, tienen aria-label
// y abren su ficha con un pulso (ver endPointer) o con Enter y Espacio.
const tramoLines = new WeakMap();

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
    group.setAttribute("class", `traffic-tramo-line traffic-${tramo.state}${outside ? " is-outside" : ""}${isOpenElement("traffic", tramo) ? " is-open" : ""}`);
    group.setAttribute("tabindex", "0");
    group.setAttribute("role", "button");
    group.setAttribute("aria-label", label);
    group.dataset.element = elementKey("traffic", tramo);
    tramoLines.set(group, tramo);
    group.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      openElementDetail("traffic", tramo, group);
    });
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
  // El Tramo abierto, encima de los demás.
  const open = svg.querySelector(".traffic-tramo-line.is-open");
  if (open) svg.append(open);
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
  renderSummaryCards();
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
  renderSummaryCards();
  updateExportElements();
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

function startGesture(barrioId, tramoLine = null) {
  const points = [...pointers.values()];
  if (points.length === 1) {
    gesture = { kind: "pan", start: points[0], view, barrioId, tramoLine, moved: false };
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
  startGesture(event.target.closest(".barrio")?.dataset.id ?? null, event.target.closest(".traffic-tramo-line"));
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
  // Un pulso sobre un Tramo abre su ficha antes que elegir el barrio de debajo.
  const tap = event.type === "pointerup" && gesture?.kind === "pan" && !gesture.moved ? gesture : null;
  gesture = null;
  mapElement.classList.remove("dragging");
  if (tap?.tramoLine && tramoLines.has(tap.tramoLine)) openElementDetail("traffic", tramoLines.get(tap.tramoLine), tap.tramoLine);
  else if (tap?.barrioId) chooseBarrio(tap.barrioId);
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
  updateUrlState();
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
  updateUrlState();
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
  renderSummaryCards();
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
updateUrlState();
