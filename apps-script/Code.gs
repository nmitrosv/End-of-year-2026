/**
 * Base de datos en vivo para "Año nuevo en el Quindío".
 *
 * Convierte una Google Sheet en una API JSON que la página web lee y escribe.
 * Instrucciones completas en README.md (sección "Conectar la base de datos en vivo").
 *
 *   GET  ?accion=version  -> { ok, version }
 *   GET  ?accion=todo     -> { ok, version, datos: { Dias:[...], Menu:[...], ... } }
 *   POST { ops:[ {tipo:"guardar", tabla, fila:{id,...}} | {tipo:"borrar", tabla, id} ] }
 *                         -> { ok, previa, version, aplicadas }
 *
 * Cada escritura cambia solo las celdas de la fila tocada (por id), con bloqueo,
 * así que dos personas marcando productos a la vez no se pisan.
 *
 * Compras en dos tandas: tanda1 y tanda2 son las cantidades de cada compra;
 * comprado / comprado_por / actualizado son de la tanda 1 y
 * comprado2 / comprado_por2 / actualizado2 de la tanda 2.
 * Las columnas que falten se crean solas al guardar la primera fila.
 */

var PESTANAS = {
  Dias: ["id", "etiqueta", "corto", "nota"],
  Menu: ["id", "dia", "comida", "personas", "restaurante", "plato", "detalle"],
  Compras: ["id", "super", "categoria", "producto", "cantidad", "comprado", "responsables", "comprado_por", "actualizado",
    "tanda1", "tanda2", "comprado2", "comprado_por2", "actualizado2"],
  Supermercados: ["id", "nombre", "corto", "rol", "direccion", "distancia", "horario", "recomendacion", "mapa", "responsables"],
  Personas: ["id", "nombre"],
  Ingredientes: ["id", "palabras", "producto", "cantidad", "super", "categoria"],
  Notas: ["id", "valor"]
};
var BOOLEANAS = { restaurante: true, comprado: true, comprado2: true };
var NUMERICAS = { personas: true };

/* Datos iniciales: el JSON que se genera desde el Excel del repositorio. */
var URL_SEMILLA = "https://raw.githubusercontent.com/nmitrosv/End-of-year-2026/HEAD/data/db.json";

function doGet(e) {
  var accion = (e && e.parameter && e.parameter.accion) || "todo";
  if (accion === "version") return responder({ ok: true, version: leerVersion() });
  return responder({ ok: true, version: leerVersion(), datos: leerTodo() });
}

function doPost(e) {
  var cuerpo;
  try {
    cuerpo = JSON.parse(e.postData.contents);
  } catch (err) {
    return responder({ ok: false, error: "JSON inválido" });
  }
  var ops = Array.isArray(cuerpo.ops) ? cuerpo.ops : [];
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var previa = leerVersion();
    var aplicadas = 0;
    ops.forEach(function (op) {
      if (!op || !PESTANAS[op.tabla]) return;
      if (op.tipo === "guardar" && op.fila && op.fila.id) { guardarFila(op.tabla, op.fila); aplicadas++; }
      else if (op.tipo === "borrar" && op.id) { borrarFila(op.tabla, String(op.id)); aplicadas++; }
    });
    var version = previa;
    if (aplicadas > 0) {
      SpreadsheetApp.flush();
      version = previa + 1;
      PropertiesService.getScriptProperties().setProperty("version", String(version));
    }
    return responder({ ok: true, previa: previa, version: version, aplicadas: aplicadas });
  } finally {
    lock.releaseLock();
  }
}

/* ---------- lectura ---------- */
function leerTodo() {
  var datos = {};
  Object.keys(PESTANAS).forEach(function (t) { datos[t] = leerTabla(t); });
  return datos;
}

function leerTabla(tabla) {
  var hoja = hojaDe(tabla);
  var valores = hoja.getDataRange().getValues();
  if (valores.length < 2) return [];
  var cab = valores[0].map(function (c) { return String(c).trim(); });
  var filas = [];
  for (var r = 1; r < valores.length; r++) {
    var fila = {};
    PESTANAS[tabla].forEach(function (col) {
      var i = cab.indexOf(col);
      fila[col] = limpiar(col, i === -1 ? "" : valores[r][i]);
    });
    if (fila.id) filas.push(fila);
  }
  return filas;
}

function limpiar(col, v) {
  if (BOOLEANAS[col]) return v === true || /^(true|verdadero|1|si|sí|x)$/i.test(String(v).trim());
  if (NUMERICAS[col]) return v === "" || v === null ? 0 : Number(v) || 0;
  if (v instanceof Date) {
    var tz = Session.getScriptTimeZone();
    var sinHora = v.getHours() === 0 && v.getMinutes() === 0 && v.getSeconds() === 0;
    return Utilities.formatDate(v, tz, sinHora ? "yyyy-MM-dd" : "yyyy-MM-dd'T'HH:mm:ss");
  }
  return v === null || v === undefined ? "" : String(v);
}

