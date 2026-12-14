// Pestaña Ahora: una tarjeta por Capa a partir del Resumen de barrio (createNeighborhoodSummary).
// Cada elemento de la lista lleva su observación, para abrir su ficha.
// Solo da forma a lo que ya calcula el resumen: no inventa agregados nuevos.
import { DATA_STATUS, TRAFFIC_STATES, describeAirCategory } from "./domain.js";
import { describeLimitations, translate, translateDataText } from "./i18n.js";

const STATUS_ICONS = { updated: "✓", stale: "⚠", unavailable: "✕", loading: "…" };

function cardStatus(status, loading) {
  if (loading) return "loading";
  if (status === DATA_STATUS.STALE) return "stale";
  if (status === DATA_STATUS.UNAVAILABLE) return "unavailable";
  return "updated";
}

// Frescura de una Capa (actualizada, desactualizada, no disponible o cargando), con icono y texto.
export function describeFreshness(status, { loading = false, language = "es" } = {}) {
  const id = cardStatus(status, loading);
  return { id, icon: STATUS_ICONS[id], text: translate(language, `card.status.${id}`) };
}

// La hora publicada por la fuente, en la hora de Barcelona.
export function formatPublishedAt(value, language) {
  const time = Date.parse(value ?? "");
  if (!Number.isFinite(time)) return null;
  return new Intl.DateTimeFormat(language, { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Madrid" }).format(time);
}

// Distancia de la estación de referencia al centro del barrio: metros por debajo de 1 km, después km con un decimal.
export function formatDistance(distanceKm, language = "es") {
  if (distanceKm < 1) return `${Math.round(distanceKm * 1000)} m`;
  return `${new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(distanceKm)} km`;
}

function airItem(station, t, language) {
  const presentation = describeAirCategory(station.category, language);
  const parts = [presentation.text];
  if (station.isReference) parts.push(t("card.air.referenceTag", { distance: formatDistance(station.distanceKm, language) }));
  return { name: translateDataText(station.name, language), meta: parts.join(" · "), observation: station };
}

const LAYER_CONTENT = {
  works(data, t, language) {
    const missing = t("card.notPublished");
    return {
      main: t("card.works.main", { count: data.items.length }),
      items: data.items.map((work) => ({
        name: work.location ?? t("card.works.locationMissing"),
        meta: [
          work.isNew ? t("legend.worksNew") : null,
          work.description ?? t("card.works.descriptionMissing"),
          t("card.works.dates", { start: work.startDate ?? missing, end: work.endDate ?? missing }),
          t("card.works.impact", { impact: work.impacts?.length ? work.impacts.map((impact) => translateDataText(impact, language)).join(" · ") : missing })
        ].filter(Boolean).join(" · "),
        observation: work
      }))
    };
  },
  traffic(data, t, language) {
    const counts = TRAFFIC_STATES.filter((state) => data.byState[state]).map((state) => `${data.byState[state]} ${t(`traffic.${state}`)}`);
    return {
      main: t("card.traffic.main", { count: data.total }),
      aggregate: t("card.traffic.aggregate", { counts: counts.join(" · ") }),
      items: data.observations.map((tramo) => ({ name: translateDataText(tramo.name, language), meta: t(`traffic.${tramo.state}`), observation: tramo }))
    };
  },
  air(data, t, language) {
    const stations = data.stations ?? [];
    const reference = stations.find((station) => station.isReference);
    if (reference) {
      return {
        main: t("card.air.noStation"),
        note: t("card.air.reference", { name: translateDataText(reference.name, language), distance: formatDistance(reference.distanceKm, language) }),
        items: [airItem(reference, t, language)]
      };
    }
    const main = stations.length === 1
      ? describeAirCategory(stations[0].category, language).text
      : t("card.air.stations", { count: stations.length });
    return { main, items: stations.map((station) => airItem(station, t, language)) };
  },
  bicing(data, t) {
    return {
      main: t("card.bicing.main", { bikes: data.bikes, docks: data.docksAvailable }),
      aggregate: t("card.bicing.aggregate", { count: data.stationCount }),
      items: data.observations.map((station) => ({
        name: station.name,
        meta: t("card.bicing.item", { mechanical: station.mechanicalBikes, electric: station.electricBikes, docks: station.docksAvailable }),
        observation: station
      }))
    };
  }
};

// Sin datos (cargando o no disponible) o sin elementos en el barrio, la tarjeta no muestra sumas a cero.
function contentFor(layer, data, status, t, language) {
  if (status === "loading") return { main: null };
  if (status === "unavailable") return { main: t("card.unavailable") };
  if (!data.observations.length) {
    return { main: t(`card.${layer}.empty`), note: status === "stale" ? t("card.staleEmpty") : null };
  }
  return LAYER_CONTENT[layer](data, t, language);
}

// Procedencia (glosario): fuente canónica, hora publicada y limitaciones publicadas de sus elementos.
function provenance(data, t, language) {
  const text = t("card.provenance", {
    source: data.source ?? t("card.sourceMissing"),
    published: formatPublishedAt(data.publishedAt, language) ?? t("card.publishedMissing")
  });
  const limitations = [...new Set((data.observations ?? []).flatMap((observation) => observation.limitations ?? []))];
  return limitations.length ? `${text} · ${describeLimitations(limitations, language)}` : text;
}

export function describeSummaryCard(summary, layer, { active = false, loading = false, language = "es" } = {}) {
  const t = (key, values) => translate(language, key, values);
  const data = summary[layer] ?? {};
  const freshness = describeFreshness(data.status, { loading, language });
  const status = freshness.id;
  const content = contentFor(layer, data, status, t, language);
  return {
    layer,
    title: t(`chip.${layer}`),
    status: freshness,
    main: content.main,
    aggregate: content.aggregate ?? null,
    note: content.note ?? null,
    items: content.items ?? [],
    provenance: status === "loading" ? null : provenance(data, t, language),
    showOnMap: !active
  };
}
