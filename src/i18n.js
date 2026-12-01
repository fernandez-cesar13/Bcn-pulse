export const SUPPORTED_LANGUAGES = Object.freeze(["ca", "es"]);
export const LANGUAGE_STORAGE_KEY = "bcn-pulse:language";

export const translations = Object.freeze({
  es: Object.freeze({
    "app.title": "BCN Pulse · Barcelona por barrios",
    "app.description": "Consulta pública y verificable de Barcelona por barrio.",
    "language.label": "Idioma",
    "language.ca": "Català",
    "language.es": "Castellano",
    "public.badge": "Consulta pública · sin registro",
    "hero.eyebrow": "Barcelona, a escala humana",
    "hero.title": "Explora tu barrio",
    "hero.intro": "Datos oficiales, claros y verificables. Empieza seleccionando uno de los 73 barrios de Barcelona.",
    "location.use": "Usar mi ubicación",
    "location.note": "Solo pediremos permiso al pulsar. No guardamos tu ubicación.",
    "location.requesting": "Solicitando permiso…",
    "location.identified": "Tu ubicación corresponde a {name}. No la guardamos.",
    "location.outside": "Ubicación recibida fuera de los barrios de Barcelona. Puedes elegir el barrio manualmente. No la guardamos.",
    "location.denied": "No hemos podido acceder a tu ubicación. Puedes elegir el barrio manualmente.",
    "location.unavailable": "Este dispositivo no ofrece ubicación. Puedes elegir el barrio manualmente.",
    "location.footnote": "Vista centrada en tu ubicación aproximada · No se guarda · Las geometrías de barrios están versionadas.",
    "map.eyebrow": "Mapa de Barcelona",
    "map.select": "Selecciona un barrio",
    "map.alt": "Mapa de Barcelona con los límites oficiales de sus barrios",
    "map.footnote": "Vista centrada en Barcelona · Las geometrías de barrios están versionadas.",
    "query.eyebrow": "Tu consulta",
    "query.title": "Elige un barrio",
    "query.label": "Barrio",
    "query.placeholder": "Selecciona un barrio...",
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
    "history.note": "Sin interpolaciones: los huecos de datos se mantienen visibles.",
    "footer": "Datos oficiales · Sin interpolaciones"
  }),
  ca: Object.freeze({
    "app.title": "BCN Pulse · Barcelona per barris",
    "app.description": "Consulta pública i verificable de Barcelona per barri.",
    "language.label": "Idioma",
    "language.ca": "Català",
    "language.es": "Castellà",
    "public.badge": "Consulta pública · sense registre",
    "hero.eyebrow": "Barcelona, a escala humana",
    "hero.title": "Explora el teu barri",
    "hero.intro": "Dades oficials, clares i verificables. Comença seleccionant un dels 73 barris de Barcelona.",
    "location.use": "Utilitza la meva ubicació",
    "location.note": "Només demanarem permís en prémer. No desarem la teva ubicació.",
    "location.requesting": "Sol·licitant permís…",
    "location.identified": "La teva ubicació correspon a {name}. No la desem.",
    "location.outside": "Ubicació rebuda fora dels barris de Barcelona. Pots triar el barri manualment. No la desem.",
    "location.denied": "No hem pogut accedir a la teva ubicació. Pots triar el barri manualment.",
    "location.unavailable": "Aquest dispositiu no ofereix ubicació. Pots triar el barri manualment.",
    "location.footnote": "Vista centrada en la teva ubicació aproximada · No es desa · Les geometries dels barris estan versionades.",
    "map.eyebrow": "Mapa de Barcelona",
    "map.select": "Selecciona un barri",
    "map.alt": "Mapa de Barcelona amb els límits oficials dels seus barris",
    "map.footnote": "Vista centrada a Barcelona · Les geometries dels barris estan versionades.",
    "query.eyebrow": "La teva consulta",
    "query.title": "Tria un barri",
    "query.label": "Barri",
    "query.placeholder": "Selecciona un barri...",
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
    "history.note": "Sense interpolacions: els buits de dades es mantenen visibles.",
    "footer": "Dades oficials · Sense interpolacions"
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

export function translate(language, key) {
  return translations[chooseLanguage(language)]?.[key] ?? translations.es[key] ?? key;
}
