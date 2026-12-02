import { DATA_LAYERS } from "./layer-selection.js";

// Las Capas conocidas de una lista, sin repetir y siempre en el orden de DATA_LAYERS.
const knownLayers = (list) => DATA_LAYERS.filter((layer) => list.includes(layer));

// Fragmento compartible: #barrio=<id>&capas=<lista separada por comas>. Sin barrio (vista de ciudad), solo #capas=<lista>.
export function formatUrlState({ barrioId, layers }) {
  const params = new URLSearchParams();
  if (barrioId) params.set("barrio", barrioId);
  params.set("capas", knownLayers(layers).join(","));
  return `#${params.toString().replaceAll("%2C", ",")}`;
}

// Lee el fragmento. Un barrio desconocido se ignora (vista de ciudad) y las Capas desconocidas se descartan.
// layers es null si el fragmento no trae capas. Devuelve null si no trae nada aprovechable: ni un barrio conocido ni capas.
export function readUrlState(hash, barrioIds) {
  const params = new URLSearchParams(String(hash ?? "").replace(/^#/, ""));
  const requestedBarrio = params.get("barrio");
  const barrioId = barrioIds.includes(requestedBarrio) ? requestedBarrio : null;
  if (!barrioId && !params.has("capas")) return null;
  return {
    barrioId,
    layers: params.has("capas") ? knownLayers(params.get("capas").split(",")) : null
  };
}

// Estado con el que arranca la página: la URL tiene prioridad sobre lo guardado en el navegador.
export function resolveStartState({ hash, stored, barrioIds }) {
  const fromUrl = readUrlState(hash, barrioIds);
  if (!fromUrl) return stored;
  return { barrioId: fromUrl.barrioId, layers: fromUrl.layers ?? stored.layers };
}
