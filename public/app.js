import { barrios } from "../src/fixtures/barrios.js";
import { createSelectionStore, createPublicDataSeam, DATA_STATUS, describeDataStatus, BICING_REFRESH_INTERVAL_MS, filterBicingObservationsByBarrio } from "../src/domain.js";

const store = createSelectionStore();
const select = document.querySelector("#barrio");
const summary = document.querySelector("#summary");
const layers = [
  ["Bicing", "bicing"], ["Calidad del aire", "air"], ["Tráfico", "traffic"], ["Obras", "works"]
];
const seam = createPublicDataSeam();
const MAP_BOUNDS = Object.freeze({ minLongitude: 2.08, maxLongitude: 2.25, minLatitude: 41.32, maxLatitude: 41.47 });
let bicingResult = null;
let bicingTimer = null;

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
      : seam.query({ barrioId: barrio.id, layer });
    resultPromise.then((result) => {
      const displayResult = layer === "bicing" ? filterBicingObservationsByBarrio(result, barrio) : result;
      card.classList.toggle("stale", displayResult.status === DATA_STATUS.STALE);
      card.querySelector("p").textContent = describeDataStatus(displayResult);
      card.querySelector("small").textContent = displayResult.observations.length ? `${displayResult.observations.length} estación(es) · ${displayResult.publishedAt ?? "sin hora publicada"} · ${displayResult.source ?? "Fuente canónica no publicada"}` : "No hay observaciones para mostrar.";
      if (layer === "bicing") renderBicingMarkers(result, displayResult);
    });
    return card;
  }));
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
    const left = Math.round((station.longitude - MAP_BOUNDS.minLongitude) / (MAP_BOUNDS.maxLongitude - MAP_BOUNDS.minLongitude) * 100);
    const top = Math.round((MAP_BOUNDS.maxLatitude - station.latitude) / (MAP_BOUNDS.maxLatitude - MAP_BOUNDS.minLatitude) * 100);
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

function drawOfficialMap() {
  const svg = document.querySelector("#barrio-map");
  const ringsFor = (geometry) => geometry.type === "Polygon" ? geometry.coordinates : geometry.coordinates.flat();
  const allPoints = barrios.flatMap(({ geometry }) => ringsFor(geometry)).flat();
  const xs = allPoints.map(([x]) => x), ys = allPoints.map(([, y]) => y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const project = ([x, y]) => `${((x - minX) / (maxX - minX) * 100).toFixed(2)},${(100 - (y - minY) / (maxY - minY) * 100).toFixed(2)}`;
  barrios.forEach(({ geometry, name }) => ringsFor(geometry).forEach((ring) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", `M ${ring.map(project).join(" L ")} Z`);
    path.setAttribute("aria-label", name);
    svg.append(path);
  }));
}
drawOfficialMap();

select.addEventListener("change", () => {
  if (!select.value) return;
  store.write(select.value);
  render(select.value);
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

document.querySelector("#locate").addEventListener("click", () => {
  const note = document.querySelector("#location-note");
  if (!navigator.geolocation) { note.textContent = "Este dispositivo no ofrece ubicación. Puedes elegir el barrio manualmente."; return; }
  note.textContent = "Solicitando permiso…";
  navigator.geolocation.getCurrentPosition(() => { note.textContent = "Ubicación recibida. Elige el barrio que quieras consultar."; }, () => { note.textContent = "No hemos podido acceder a tu ubicación. Puedes elegir el barrio manualmente."; });
});

const previous = store.read();
if (previous) render(previous, true);
