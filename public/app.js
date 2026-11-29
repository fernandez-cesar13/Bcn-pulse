import { barrios } from "../src/fixtures/barrios.js";
import { createSelectionStore, createPublicDataSeam, DATA_STATUS, describeDataStatus } from "../src/domain.js";

const store = createSelectionStore();
const select = document.querySelector("#barrio");
const summary = document.querySelector("#summary");
const layers = [
  ["Bicing", "bicing"], ["Calidad del aire", "air"], ["Tráfico", "traffic"], ["Obras", "works"]
];
const seam = createPublicDataSeam();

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
    seam.query({ barrioId: barrio.id, layer }).then((result) => {
      card.classList.toggle("stale", result.status === DATA_STATUS.STALE);
      card.querySelector("p").textContent = describeDataStatus(result);
      card.querySelector("small").textContent = result.observations.length ? `${result.observations.length} observación(es) · ${result.publishedAt ?? "sin hora publicada"} · ${result.source ?? "Fuente canónica no publicada"}` : "No hay observaciones para mostrar.";
    });
    return card;
  }));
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

document.querySelector("#locate").addEventListener("click", () => {
  const note = document.querySelector("#location-note");
  if (!navigator.geolocation) { note.textContent = "Este dispositivo no ofrece ubicación. Puedes elegir el barrio manualmente."; return; }
  note.textContent = "Solicitando permiso…";
  navigator.geolocation.getCurrentPosition(() => { note.textContent = "Ubicación recibida. Elige el barrio que quieras consultar."; }, () => { note.textContent = "No hemos podido acceder a tu ubicación. Puedes elegir el barrio manualmente."; });
});

const previous = store.read();
if (previous) render(previous, true);
