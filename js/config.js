/*
 * Configuración de la base de datos.
 *
 * API_URL vacío  -> "modo Excel": la página lee data/db.json (generado desde
 *                   data/quindio.xlsx) y los cambios quedan solo en el
 *                   navegador de cada persona.
 * API_URL lleno  -> "modo en vivo": la página lee y escribe en la Google Sheet
 *                   a través del Apps Script (ver README.md). Todos ven lo mismo.
 *
 * HOJA_URL (opcional): enlace a la Google Sheet, para el botón "Abrir la hoja".
 */
window.QUINDIO_CONFIG = {
  API_URL: "",
  HOJA_URL: "",
  /* Cada cuántos segundos se buscan cambios de otras personas. */
  REFRESCO_SEGUNDOS: 10
};
