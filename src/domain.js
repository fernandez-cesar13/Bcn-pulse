import { barrios } from "./fixtures/barrios.js";

export const DATA_STATUS = Object.freeze({
  AVAILABLE: "available",
  UNAVAILABLE: "unavailable",
  STALE: "stale"
});

export function createSelectionStore(storage = globalThis.localStorage, key = "bcn-pulse:barrio") {
  return {
    read() {
      const id = storage?.getItem(key);
      return id && barrios.some((barrio) => barrio.id === id) ? id : null;
    },
    write(id) {
      if (!barrios.some((barrio) => barrio.id === id)) throw new Error("Unknown barrio");
      storage?.setItem(key, id);
      return id;
    },
    clear() {
      storage?.removeItem(key);
    }
  };
}

export function createPublicDataSeam(fixtures = {}) {
  const layers = ["bicing", "air", "traffic", "works"];
  const ingested = new Map(Object.entries(fixtures));
  return {
    async query({ barrioId, layer }) {
      if (!barrios.some((barrio) => barrio.id === barrioId)) throw new Error("Unknown barrio");
      if (!layers.includes(layer)) throw new Error("Unknown layer");
      return ingested.get(layer) ?? { status: DATA_STATUS.UNAVAILABLE, observations: [], publishedAt: null };
    },
    async ingest(layer, payload) {
      if (!layers.includes(layer)) throw new Error("Unknown layer");
      if (!payload || !Array.isArray(payload.observations)) throw new Error("Invalid fixture payload");
      ingested.set(layer, payload);
      return { layer, ...payload };
    }
  };
}

export function describeDataStatus(result) {
  const labels = {
    [DATA_STATUS.AVAILABLE]: "Disponible",
    [DATA_STATUS.UNAVAILABLE]: "No disponible",
    [DATA_STATUS.STALE]: "Desactualizado"
  };
  return labels[result?.status] ?? labels[DATA_STATUS.UNAVAILABLE];
}
