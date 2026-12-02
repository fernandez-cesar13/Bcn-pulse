// Idioma de las páginas secundarias (metodología, baja y reactivación): el mismo que la app,
// guardado en este dispositivo, con el selector de la barra superior.
import { createLanguageStore, setTranslatedText, translateDocument } from "../src/i18n.js";

const languageStore = createLanguageStore();
let language = languageStore.read();
const languageSelect = document.querySelector("#language");
languageSelect.value = language;
languageSelect.addEventListener("change", () => {
  language = languageStore.write(languageSelect.value);
  translateDocument(document, language);
});
translateDocument(document, language);

// Cambia el texto de un elemento a otra clave; se vuelve a traducir si cambia el idioma.
export function showText(selector, key) {
  setTranslatedText(document.querySelector(selector), key, language);
}
