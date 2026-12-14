// Ficha de un elemento (estación, Tramo u obra) y su histórico.
// El histórico de un elemento es su serie dentro del de su barrio (buildNeighborhoodHistory),
// que ya agrupa las observaciones por identidad: aquí solo se filtra, sin pedir nada nuevo al servidor.
import { TRAFFIC_STATES, describeAirCategory, findBarrioAt, filterTrafficObservationsByBarrio, filterWorksObservationsByBarrio, historyIdentity } from "./domain.js";
import { describeLimitations, translate, translateDataText } from "./i18n.js";
import { describeFreshness, formatDistance, formatPublishedAt } from "./summary-cards.js";
import { barrios } from "./fixtures/barrios.js";

const coordinate = (value) => (value === null || value === undefined || value === "" ? NaN : Number(value));

function contains(layer, observation, barrio) {
  const filter = { traffic: filterTrafficObservationsByBarrio, works: filterWorksObservationsByBarrio }[layer];
  if (filter) return filter({ observations: [observation] }, barrio).observations.length > 0;
  return findBarrioAt({ longitude: coordinate(observation.longitude), latitude: coordinate(observation.latitude) }, [barrio]) !== null;
}

// Barrio al que pertenece el elemento: el elegido si lo contiene; si no, el primero que lo contiene.
// La estación de aire de referencia es de su propio barrio, no del que la usa como referencia.
export function barrioOfElement(layer, observation, { selected = null, areas = barrios } = {}) {
  if (selected && contains(layer, observation, selected)) return selected;
  return areas.find((barrio) => contains(layer, observation, barrio)) ?? null;
}

export function filterElementHistory(history, { identity, label = null }) {
  const series = (history?.series ?? []).filter((item) => item.identity === identity);
  return {
    ...history,
    element: { identity, label },
    series,
    gaps: (history?.gaps ?? []).filter((gap) => gap.identity === identity),
    hasHistory: series.length > 0,
    provenance: {
      ...history?.provenance,
      limitations: [...new Set(series.flatMap((item) => item.points.flatMap((point) => point.limitations ?? [])))]
    }
  };
}

// El valor de un punto del histórico (historicalValue en domain.js) tal como se lee en la interfaz.
export function describeHistoryValue(layer, value, language = "es") {
  const t = (key, values) => translate(language, key, values);
  if (layer === "bicing") return t("history.bicingValue", { mechanical: value.mechanicalBikes ?? "—", electric: value.electricBikes ?? "—", docks: value.docksAvailable ?? "—" });
  if (layer === "traffic") {
    const state = TRAFFIC_STATES.find((known) => known === value);
    return state ? t(`traffic.${state}`) : value ?? t("card.notPublished");
  }
  if (layer === "works") return value ?? t("history.workChange");
  if (isMissing(value)) return t("chart.noCategory");
  // El aire guarda el índice publicado, si lo hay, o la categoría ICQA.
  return Number.isFinite(Number(value)) ? String(value) : describeAirCategory(value, language).text;
}

const ROWS = {
  bicing: (observation) => [
    ["detail.bicing.mechanical", observation.mechanicalBikes],
    ["detail.bicing.electric", observation.electricBikes],
    ["detail.bicing.docks", observation.docksAvailable]
  ],
  air: (observation, t, language) => [
    ["detail.air.category", describeAirCategory(observation.category, language).text],
    ["detail.air.index", observation.index],
    ["detail.air.determinants", observation.determinants?.length ? observation.determinants.join(", ") : null, { optional: true }],
    ["detail.air.table", observation.tableVersion, { optional: true }]
  ],
  traffic: (observation, t) => [
    ["detail.traffic.state", TRAFFIC_STATES.includes(observation.state) ? t(`traffic.${observation.state}`) : null]
  ],
  works: (observation, t, language) => [
    ["detail.works.title", observation.title],
    ["detail.works.description", observation.description],
    ["detail.works.start", observation.startDate],
    ["detail.works.end", observation.endDate],
    ["detail.works.impact", observation.impacts?.length ? observation.impacts.map((impact) => translateDataText(impact, language)).join(" · ") : null],
    ["detail.works.url", isMissing(observation.url) ? null : t("detail.works.openUrl"), { href: observation.url }]
  ]
};

const isMissing = (value) => value === null || value === undefined || value === "";

function elementNote(layer, observation, t, language) {
  if (layer === "air" && observation.isReference) return t("card.air.referenceTag", { distance: formatDistance(observation.distanceKm, language) });
  if (layer === "works" && observation.isNew) return t("legend.worksNew");
  return null;
}

// Contenido de la ficha: valores del elemento, su barrio, la Procedencia con la hora publicada
// por la fuente (la del elemento si la publica; si no, la de la Capa) y la frescura de la Capa.
export function describeElementDetail({ layer, observation, result, barrio = null, language = "es" }) {
  const t = (key, values) => translate(language, key, values);
  const rows = ROWS[layer](observation, t, language)
    .filter(([, value, options]) => !(options?.optional && isMissing(value)))
    .map(([key, value, options]) => ({
      label: t(key),
      value: isMissing(value) ? t("card.notPublished") : String(value),
      ...(options?.href ? { href: options.href } : {})
    }));
  const limitations = [...(observation.limitations ?? []), ...(observation.provenance ? [observation.provenance] : [])];
  const provenance = t("card.provenance", {
    source: result?.source ?? t("card.sourceMissing"),
    published: formatPublishedAt(observation.publishedAt ?? result?.publishedAt, language) ?? t("card.publishedMissing")
  });
  return {
    layer,
    identity: historyIdentity(layer, observation),
    title: translateDataText(observation.name, language) ?? observation.location ?? historyIdentity(layer, observation) ?? t("detail.unnamed"),
    layerName: t(`chip.${layer}`),
    status: describeFreshness(result?.status, { language }),
    rows,
    note: elementNote(layer, observation, t, language),
    barrio: barrio ? t("detail.barrio", { name: barrio.name }) : t("detail.barrioUnknown"),
    provenance: limitations.length ? `${provenance} · ${describeLimitations(limitations, language)}` : provenance
  };
}
