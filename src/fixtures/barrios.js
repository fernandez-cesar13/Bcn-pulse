import officialGeoJSON from "./barris-geojson.js";

const namesByDistrict = [
  ["Ciutat Vella", ["el Raval", "el Barri Gòtic", "la Barceloneta", "Sant Pere, Santa Caterina i la Ribera"]],
  ["Eixample", ["el Fort Pienc", "la Sagrada Família", "la Dreta de l'Eixample", "l'Antiga Esquerra de l'Eixample", "la Nova Esquerra de l'Eixample", "Sant Antoni"]],
  ["Sants-Montjuïc", ["el Poble-sec", "la Marina del Prat Vermell", "la Marina de Port", "la Font de la Guatlla", "Hostafrancs", "la Bordeta", "Sants - Badal", "Sants"]],
  ["Les Corts", ["les Corts", "la Maternitat i Sant Ramon", "Pedralbes"]],
  ["Sarrià-Sant Gervasi", ["Vallvidrera, el Tibidabo i les Planes", "Sarrià", "les Tres Torres", "Sant Gervasi - la Bonanova", "Sant Gervasi - Galvany", "el Putxet i el Farró"]],
  ["Gràcia", ["Vallcarca i els Penitents", "el Coll", "la Vila de Gràcia", "el Camp d'en Grassot i Gràcia Nova", "la Salut"]],
  ["Horta-Guinardó", ["el Baix Guinardó", "Can Baró", "el Guinardó", "la Font d'en Fargues", "el Carmel", "la Teixonera", "Sant Genís dels Agudells", "Montbau", "la Vall d'Hebron", "la Clota", "Horta"]],
  ["Nou Barris", ["Vilapicina i la Torre Llobeta", "Porta", "el Turó de la Peira", "Can Peguera", "la Guineueta", "Canyelles", "les Roquetes", "Verdun", "la Prosperitat", "la Trinitat Nova", "Torre Baró", "Ciutat Meridiana", "Vallbona"]],
  ["Sant Andreu", ["la Trinitat Vella", "Baró de Viver", "el Bon Pastor", "Sant Andreu", "la Sagrera", "el Congrés i els Indians", "Navas"]],
  ["Sant Martí", ["el Camp de l'Arpa del Clot", "el Clot", "la Verneda i la Pau", "el Parc i la Llacuna del Poblenou", "Provençals del Poblenou", "Sant Martí de Provençals", "la Vila Olímpica del Poblenou", "el Poblenou", "Diagonal Mar i el Front Marítim del Poblenou", "el Besòs i el Maresme"]]
];

export const BARRIOS_VERSION = "2020-03-11";
export const BARRIOS_SOURCE = "Ajuntament de Barcelona / CartoBCN";
const repairImportedText = (value) => new TextDecoder().decode(Uint8Array.from(value, (character) => character.charCodeAt(0)));

export const barrios = namesByDistrict.flatMap(([district, names], districtIndex) =>
  names.map((name, index) => ({
    ...(() => {
      const feature = officialGeoJSON.features.find((item) => repairImportedText(item.properties.NOM) === name);
      if (!feature) throw new Error(`Official geometry not found for ${name}`);
      return { geometry: feature.geometry };
    })(),
    id: `bcn-${String(districtIndex + 1).padStart(2, "0")}-${String(index + 1).padStart(2, "0")}`,
    name,
    district,
    geometryVersion: BARRIOS_VERSION,
    geometrySource: BARRIOS_SOURCE
  }))
);

if (barrios.length !== 73) throw new Error("The official barrio fixture must contain 73 barrios");
