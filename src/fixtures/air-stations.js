/*
 * Estaciones de medición de Barcelona, por código de estación del Ajuntament.
 * Fuente: Open Data BCN, qualitat-aire-estacions-bcn, recurso 2026_qualitat_aire_estacions.csv (CC BY 4.0).
 * Consultado el 2026-12-14. `stationId` es el código EOI, el mismo que usa la Generalitat.
 * El catálogo lista la de Navas con dos códigos, 60 y 81.
 */
export const airStations = Object.freeze({
  4: { stationId: "08019004", name: "Poblenou", latitude: 41.4039, longitude: 2.2045 },
  42: { stationId: "08019042", name: "Sants", latitude: 41.3788, longitude: 2.1331 },
  43: { stationId: "08019043", name: "Eixample", latitude: 41.3853, longitude: 2.1538 },
  44: { stationId: "08019044", name: "Gràcia", latitude: 41.3987, longitude: 2.1534 },
  50: { stationId: "08019050", name: "Ciutadella", latitude: 41.3864, longitude: 2.1874 },
  54: { stationId: "08019054", name: "Vall Hebron", latitude: 41.4261, longitude: 2.148 },
  57: { stationId: "08019057", name: "Palau Reial", latitude: 41.3875, longitude: 2.1151 },
  58: { stationId: "08019058", name: "Observatori Fabra", latitude: 41.41843, longitude: 2.1239 },
  60: { stationId: "08019060", name: "Navas", latitude: 41.4159, longitude: 2.1871 },
  81: { stationId: "08019060", name: "Navas", latitude: 41.4159, longitude: 2.1871 }
});
