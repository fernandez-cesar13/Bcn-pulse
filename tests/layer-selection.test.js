import test from "node:test";
import assert from "node:assert/strict";
import { applyStoredLayerSelection, createLayerSelectionStore } from "../src/layer-selection.js";

const LAYERS = ["bicing", "air", "traffic", "works"];

function memoryStorage(initial = new Map()) {
  return {
    getItem: (key) => initial.get(key) ?? null,
    setItem: (key, value) => initial.set(key, value),
    removeItem: (key) => initial.delete(key)
  };
}

function openStore(initial) {
  const storage = memoryStorage(initial);
  return { storage, store: createLayerSelectionStore(storage, "layers") };
}

// Cada Capa se activa con un chip: un botón con aria-pressed.
function chip() {
  const attributes = new Map([["aria-pressed", "true"]]);
  return {
    setAttribute: (name, value) => attributes.set(name, String(value)),
    get pressed() { return attributes.get("aria-pressed") === "true"; }
  };
}

function pageWithEveryLayerChecked() {
  const toggles = Object.fromEntries(LAYERS.map((layer) => [layer, chip()]));
  return {
    toggles,
    querySelector(selector) {
      const layer = selector.replace("#", "").replace("-toggle", "");
      return toggles[layer] ?? null;
    }
  };
}

test("la primera visita no activa ninguna Capa", () => {
  const { store } = openStore();
  const page = pageWithEveryLayerChecked();

  assert.deepEqual(applyStoredLayerSelection(page, store), []);
  for (const layer of LAYERS) assert.equal(page.toggles[layer].pressed, false);
});

test("cada Capa se activa y desactiva de forma independiente y la selección se conserva", () => {
  const { storage, store } = openStore();

  assert.deepEqual(store.activate("traffic"), ["traffic"]);
  assert.deepEqual(store.activate("bicing"), ["traffic", "bicing"]);
  assert.deepEqual(store.deactivate("traffic"), ["bicing"]);
  assert.deepEqual(store.deactivate("air"), ["bicing"]);
  assert.deepEqual(createLayerSelectionStore(storage, "layers").read(), ["bicing"]);
  assert.throws(() => store.activate("inventada"), /Unknown layer/);
  assert.deepEqual(createLayerSelectionStore(storage, "layers").read(), ["bicing"]);

  const page = pageWithEveryLayerChecked();
  assert.deepEqual(applyStoredLayerSelection(page, createLayerSelectionStore(storage, "layers")), ["bicing"]);
  assert.equal(page.toggles.bicing.pressed, true);
  assert.equal(page.toggles.air.pressed, false);
  assert.equal(page.toggles.traffic.pressed, false);
  assert.equal(page.toggles.works.pressed, false);
});

test("una selección inválida o corrupta vuelve a ninguna Capa activa", () => {
  const corruptValues = [
    "{no es json",
    JSON.stringify(["bicing", "inventada"]),
    JSON.stringify({ bicing: true }),
    JSON.stringify(["bicing", "bicing"]),
    JSON.stringify([1, "air"]),
    "null"
  ];

  for (const corrupt of corruptValues) {
    const { storage, store } = openStore(new Map([["layers", corrupt]]));
    const page = pageWithEveryLayerChecked();

    assert.deepEqual(applyStoredLayerSelection(page, store), []);
    for (const layer of LAYERS) assert.equal(page.toggles[layer].pressed, false);
    assert.deepEqual(createLayerSelectionStore(storage, "layers").read(), []);

    const recovered = createLayerSelectionStore(storage, "layers");
    assert.deepEqual(recovered.activate("air"), ["air"]);
    assert.deepEqual(createLayerSelectionStore(storage, "layers").read(), ["air"]);
  }
});
