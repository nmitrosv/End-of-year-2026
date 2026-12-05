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
  API_URL: "https://script.google.com/macros/s/AKfycbxtMpRLqnbLB5RYRLhzi6Dn1-N-bkNMeHwYZ7VAUIgAADNBTZgDW2y2gooYeLN8sCn3Sg/exec",
  HOJA_URL: "https://docs.google.com/spreadsheets/d/1hFnSX2JZr6FPEeSsr3fqhlPNEJ3Yl1IWjGjQSo4Qmeg/edit",
  /* Cada cuántos segundos se buscan cambios de otras personas. */
  REFRESCO_SEGUNDOS: 10
};
