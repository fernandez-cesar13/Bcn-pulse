// Sin acentos ni mayúsculas: "gràcia" y "GRACIA" se comparan igual.
function normalize(text) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

// Muchos nombres oficiales empiezan por artículo ("el Poblenou", "l'Antiga Esquerra..."): quien busca no lo escribe.
const LEADING_ARTICLE = /^(el|la|les|els) |^l'/;

// 0: el nombre es el texto; 1: empieza por él (con o sin artículo); 2: lo contiene; 3: solo el distrito lo contiene.
function rank(barrio, wanted) {
  const name = normalize(barrio.name);
  if (name === wanted) return 0;
  if (name.startsWith(wanted) || name.replace(LEADING_ARTICLE, "").startsWith(wanted)) return 1;
  if (name.includes(wanted)) return 2;
  if (normalize(barrio.district).includes(wanted)) return 3;
  return null;
}

export const MAX_RESULTS = 8;

export function searchBarrios(barrios, query) {
  const wanted = normalize(query);
  if (!wanted) return [];
  return barrios
    .map((barrio) => ({ barrio, rank: rank(barrio, wanted) }))
    .filter((match) => match.rank !== null)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, MAX_RESULTS)
    .map((match) => match.barrio);
}

// ↑/↓ en la lista de resultados: -1 es "ninguno activo"; step es +1 (↓) o -1 (↑); al pasar del final se vuelve al principio.
export function moveActiveResult(active, count, step) {
  if (count === 0) return -1;
  if (active === -1) return step > 0 ? 0 : count - 1;
  return (active + step + count) % count;
}

// Qué aviso acompaña a los resultados (clave de i18n y sus valores); null si no se ha escrito nada.
export function describeSearchResults(query, count) {
  const text = query.trim();
  if (!text) return null;
  if (count === 0) return { key: "query.noResults", values: { text }, empty: true };
  if (count === 1) return { key: "query.oneResult", values: {}, empty: false };
  return { key: "query.results", values: { count }, empty: false };
}
