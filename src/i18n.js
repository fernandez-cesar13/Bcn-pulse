export const SUPPORTED_LANGUAGES = Object.freeze(["ca", "es"]);
export const LANGUAGE_STORAGE_KEY = "bcn-pulse:language";

export const translations = Object.freeze({
  es: Object.freeze({
    "app.title": "BCN Pulse · Barcelona por barrios",
    "app.description": "Consulta pública y verificable de Barcelona por barrio.",
    "brand.home": "BCN Pulse, inicio",
    "nav.label": "General",
    "nav.methodology": "Metodología",
    "panel.label": "Información del barrio",
    "sheet.up": "Ampliar la información",
    "sheet.down": "Reducir la información",
    "welcome.title": "Explora tu barrio",
    "welcome.intro": "Datos oficiales, claros y verificables de los 73 barrios de Barcelona.",
    "welcome.step1": "Pulsa o busca un barrio, o usa tu ubicación.",
    "welcome.step2": "Activa las capas que te interesen.",
    "welcome.step3": "Consulta su estado, su histórico y sus alertas.",
    "language.label": "Idioma",
    "language.ca": "Català",
    "language.es": "Castellano",
    "location.use": "Usar mi ubicación",
    "location.note": "Solo pediremos permiso al pulsar. No guardamos tu ubicación.",
    "location.requesting": "Solicitando permiso…",
    "location.identified": "Tu ubicación corresponde a {name}. No la guardamos.",
    "location.outside": "Ubicación recibida fuera de los barrios de Barcelona. Puedes elegir el barrio manualmente. No la guardamos.",
    "location.denied": "No hemos podido acceder a tu ubicación. Puedes elegir el barrio manualmente.",
    "location.unavailable": "Este dispositivo no ofrece ubicación. Puedes elegir el barrio manualmente.",
    "location.footnote": "Vista centrada en tu ubicación aproximada · No se guarda · Las geometrías de barrios están versionadas.",
    "map.alt": "Mapa de Barcelona con los límites oficiales de sus barrios",
    "map.footnote": "Vista centrada en Barcelona · Las geometrías de barrios están versionadas.",
    "map.controls": "Zoom del mapa",
    "map.zoomIn": "Acercar",
    "map.zoomOut": "Alejar",
    "map.city": "Ver toda Barcelona",
    "query.label": "Barrio",
    "query.placeholder": "Busca un barrio o distrito",
    "query.noResults": "Ningún barrio ni distrito coincide con «{text}».",
    "query.oneResult": "1 barrio encontrado.",
    "query.results": "{count} barrios encontrados.",
    "layers.title": "Capas de datos",
    "layers.note": "Activa cada capa de forma independiente.",
    "layer.bicing": "Capa Bicing",
    "layer.air": "Capa calidad del aire",
    "layer.traffic": "Capa de tráfico",
    "layer.works": "Capa de obras actuales",
    "layer.bicing.detail": "Bicicletas y anclajes por estación",
    "layer.air.detail": "Estaciones oficiales y categoría ICQA",
    "layer.traffic.detail": "Estado categórico por Tramo publicado",
    "layer.works.detail": "Obras publicadas por la fuente oficial",
    "condition.air": "Calidad del aire mala",
    "condition.works": "Obra nueva",
    "alerts.eyebrow": "Alertas por correo",
    "alerts.title": "Recibe avisos de tu Barrio",
    "alerts.intro": "Solo pediremos tu correo. Tendrás que confirmarlo antes de activar la Alerta.",
    "alerts.email": "Correo electrónico",
    "alerts.condition": "Condición",
    "alerts.create": "Crear Alerta",
    "alerts.reactivationIntro": "¿Tu Alerta está pausada porque un correo rebotó? Pide un nuevo enlace de confirmación.",
    "alerts.reactivationRequest": "Enviar enlace de confirmación",
    "export.eyebrow": "Exportación",
    "export.title": "Descarga esta consulta",
    "export.intro": "Solo incluye el Barrio, la Capa y el periodo elegidos. No contiene datos personales.",
    "export.downloadCsv": "Descargar CSV UTF-8",
    "export.downloadImage": "Descargar imagen",
    "history.eyebrow": "Histórico por Barrio",
    "history.note": "Sin interpolaciones: los huecos de datos se mantienen visibles."
  }),
  ca: Object.freeze({
    "app.title": "BCN Pulse · Barcelona per barris",
    "app.description": "Consulta pública i verificable de Barcelona per barri.",
    "brand.home": "BCN Pulse, inici",
    "nav.label": "General",
    "nav.methodology": "Metodologia",
    "panel.label": "Informació del barri",
    "sheet.up": "Amplia la informació",
    "sheet.down": "Redueix la informació",
    "welcome.title": "Explora el teu barri",
    "welcome.intro": "Dades oficials, clares i verificables dels 73 barris de Barcelona.",
    "welcome.step1": "Prem o cerca un barri, o utilitza la teva ubicació.",
    "welcome.step2": "Activa les capes que t'interessin.",
    "welcome.step3": "Consulta'n l'estat, l'històric i les alertes.",
    "language.label": "Idioma",
    "language.ca": "Català",
    "language.es": "Castellà",
    "location.use": "Utilitza la meva ubicació",
    "location.note": "Només demanarem permís en prémer. No desarem la teva ubicació.",
    "location.requesting": "Sol·licitant permís…",
    "location.identified": "La teva ubicació correspon a {name}. No la desem.",
    "location.outside": "Ubicació rebuda fora dels barris de Barcelona. Pots triar el barri manualment. No la desem.",
    "location.denied": "No hem pogut accedir a la teva ubicació. Pots triar el barri manualment.",
    "location.unavailable": "Aquest dispositiu no ofereix ubicació. Pots triar el barri manualment.",
    "location.footnote": "Vista centrada en la teva ubicació aproximada · No es desa · Les geometries dels barris estan versionades.",
    "map.alt": "Mapa de Barcelona amb els límits oficials dels seus barris",
    "map.footnote": "Vista centrada a Barcelona · Les geometries dels barris estan versionades.",
    "map.controls": "Zoom del mapa",
    "map.zoomIn": "Apropar",
    "map.zoomOut": "Allunyar",
    "map.city": "Veure tot Barcelona",
    "query.label": "Barri",
    "query.placeholder": "Cerca un barri o districte",
    "query.noResults": "Cap barri ni districte coincideix amb «{text}».",
    "query.oneResult": "1 barri trobat.",
    "query.results": "{count} barris trobats.",
    "layers.title": "Capes de dades",
    "layers.note": "Activa cada capa de manera independent.",
    "layer.bicing": "Capa Bicing",
    "layer.air": "Capa de qualitat de l'aire",
    "layer.traffic": "Capa de trànsit",
    "layer.works": "Capa d'obres actuals",
    "layer.bicing.detail": "Bicicletes i ancoratges per estació",
    "layer.air.detail": "Estacions oficials i categoria ICQA",
    "layer.traffic.detail": "Estat categòric per Tram publicat",
    "layer.works.detail": "Obres publicades per la font oficial",
    "condition.air": "Qualitat de l'aire dolenta",
    "condition.works": "Obra nova",
    "alerts.eyebrow": "Alertes per correu",
    "alerts.title": "Rep avisos del teu Barri",
    "alerts.intro": "Només demanarem el teu correu. Hauràs de confirmar-lo abans d'activar l'Alerta.",
    "alerts.email": "Correu electrònic",
    "alerts.condition": "Condició",
    "alerts.create": "Crea una Alerta",
    "alerts.reactivationIntro": "La teva Alerta està en pausa perquè un correu ha rebotat? Demana un nou enllaç de confirmació.",
    "alerts.reactivationRequest": "Envia l'enllaç de confirmació",
    "export.eyebrow": "Exportació",
    "export.title": "Descarrega aquesta consulta",
    "export.intro": "Només inclou el Barri, la Capa i el període triats. No conté dades personals.",
    "export.downloadCsv": "Descarrega CSV UTF-8",
    "export.downloadImage": "Descarrega la imatge",
    "history.eyebrow": "Històric per Barri",
    "history.note": "Sense interpolacions: els buits de dades es mantenen visibles."
  })
});

export function chooseLanguage(language) {
  const base = String(language ?? "").toLowerCase().split("-")[0];
  return SUPPORTED_LANGUAGES.includes(base) ? base : "es";
}

export function createLanguageStore(storage = globalThis.localStorage, key = LANGUAGE_STORAGE_KEY) {
  return {
    read(browserLanguage = globalThis.navigator?.language) {
      return chooseLanguage(storage?.getItem(key) ?? browserLanguage);
    },
    write(language) {
      const selected = chooseLanguage(language);
      if (!SUPPORTED_LANGUAGES.includes(String(language))) throw new Error("Unsupported language");
      storage?.setItem(key, selected);
      return selected;
    }
  };
}

export function translate(language, key, values = {}) {
  const text = translations[chooseLanguage(language)]?.[key] ?? translations.es[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (hole, name) => (name in values ? String(values[name]) : hole));
}
