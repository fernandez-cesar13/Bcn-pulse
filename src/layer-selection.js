export const DATA_LAYERS = Object.freeze(["bicing", "air", "traffic", "works"]);
export const LAYER_SELECTION_STORAGE_KEY = "bcn-pulse:layers";

function parseSelection(stored) {
  if (stored === null || stored === undefined) return { valid: true, layers: [] };
  let parsed;
  try {
    parsed = JSON.parse(stored);
  } catch {
    return { valid: false, layers: [] };
  }
  if (!Array.isArray(parsed) || parsed.some((layer) => !DATA_LAYERS.includes(layer))) {
    return { valid: false, layers: [] };
  }
  if (new Set(parsed).size !== parsed.length) return { valid: false, layers: [] };
  return { valid: true, layers: parsed.slice() };
}

export function createLayerSelectionStore(storage = globalThis.localStorage, key = LAYER_SELECTION_STORAGE_KEY) {
  return {
    read() {
      const selection = parseSelection(storage?.getItem(key));
      if (!selection.valid) storage?.setItem(key, JSON.stringify([]));
      return selection.layers;
    },
    activate(layer) {
      if (!DATA_LAYERS.includes(layer)) throw new Error("Unknown layer");
      const current = this.read();
      if (current.includes(layer)) return current;
      const next = [...current, layer];
      storage?.setItem(key, JSON.stringify(next));
      return next;
    },
    deactivate(layer) {
      if (!DATA_LAYERS.includes(layer)) throw new Error("Unknown layer");
      const next = this.read().filter((item) => item !== layer);
      storage?.setItem(key, JSON.stringify(next));
      return next;
    }
  };
}

// Marca cada chip de Capa (#<capa>-toggle, un botón con aria-pressed) según la selección guardada.
export function applyStoredLayerSelection(document, store) {
  const active = store.read();
  for (const layer of DATA_LAYERS) {
    document.querySelector(`#${layer}-toggle`)?.setAttribute("aria-pressed", String(active.includes(layer)));
  }
  return active;
}