/* ---------- escritura ---------- */
function guardarFila(tabla, parcial) {
  var hoja = hojaDe(tabla);
  var cab = asegurarCabecera(hoja, tabla);
  var id = String(parcial.id);
  var fila = buscarFila(hoja, id);
  if (fila === -1) {
    var nueva = cab.map(function (col) { return valorCelda(col, parcial[col] !== undefined ? parcial[col] : (BOOLEANAS[col] ? false : "")); });
    var r = hoja.getLastRow() + 1;
    formatoTexto(hoja, r, cab);
    hoja.getRange(r, 1, 1, cab.length).setValues([nueva]);
    return;
  }
  Object.keys(parcial).forEach(function (col) {
    var c = cab.indexOf(col);
    if (c === -1 || col === "id") return;
    var celda = hoja.getRange(fila, c + 1);
    if (!BOOLEANAS[col] && !NUMERICAS[col]) celda.setNumberFormat("@");
    celda.setValue(valorCelda(col, parcial[col]));
  });
}

function borrarFila(tabla, id) {
  var hoja = hojaDe(tabla);
  var fila = buscarFila(hoja, id);
  if (fila !== -1) hoja.deleteRow(fila);
}

function buscarFila(hoja, id) {
  var n = hoja.getLastRow();
  if (n < 2) return -1;
  var ids = hoja.getRange(2, 1, n - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (limpiar("id", ids[i][0]) === id) return i + 2;
  return -1;
}

function valorCelda(col, v) {
  if (BOOLEANAS[col]) return v === true || v === "true";
  if (NUMERICAS[col]) return Number(v) || 0;
  return v === null || v === undefined ? "" : String(v);
}

function formatoTexto(hoja, fila, cab) {
  cab.forEach(function (col, i) {
    if (!BOOLEANAS[col] && !NUMERICAS[col]) hoja.getRange(fila, i + 1).setNumberFormat("@");
  });
}

/* ---------- utilidades ---------- */
function hojaDe(tabla) {
  var libro = SpreadsheetApp.getActiveSpreadsheet();
  var hoja = libro.getSheetByName(tabla);
  if (!hoja) {
    hoja = libro.insertSheet(tabla);
    asegurarCabecera(hoja, tabla);
  }
  return hoja;
}

function asegurarCabecera(hoja, tabla) {
  var cols = PESTANAS[tabla];
  var ancho = Math.max(hoja.getLastColumn(), 1);
  var cab = hoja.getRange(1, 1, 1, ancho).getValues()[0].map(function (c) { return String(c).trim(); });
  var cambio = false;
  cols.forEach(function (col) {
    if (cab.indexOf(col) === -1) {
      var vacia = cab.indexOf("");
      if (vacia !== -1 && cab.slice(vacia).every(function (c) { return c === ""; })) cab[vacia] = col;
      else cab.push(col);
      cambio = true;
    }
  });
  if (cambio) {
    hoja.getRange(1, 1, 1, cab.length).setValues([cab]).setFontWeight("bold");
    hoja.setFrozenRows(1);
  }
  return cab;
}

function leerVersion() {
  return Number(PropertiesService.getScriptProperties().getProperty("version") || 1);
}

function responder(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Ejecuta esta función UNA vez desde el editor (botón ▶ Ejecutar) para crear
 * las pestañas y llenarlas con los datos del Excel del repositorio.
 * Si una pestaña ya tiene datos, no la toca.
 */
function instalar() {
  var datos = JSON.parse(UrlFetchApp.fetch(URL_SEMILLA).getContentText());
  var libro = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(PESTANAS).forEach(function (tabla) {
    var hoja = libro.getSheetByName(tabla) || libro.insertSheet(tabla);
    if (hoja.getLastRow() > 1) return;
    var cols = PESTANAS[tabla];
    hoja.clear();
    var filas = [cols].concat((datos[tabla] || []).map(function (f) {
      return cols.map(function (c) { return valorCelda(c, f[c]); });
    }));
    hoja.getRange(1, 1, filas.length, cols.length).setNumberFormat("@");
    cols.forEach(function (c, i) {
      if (BOOLEANAS[c] || NUMERICAS[c]) hoja.getRange(1, i + 1, filas.length, 1).setNumberFormat("General");
    });
    hoja.getRange(1, 1, filas.length, cols.length).setValues(filas);
    hoja.getRange(1, 1, 1, cols.length).setFontWeight("bold").setBackground("#1e4634").setFontColor("#ffffff");
    hoja.setFrozenRows(1);
  });
  var hoja1 = libro.getSheetByName("Hoja 1") || libro.getSheetByName("Sheet1");
  if (hoja1 && hoja1.getLastRow() === 0 && libro.getSheets().length > 1) libro.deleteSheet(hoja1);
  PropertiesService.getScriptProperties().setProperty("version", "1");
}
