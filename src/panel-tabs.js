// Pestañas del barrio en el panel, en el orden en que se muestran.
export const PANEL_TABS = Object.freeze(["now", "history", "export", "alerts"]);

// Teclado del tablist (patrón "tabs" de WAI-ARIA APG). Devuelve la pestaña a la que se pasa,
// o null si la tecla no mueve entre pestañas.
export function moveTab(current, key) {
  const index = PANEL_TABS.indexOf(current);
  const count = PANEL_TABS.length;
  if (key === "ArrowRight") return PANEL_TABS[(index + 1) % count];
  if (key === "ArrowLeft") return PANEL_TABS[(index - 1 + count) % count];
  if (key === "Home") return PANEL_TABS[0];
  if (key === "End") return PANEL_TABS[count - 1];
  return null;
}
