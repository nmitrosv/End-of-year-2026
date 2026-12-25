/* Año nuevo en el Quindío: menú y lista de compras compartida.
 *
 * Datos: 7 tablas (Dias, Menu, Compras, Supermercados, Personas, Ingredientes,
 * Notas). Cada cambio es una operación {tipo:"guardar"|"borrar", tabla, ...}
 * que se aplica al instante en pantalla y:
 *   - modo en vivo: se envía a la Google Sheet (cola persistente, reintentos)
 *     y cada pocos segundos se traen los cambios de los demás;
 *   - modo Excel: se guarda en este navegador encima de data/db.json.
 */
(function () {
  "use strict";

  var CFG = window.QUINDIO_CONFIG || {};
  var API = String(CFG.API_URL || "").trim();
  var VIVO = !!API;
  var REFRESCO = Math.max(5, Number(CFG.REFRESCO_SEGUNDOS) || 10) * 1000;

  var COMIDAS = [
    { id: "desayuno", nombre: "Desayuno", personas: 22 },
    { id: "almuerzo", nombre: "Almuerzo", personas: 22 },
    { id: "snack", nombre: "Snack de tarde", personas: 22 },
    { id: "cena", nombre: "Cena", personas: 20 }
  ];
  var CATEGORIAS = ["Frutas y verduras", "Carnes y pollo", "Lácteos y huevos", "Granos y despensa",
    "Panadería", "Bebidas", "Snacks y tardes", "Aseo y cocina", "Despensa"];
  var K = { datos: "quindio3:datos", version: "quindio3:version", cola: "quindio3:cola",
    yo: "quindio3:yo", ignoradas: "quindio3:ignoradas", plegados: "quindio3:plegados", tandas: "quindio3:tandas" };
  /* Las compras se hacen en dos tandas; cada producto dice cuánto se compra en cada una. */
  var TANDAS = [
    { n: 1, nombre: "Tanda 1", fecha: "Dom 27 dic", corto: "27 dic", menus: "Para los menús del 27 al 30 de diciembre", desde: "2026-12-27" },
    { n: 2, nombre: "Tanda 2", fecha: "Mié 30 dic", corto: "30 dic", menus: "Para los menús del 31 de diciembre al 3 de enero", desde: "2026-12-30" }
  ];

  var db = null;
  var version = 0;
  var cola = leerLS(K.cola, []);
  var yo = leerLS(K.yo, "");
  var ignoradas = leerLS(K.ignoradas, {});
  var plegados = leerLS(K.plegados, {}); /* supermercados contraídos en este dispositivo */
  var tandasAbiertas = leerLS(K.tandas, {}); /* "super:n" -> 1 abierta, 0 cerrada (si falta, según la fecha) */
  var ui = { tab: "menu", filtro: "todo", tanda: "todas", dia: null, abiertos: {}, expandido: {}, primeraVez: true };
  var red = { enviando: false, error: false, reintento: 0, ultima: 0, timer: null };

  /* ================= utilidades ================= */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim(); }
  function leerLS(k, def) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
  function guardarLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* almacenamiento lleno o bloqueado */ } }
  function uid(p) { return p + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function lista(s) { return String(s || "").split(",").map(function (x) { return x.trim(); }).filter(Boolean); }
  function plural(n, uno, varios) { return n + " " + (n === 1 ? uno : varios); }
  function fechaLocal(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  var HOY = fechaLocal(new Date());
  function hora(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d)) return "";
    var mismoDia = fechaLocal(d) === HOY;
    return (mismoDia ? "hoy " : d.getDate() + "/" + (d.getMonth() + 1) + " ") +
      d.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });
  }
  function comida(id) { for (var i = 0; i < COMIDAS.length; i++) if (COMIDAS[i].id === id) return COMIDAS[i]; return { id: id, nombre: id, personas: 22 }; }
  function ordenComida(id) { for (var i = 0; i < COMIDAS.length; i++) if (COMIDAS[i].id === id) return i; return 9; }
  function porId(tabla, id) { var t = db[tabla] || []; for (var i = 0; i < t.length; i++) if (t[i].id === id) return t[i]; return null; }
  function dia(id) { return porId("Dias", id) || { id: id, etiqueta: id, corto: id, nota: "" }; }
  function superDe(id) { return porId("Supermercados", id) || { id: id, nombre: id, corto: id }; }
  function nota() { var n = porId("Notas", "general"); return n ? n.valor : ""; }
  function responsablesDe(item) {
    var propios = lista(item.responsables);
    if (propios.length) return { nombres: propios, heredado: false };
    return { nombres: lista(superDe(item.super).responsables), heredado: true };
  }
  function esMio(item) { return !!yo && responsablesDe(item).nombres.indexOf(yo) !== -1; }
  /* Partes de un producto: una por tanda en la que se compra. Sin tandas: todo en la 1. */
  function partes(c) {
    var t1 = String(c.tanda1 || "").trim(), t2 = String(c.tanda2 || "").trim(), out = [];
    if (t1 || !t2) out.push({ n: 1, qty: t1 || c.cantidad, hecho: !!c.comprado, por: c.comprado_por, cuando: c.actualizado });
    if (t2) out.push({ n: 2, qty: t2, hecho: !!c.comprado2, por: c.comprado_por2, cuando: c.actualizado2 });
    return out;
  }
  function parteDe(c, n) { var ps = partes(c); for (var i = 0; i < ps.length; i++) if (ps[i].n === n) return ps[i]; return null; }
  /* "4,5 kg (verduras al vapor...)" -> "4,5 kg": para mencionar la otra tanda sin repetir el detalle */
  function sinNota(q) { return String(q || "").replace(/\s*\(.*$/, "").replace(/:.*$/, "").trim() || String(q || ""); }
  function itemHecho(c) { return partes(c).every(function (x) { return x.hecho; }); }
  /* Mientras la hoja no tenga las tandas cargadas, la lista se ve como antes (sin tandas) */
  function hayTandas() { return db.Compras.some(function (c) { return String(c.tanda1 || "").trim() || String(c.tanda2 || "").trim(); }); }
  function tandaVisible(n) { return ui.tanda === "todas" || ui.tanda === String(n); }
  function tandaAbierta(sid, n) {
    var k = sid + ":" + n;
    if (k in tandasAbiertas) return !!tandasAbiertas[k];
    return n === 1 ? HOY < TANDAS[1].desde : HOY >= TANDAS[1].desde;
  }
  /* Compras (producto + tanda) de una lista de productos, con los filtros de tanda y de estado */
  function entradas(items, conFiltroEstado) {
    var out = [];
    items.forEach(function (c) {
      partes(c).forEach(function (x) {
        if (!tandaVisible(x.n)) return;
        if (conFiltroEstado && ui.filtro === "pendiente" && x.hecho) return;
        if (conFiltroEstado && ui.filtro === "mio" && !esMio(c)) return;
        out.push({ c: c, p: x });
      });
    });
    return out;
  }
  function cuenta(es) { var h = 0; es.forEach(function (e) { if (e.p.hecho) h++; }); return { hechos: h, total: es.length, pct: es.length ? Math.round(h / es.length * 100) : 0 }; }
  function esEspecial(p) { return p.comida === "cena" && /-12-31$/.test(p.dia); }

  /* Coincidencia del buscador: cada palabra, sin tildes ni plural, debe aparecer. */
  function raiz(w) { return w.length > 3 && w.charAt(w.length - 1) === "s" ? w.slice(0, -1) : w; }
  function coincide(texto, q) {
    var pajar = norm(texto).split(/\s+/).map(raiz).join(" ");
    var fichas = norm(q).split(/\s+/).filter(Boolean).map(raiz);
    return fichas.length > 0 && fichas.every(function (t) { return pajar.indexOf(t) !== -1; });
  }

  /* ================= datos y sincronización ================= */
  /* Las tandas se guardan en la pestaña Notas, que el Apps Script ya sabe leer y escribir:
   *   tanda1:<id> y tanda2:<id>  -> cantidad que se compra en cada tanda
   *   hecho2:<id>                -> "si | quién | cuándo" si la tanda 2 ya se compró
   * (la casilla de la tanda 1 es la columna "comprado" de siempre). En la página se
   * manejan como campos del producto; aquí se traducen al leer y al guardar. */
  var FILA_TANDA = /^(tanda1|tanda2|hecho2):(.+)$/;
  function leerFilaTanda(fila, producto) { /* true si la fila es de tandas */
    var m = FILA_TANDA.exec(fila.id);
    if (!m) return false;
    var c = producto(m[2]), v = String(fila.valor || "");
    if (!c) return true;
    if (m[1] === "hecho2") {
      var x = v.split("|").map(function (t) { return t.trim(); });
      c.comprado2 = x[0] === "si"; c.comprado_por2 = x[1] || ""; c.actualizado2 = x[2] || "";
    } else c[m[1]] = v;
    return true;
  }
  /* Una operación de la página -> las operaciones que entiende la hoja */
  function traducir(op) {
    if (op.tabla !== "Compras") return [op];
    var campos = ["tanda1", "tanda2"], id = op.tipo === "borrar" ? op.id : op.fila.id;
    if (op.tipo === "borrar") {
      return [op].concat(campos.concat("hecho2").map(function (k) { return { tipo: "borrar", tabla: "Notas", id: k + ":" + id }; }));
    }
    var fila = Object.assign({}, op.fila), extra = [];
    campos.forEach(function (k) {
      if (k in fila) extra.push({ tipo: "guardar", tabla: "Notas", fila: { id: k + ":" + id, valor: fila[k] || "" } });
      delete fila[k];
    });
    if ("comprado2" in fila) {
      extra.push({ tipo: "guardar", tabla: "Notas", fila: { id: "hecho2:" + id,
        valor: fila.comprado2 ? ["si", fila.comprado_por2 || "", fila.actualizado2 || ""].join(" | ") : "" } });
    }
    delete fila.comprado2; delete fila.comprado_por2; delete fila.actualizado2;
    return (Object.keys(fila).length > 1 ? [{ tipo: "guardar", tabla: "Compras", fila: fila }] : []).concat(extra);
  }
  cola = cola.reduce(function (acc, op) { return acc.concat(traducir(op)); }, []);

  function aplicarOp(op) {
    var t = db[op.tabla];
    if (!t) return;
    if (op.tabla === "Notas" && op.tipo === "guardar" && leerFilaTanda(op.fila, function (id) { return porId("Compras", id); })) return;
    if (op.tipo === "guardar") {
      var f = porId(op.tabla, op.fila.id);
      if (f) Object.assign(f, op.fila); else t.push(Object.assign({}, op.fila));
    } else if (op.tipo === "borrar") {
      db[op.tabla] = t.filter(function (x) { return x.id !== op.id; });
    }
  }

  function encolar(op) {
    var ultima = cola[cola.length - 1];
    /* En modo Excel la cola es permanente: se compactan cambios seguidos a la misma fila. */
    if (!VIVO && ultima && ultima.tipo === "guardar" && op.tipo === "guardar" &&
        ultima.tabla === op.tabla && ultima.fila.id === op.fila.id) {
      Object.assign(ultima.fila, op.fila);
    } else {
      cola.push(JSON.parse(JSON.stringify(op)));
    }
  }

  function cambiar(ops, opciones) {
    ops.forEach(function (op) { aplicarOp(op); traducir(op).forEach(encolar); });
    guardarLS(K.cola, cola);
    if (VIVO) { guardarLS(K.datos, db); enviar(); }
    estado();
    if (!(opciones && opciones.sinRender)) render();
  }

  function pedir(url, cuerpo) {
    var opciones = cuerpo
      ? { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(cuerpo) }
      : { cache: "no-store" };
    return fetch(url, opciones).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (j) {
      if (j && j.ok === false) throw new Error(j.error || "Error del servidor");
      return j;
    });
  }
  function urlApi(accion) { return API + (API.indexOf("?") === -1 ? "?" : "&") + "accion=" + accion + "&_=" + Date.now(); }

  function enviar() {
    clearTimeout(red.timer);
    if (!VIVO || red.enviando || !cola.length) { estado(); return; }
    red.enviando = true;
    estado();
    var lote = cola.slice(0, 40);
    pedir(API, { ops: lote }).then(function (r) {
      cola.splice(0, lote.length);
      guardarLS(K.cola, cola);
      var huboOtros = r.previa !== version;
      version = r.version;
      guardarLS(K.version, version);
      red.enviando = false; red.error = false; red.reintento = 0; red.ultima = Date.now();
      if (cola.length) enviar();
      else if (huboOtros) cargarRemoto();
      estado();
    }).catch(function () {
      red.enviando = false; red.error = true;
      red.reintento = Math.min(red.reintento + 1, 5);
      red.timer = setTimeout(enviar, 2000 * Math.pow(2, red.reintento - 1));
      estado();
    });
  }

  function sondear() {
    if (!VIVO || document.hidden || red.enviando || cola.length) return;
    pedir(urlApi("version")).then(function (r) {
      red.error = false; red.ultima = Date.now();
      if (r.version !== version) cargarRemoto(); else estado();
    }).catch(function () { red.error = true; estado(); });
  }

  function cargarRemoto() {
    return pedir(urlApi("todo")).then(function (r) {
      db = normalizar(r.datos);
      cola.forEach(aplicarOp); /* lo que aún no llega a la hoja se mantiene encima */
      version = r.version;
      guardarLS(K.datos, db);
      guardarLS(K.version, version);
      red.error = false; red.ultima = Date.now();
      render();
    });
  }

  function cargarExcel() {
    return pedir("data/db.json?_=" + Date.now()).then(function (datos) {
      db = normalizar(datos);
      cola.forEach(aplicarOp);
    });
  }

  function normalizar(d) {
    var out = {};
    ["Dias", "Menu", "Compras", "Supermercados", "Personas", "Ingredientes", "Notas"].forEach(function (t) {
      out[t] = Array.isArray(d && d[t]) ? d[t] : [];
    });
    out.Menu.forEach(function (p) { p.personas = Number(p.personas) || comida(p.comida).personas; p.restaurante = p.restaurante === true || p.restaurante === "true"; });
    out.Compras.forEach(function (c) {
      c.comprado = c.comprado === true || c.comprado === "true";
      c.comprado2 = c.comprado2 === true || c.comprado2 === "true";
    });
    var porIdCompra = {};
    out.Compras.forEach(function (c) { porIdCompra[c.id] = c; });
    out.Notas = out.Notas.filter(function (n) { return !leerFilaTanda(n, function (id) { return porIdCompra[id]; }); });
    return out;
  }

  function iniciar() {
    var arranque;
    if (VIVO) {
      var cache = leerLS(K.datos, null);
      if (cache) { db = normalizar(cache); version = leerLS(K.version, 0); }
      arranque = cargarRemoto().then(function () {
        if (cola.length) { /* había cambios sin enviar: se reaplican y se envían */
          enviar();
        }
      }).catch(function () {
        red.error = true;
        if (!db) throw new Error("sin datos");
      });
    } else {
      arranque = cargarExcel();
    }
    arranque.then(function () {
      $("carga").hidden = true;
      var hoy = porId("Dias", HOY);
      ui.dia = hoy ? hoy.id : (db.Dias[0] && db.Dias[0].id);
      render();
      if (hoy) setTimeout(function () { irA("dia-" + hoy.id, false); }, 150);
      ui.primeraVez = false;
    }).catch(function () {
      $("carga").innerHTML = "No se pudieron cargar los datos. Revisa la conexión y <button type='button' class='btn small' onclick='location.reload()'>vuelve a intentar</button>.";
    });
    if (VIVO) {
      setInterval(sondear, REFRESCO);
      document.addEventListener("visibilitychange", sondear);
      window.addEventListener("online", function () { red.reintento = 0; enviar(); sondear(); });
    }
  }

  /* ================= estado de conexión ================= */
  function estado() {
    var el = $("estado");
    el.className = "status";
    if (!VIVO) {
      el.classList.add("local");
      el.textContent = "Solo aquí";
      el.title = "Modo Excel: los cambios se guardan solo en este navegador. Toca para ver detalles.";
      return;
    }
    if (red.enviando || (cola.length && !red.error)) {
      el.classList.add("guardando"); el.textContent = "Guardando…";
    } else if (red.error) {
      el.classList.add("error"); el.textContent = cola.length ? "Sin conexión · " + cola.length : "Sin conexión";
      el.title = "No hay conexión con la base de datos. Los cambios se guardan aquí y se enviarán solos.";
      return;
    } else {
      el.classList.add("vivo"); el.textContent = "En vivo";
    }
    el.title = "Conectado a la base de datos compartida" + (red.ultima ? ". Última sincronización: " + new Date(red.ultima).toLocaleTimeString("es-CO") : "") + ". Toca para actualizar.";
  }

  /* ================= render general ================= */
  function render() {
    if (!db) return;
    var foco = document.activeElement && document.activeElement.getAttribute("data-foco");
    renderResumen();
    renderTabs();
    renderChips();
    if (ui.tab === "menu") renderMenu();
    if (ui.tab === "compras") renderCompras();
    if (ui.tab === "notas") renderNotas();
    if (foco) {
      var el = document.querySelector('[data-foco="' + foco.replace(/"/g, "") + '"]');
      if (el) el.focus({ preventScroll: true });
    }
    restaurarDetalles();
    estado();
    ajustarNav();
  }
  /* Al saltar a un producto o un día, que no quede tapado por la barra fija de arriba */
  function ajustarNav() {
    var nav = document.querySelector(".stickynav");
    if (nav) document.documentElement.style.setProperty("--nav-alto", (nav.offsetHeight + 12) + "px");
  }
  window.addEventListener("resize", ajustarNav);

  function totales() {
    var total = db.Compras.length, hechos = db.Compras.filter(itemHecho).length;
    return { total: total, hechos: hechos, pct: total ? Math.round(hechos / total * 100) : 0 };
  }

  function renderResumen() {
    var dias = db.Dias.length;
    var enFinca = db.Menu.filter(function (p) { return !p.restaurante; }).length;
    var fuera = db.Menu.length - enFinca;
    var t = totales();
    $("resumen").innerHTML =
      stat(dias, "días de viaje") +
      stat(enFinca, "comidas en la finca" + (fuera ? " · " + fuera + " por fuera" : "")) +
      stat(t.hechos + "/" + t.total, "productos comprados");
    $("cuentaRegresiva").textContent = cuentaRegresiva();
  }
  function stat(n, cap) { return "<div class='stat'><p class='num'>" + esc(n) + "</p><p class='cap'>" + esc(cap) + "</p></div>"; }
  function cuentaRegresiva() {
    if (!db.Dias.length) return "";
    var ini = db.Dias[0].id, fin = db.Dias[db.Dias.length - 1].id;
    var ms = 864e5, hoy = new Date(HOY + "T12:00:00"), d0 = new Date(ini + "T12:00:00");
    if (HOY < ini) {
      var n = Math.round((d0 - hoy) / ms);
      return n === 1 ? "¡Mañana empieza el viaje!" : "Faltan " + n + " días";
    }
    if (HOY <= fin) return "Día " + (Math.round((hoy - d0) / ms) + 1) + " de " + db.Dias.length;
    return "¡Feliz año nuevo!";
  }

  function renderTabs() {
    ["menu", "compras", "notas"].forEach(function (t) {
      $("tab-" + t).setAttribute("aria-selected", ui.tab === t ? "true" : "false");
      $("tab-" + t).tabIndex = ui.tab === t ? 0 : -1;
      $("vista-" + t).hidden = ui.tab !== t;
    });
    var t2 = totales();
    $("cuentaCompras").textContent = t2.total ? t2.hechos + "/" + t2.total : "";
  }

  function renderChips() {
    var row = $("chips");
    if (ui.tab === "menu") {
      row.hidden = false;
      row.setAttribute("aria-label", "Ir a un día");
      row.innerHTML = db.Dias.map(function (d) {
        return "<button type='button' data-accion='ir-dia' data-id='" + esc(d.id) + "' aria-current='" + (ui.dia === d.id) + "'>" + esc(d.corto) + (d.id === HOY ? " · hoy" : "") + "</button>";
      }).join("");
    } else if (ui.tab === "compras") {
      row.hidden = false;
      row.setAttribute("aria-label", "Ir a un supermercado");
      row.innerHTML = db.Supermercados.map(function (s) {
        var k = cuenta(entradas(db.Compras.filter(function (c) { return c.super === s.id; }), false));
        if (!k.total) return "";
        return "<button type='button' data-accion='ir-super' data-id='" + esc(s.id) + "' class='" + (k.hechos === k.total ? "done" : "") + "'>" +
          esc(s.corto || s.nombre) + " · " + k.hechos + "/" + k.total + "</button>";
      }).join("");
    } else {
      row.hidden = true;
      row.innerHTML = "";
    }
  }

  function centrarChip() {
    var b = document.querySelector("#chips [aria-current='true']");
    if (!b) return;
    var row = b.parentElement;
    var destino = row.scrollLeft + (b.getBoundingClientRect().left - row.getBoundingClientRect().left) - (row.clientWidth - b.offsetWidth) / 2;
    row.scrollTo({ left: Math.max(0, destino), behavior: "smooth" });
  }

  function irA(id, resaltar) {
    var el = $(id);
    if (!el) return;
    /* Calculado a mano: deja el destino justo debajo de la barra fija de arriba */
    var nav = document.querySelector(".stickynav");
    var y = el.getBoundingClientRect().top + window.scrollY - (nav ? nav.offsetHeight : 0) - 12;
    window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
    if (resaltar) {
      el.classList.remove("flash");
      void el.offsetWidth;
      el.classList.add("flash");
    }
  }

  /* Detalles <details> abiertos se conservan entre renders */
  document.addEventListener("toggle", function (e) {
    var k = e.target.getAttribute && e.target.getAttribute("data-abierto");
    if (k) ui.abiertos[k] = e.target.open;
  }, true);
  function restaurarDetalles() {
    document.querySelectorAll("details[data-abierto]").forEach(function (d) {
      if (ui.abiertos[d.getAttribute("data-abierto")]) d.open = true;
    });
  }

  /* ================= vista: menú ================= */
  var observador = null;
  function renderMenu() {
    var sug = sugerencias();
    var nSug = sug.agregar.length + sug.quitar.length;
    var html = "";
    if (!VIVO) html += bannerLocal();
    html += "<p class='intro'>Platos sencillos para que dos cocineras los saquen sin complicarse. " +
      "Desayuno, almuerzo y snack: <strong>" + rangoPersonas(["desayuno", "almuerzo", "snack"]) + "</strong> según el día, " +
      "incluidas las 2 señoras de servicio (trabajan de 8:00 a. m. a 5:00 p. m., también el 1 de enero). " +
      "Cena: <strong>" + rangoPersonas(["cena"]) + "</strong>. Cada plato dice para cuántas personas es. " +
      "El desayuno siempre trae huevos, fruta, pan, arepas, jugo de naranja y café o té; solo rota la preparación de los huevos.</p>";
    html += "<section class='card sync-card" + (nSug ? " pendiente" : "") + "' aria-label='Lista de compras frente al menú'><div class='grow'>" +
      "<h2>" + (nSug ? plural(nSug, "ajuste sugerido", "ajustes sugeridos") + " para la lista" : "La lista de compras cubre el menú") + "</h2>" +
      "<p>" + (nSug
        ? "Hay platos que piden productos que no están en la lista, o productos que ya ningún plato usa. Revísalos y aplica solo los que quieras."
        : "Si cambias, agregas o quitas platos, aquí aparecerán los productos que conviene agregar o quitar.") + "</p></div>" +
      (nSug ? "<button type='button' class='btn accent' data-accion='ver-sugerencias'>Revisar</button>" : "") + "</section>";

    db.Dias.forEach(function (d) {
      var platos = db.Menu.filter(function (p) { return p.dia === d.id; })
        .sort(function (a, b) { return ordenComida(a.comida) - ordenComida(b.comida); });
      var especial = /fin de a/i.test(d.nota);
      html += "<section class='card day-card' id='dia-" + esc(d.id) + "' data-dia='" + esc(d.id) + "' aria-labelledby='h-" + esc(d.id) + "'>" +
        "<div class='day-head'><h2 id='h-" + esc(d.id) + "'>" + esc(d.etiqueta) + "</h2>" +
        (d.id === HOY ? "<span class='hoy'>HOY</span>" : "") +
        (d.nota ? "<span class='nota" + (especial ? " especial" : "") + "'>" + esc(d.nota) + "</span>" : "") + "</div>";
      if (!platos.length) html += "<p class='dish dim'>Sin platos para este día todavía.</p>";
      platos.forEach(function (p) { html += filaPlato(p); });
      html += "<div class='add-zone'><button type='button' class='link-btn' data-accion='agregar-plato' data-dia='" + esc(d.id) + "'>+ Agregar un plato</button></div></section>";
    });
    $("vista-menu").innerHTML = html;
    espiarDias();
  }

  /* "18 a 26 personas" con los números que tiene hoy el menú (sin los platos por fuera) */
  function rangoPersonas(comidas) {
    var ns = db.Menu.filter(function (p) { return comidas.indexOf(p.comida) >= 0 && !p.restaurante; })
      .map(function (p) { return Number(p.personas); })
      .filter(function (n) { return n > 0; });
    if (!ns.length) return "sin platos";
    var min = Math.min.apply(null, ns), max = Math.max.apply(null, ns);
    return (min === max ? min : min + " a " + max) + " personas";
  }

  function filaPlato(p) {
    var c = comida(p.comida);
    var badges = (esEspecial(p) ? "<span class='badge terra'>FIN DE AÑO</span>" : "") + (p.restaurante ? "<span class='badge gris'>POR FUERA</span>" : "");
    var largo = (p.detalle || "").length > 140;
    var abierto = !!ui.expandido[p.id];
    var detalle = p.restaurante
      ? "<p class='detail'>Se come en restaurante: no se cocina en la finca ni suma ingredientes a la lista.</p>"
      : (p.detalle ? "<p class='detail" + (largo && !abierto ? " clamp" : "") + "' id='det-" + esc(p.id) + "'>" + esc(p.detalle) + "</p>" +
        (largo ? "<button type='button' class='more' data-accion='expandir' data-id='" + esc(p.id) + "' aria-expanded='" + abierto + "' aria-controls='det-" + esc(p.id) + "'>" + (abierto ? "Ver menos" : "Ver más") + "</button>" : "") : "");
    return "<article class='dish" + (esEspecial(p) ? " especial" : "") + (p.restaurante ? " fuera" : "") + "' id='plato-" + esc(p.id) + "'>" +
      "<div class='grow'><p class='meta'>" + esc(c.nombre) + " · " + esc(p.personas) + " personas" + badges + "</p>" +
      "<h3>" + esc(p.plato) + "</h3>" + detalle + "</div>" +
      "<button type='button' class='icon-btn' data-accion='editar-plato' data-id='" + esc(p.id) + "' data-foco='ep-" + esc(p.id) + "' aria-label='Editar " + esc(p.plato) + "'>Editar</button></article>";
  }

  function espiarDias() {
    if (observador) observador.disconnect();
    if (!("IntersectionObserver" in window)) return;
    observador = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) {
        if (!e.isIntersecting) return;
        var d = e.target.getAttribute("data-dia");
        if (d === ui.dia) return;
        ui.dia = d;
        document.querySelectorAll("#chips [data-accion='ir-dia']").forEach(function (b) {
          b.setAttribute("aria-current", b.getAttribute("data-id") === d ? "true" : "false");
        });
        centrarChip();
      });
    }, { rootMargin: "-160px 0px -60% 0px" });
    document.querySelectorAll(".day-card").forEach(function (s) { observador.observe(s); });
  }

  function bannerLocal() {
    return "<p class='banner warn'><strong>Modo sin base de datos compartida.</strong> Ves los datos del Excel del repositorio y lo que cambies queda solo en este navegador. Para que todos vean lo mismo al instante, conecta la Google Sheet (README del repositorio).</p>";
  }

  /* ================= vista: compras ================= */
  function renderCompras() {
    var conTandas = hayTandas();
    if (!conTandas) ui.tanda = "todas";
    var t = cuenta(entradas(db.Compras, false));
    var html = "";
    if (!VIVO) html += bannerLocal();

    html += "<section class='card me-bar' aria-label='Quién eres'><p class='who'>" +
      (yo ? "Marcas como <strong>" + esc(yo) + "</strong>" : "<strong>¿Quién eres?</strong> Así se sabe quién compró qué.") + "</p>" +
      "<label class='sr' for='yo'>Tu nombre</label><select id='yo' data-accion-cambio='yo'><option value=''>Elegir mi nombre…</option>" +
      db.Personas.map(function (p) { return "<option" + (p.nombre === yo ? " selected" : "") + ">" + esc(p.nombre) + "</option>"; }).join("") +
      "</select></section>";

    var etiquetaTanda = ui.tanda === "todas" ? "" : " · " + TANDAS[Number(ui.tanda) - 1].nombre;
    html += "<section class='card progress-card' aria-label='Avance de compras'>" +
      "<div class='progress-head'><h2>Avance de compras" + esc(etiquetaTanda) + "</h2><p class='pct'>" + t.hechos + " de " + t.total + " · " + t.pct + "%</p></div>" +
      "<div class='progress' role='progressbar' aria-valuenow='" + t.pct + "' aria-valuemin='0' aria-valuemax='100' aria-label='Avance de compras'><div style='width:" + t.pct + "%'></div></div>" +
      (!conTandas ? "" : "<div class='tanda-resumen'>" + TANDAS.map(function (td) {
        var k = cuenta(db.Compras.reduce(function (acc, c) { var x = parteDe(c, td.n); if (x) acc.push({ c: c, p: x }); return acc; }, []));
        return "<p><strong>" + td.nombre + "</strong> · " + td.fecha + ": " + k.hechos + " de " + k.total + (k.total && k.hechos === k.total ? " ✓" : "") + "</p>";
      }).join("") + "</div>" +
      "<p class='seg-label' id='lbl-tanda'>Tanda</p>" +
      "<div class='segmented' role='group' aria-labelledby='lbl-tanda'>" +
      [["todas", "Las dos"], ["1", "Tanda 1 · 27 dic"], ["2", "Tanda 2 · 30 dic"]].map(function (f) {
        return "<button type='button' data-accion='filtro-tanda' data-id='" + f[0] + "' aria-pressed='" + (ui.tanda === f[0]) + "'>" + f[1] + "</button>";
      }).join("") + "</div>") +
      "<p class='seg-label' id='lbl-estado'>Mostrar</p>" +
      "<div class='segmented' role='group' aria-labelledby='lbl-estado'>" +
      ["todo", "pendiente", "mio"].map(function (f) {
        var txt = { todo: "Todo", pendiente: "Pendientes", mio: "Lo mío" }[f];
        return "<button type='button' data-accion='filtro' data-id='" + f + "' aria-pressed='" + (ui.filtro === f) + "'>" + txt + "</button>";
      }).join("") + "</div>" +
      (ui.filtro === "mio" && !yo ? "<p class='progress-note'>Elige tu nombre arriba para ver solo lo que te toca.</p>" : "") +
      "<p class='progress-note'>" + (conTandas ? "Cada supermercado tiene dos tandas: la del 27 de diciembre (menús del 27 al 30) y la del 30 (menús del 31 al 3 de enero). " +
      "Lo seco y el aseo van completos en la primera. Marca cada compra al hacerla: " : "Cantidades para todo el viaje. Marca cada producto al comprarlo: ") + (VIVO ? "todos lo ven al instante." : "queda guardado en este navegador.") + "</p></section>";

    html += "<details class='card people-card' data-abierto='personas'><summary><div><h2>Personas</h2><p class='dim'>" +
      plural(db.Personas.length, "persona", "personas") + " para repartir las compras</p></div><span class='chev' aria-hidden='true'>▾</span></summary>" +
      "<div class='body'><ul class='people-chips'>" + db.Personas.map(function (p) {
        return "<li>" + esc(p.nombre) + "<button type='button' data-accion='quitar-persona' data-id='" + esc(p.id) + "' aria-label='Quitar a " + esc(p.nombre) + "'>×</button></li>";
      }).join("") + "</ul><div class='inline-form'><button type='button' class='btn accent small' data-accion='agregar-persona'>+ Agregar persona</button></div></div></details>";

    var visiblesSuper = db.Supermercados.filter(function (s) { return s.id !== "otro" || db.Compras.some(function (c) { return c.super === s.id; }); });
    var todosPlegados = visiblesSuper.every(function (s) { return plegados[s.id]; });
    html += "<div class='stores-bar'><h2>Supermercados</h2><button type='button' class='btn small' data-accion='plegar-todos' data-foco='plegar-todos' aria-label='" +
      (todosPlegados ? "Expandir todos los supermercados" : "Contraer todos los supermercados") + "'>" + (todosPlegados ? "Expandir todos ▾" : "Contraer todos ▴") + "</button></div>";

    var algo = false;
    db.Supermercados.forEach(function (s) {
      var items = db.Compras.filter(function (c) { return c.super === s.id; });
      if (!items.length && s.id === "otro") return;
      var visibles = entradas(items, true);
      if ((ui.filtro !== "todo" || ui.tanda !== "todas") && !visibles.length) return;
      algo = true;
      html += seccionSuper(s, items, visibles);
    });
    if (!algo) {
      html += "<p class='card pad dim'>" + (ui.filtro === "pendiente" ? "¡Todo comprado! No queda nada pendiente" + (ui.tanda === "todas" ? "." : " en esta tanda.")
        : ui.filtro === "mio" ? "No tienes productos asignados todavía." : "No hay compras en esta tanda.") + "</p>";
    }
    $("vista-compras").innerHTML = html;
  }

  function seccionSuper(s, items, visibles) {
    var k = cuenta(entradas(items, false));
    var hechos = k.hechos;
    var equipo = lista(s.responsables);
    var plegado = !!plegados[s.id];
    var pct = k.pct;
    var html = "<section class='card store-card" + (plegado ? " plegado" : "") + "' id='super-" + esc(s.id) + "' aria-labelledby='hs-" + esc(s.id) + "'>" +
      "<div class='store-head'><div class='store-top'><h2 id='hs-" + esc(s.id) + "'>" + esc(s.nombre) + "</h2>" +
      "<span class='count" + (k.total && hechos === k.total ? " ok" : "") + "' aria-label='" + hechos + " de " + k.total + " compras hechas'>" + hechos + "/" + k.total + "</span>" +
      "<button type='button' class='fold-btn' data-accion='plegar' data-id='" + esc(s.id) + "' data-foco='pl-" + esc(s.id) + "' aria-expanded='" + !plegado + "' aria-controls='cab-" + esc(s.id) + " cuerpo-" + esc(s.id) + "'>" +
      "<span>" + (plegado ? "Ver lista" : "Ocultar") + "</span><span class='chev' aria-hidden='true'>▾</span><span class='sr'> " + esc(s.nombre) + "</span></button></div>" +
      (s.rol ? "<p class='store-role'>" + esc(s.rol) + "</p>" : "") +
      (plegado ? "<div class='mini-progress' aria-hidden='true'><div style='width:" + pct + "%'></div></div>" +
        "<p class='store-folded'>Responsables: <strong>" + esc(equipo.length ? equipo.join(", ") : "sin asignar") + "</strong></p>" : "") +
      "<div id='cab-" + esc(s.id) + "'" + (plegado ? " hidden" : "") + "><div class='store-team'><span>Responsables: <strong>" + esc(equipo.length ? equipo.join(", ") : "sin asignar") + "</strong></span>" +
      "<button type='button' class='btn small team-btn" + (equipo.length ? "" : " accent") + "' data-accion='equipo-super' data-id='" + esc(s.id) + "' data-foco='eq-" + esc(s.id) + "'>" +
      "<span aria-hidden='true'>👤</span>" + (equipo.length ? "Cambiar responsables" : "Asignar responsables") + "</button></div>" +
      "<details class='store-info' data-abierto='info-" + esc(s.id) + "'><summary>Dirección, horario y cómo llegar</summary><dl>" +
      (s.direccion ? "<div><dt>Ubicación: </dt><dd>" + esc(s.direccion) + "</dd></div>" : "") +
      (s.distancia ? "<div><dt>Desde la finca: </dt><dd>" + esc(s.distancia) + "</dd></div>" : "") +
      (s.horario ? "<div><dt>Horario: </dt><dd>" + esc(s.horario) + "</dd></div>" : "") +
      (s.recomendacion ? "<div><dt>Recomendación: </dt><dd class='tip'>" + esc(s.recomendacion) + "</dd></div>" : "") + "</dl>" +
      (s.mapa ? "<p style='margin-top:.5rem'><a class='btn accent small' target='_blank' rel='noopener' href='https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(s.mapa) + "'>Cómo llegar</a></p>" : "") +
      "</details></div></div><div id='cuerpo-" + esc(s.id) + "'" + (plegado ? " hidden" : "") + "><div class='store-body'>";

    if (!items.length) html += "<p class='store-empty'>Todavía no hay productos aquí.</p>";
    else if (!hayTandas()) html += listaPorCategoria(visibles, "No hay productos para mostrar aquí.");
    else TANDAS.forEach(function (td) {
      if (!tandaVisible(td.n)) return;
      html += seccionTanda(s, td, items, visibles.filter(function (e) { return e.p.n === td.n; }));
    });
    html += "</div><div class='add-zone'><button type='button' class='link-btn' data-accion='agregar-item' data-id='" + esc(s.id) + "'>+ Agregar un producto</button></div></div></section>";
    return html;
  }

  /* Una tanda dentro de un supermercado: encabezado plegable con su avance y sus productos */
  function seccionTanda(s, td, items, visibles) {
    var todas = items.reduce(function (acc, c) { var x = parteDe(c, td.n); if (x) acc.push({ c: c, p: x }); return acc; }, []);
    var sid = esc(s.id) + "-" + td.n;
    if (!todas.length) {
      return "<div class='tanda vacia'><p><span class='tanda-num' aria-hidden='true'>" + td.n + "</span><span><strong>" + td.nombre + " · " + td.fecha +
        "</strong><span class='tanda-sub'>Nada que comprar aquí en esta tanda.</span></span></p></div>";
    }
    var k = cuenta(todas);
    var abierta = tandaAbierta(s.id, td.n);
    var html = "<section class='tanda" + (abierta ? " abierta" : "") + (k.hechos === k.total ? " completa" : "") + "' id='tanda-" + sid + "'>" +
      "<h3 class='tanda-h'><button type='button' class='tanda-btn' data-accion='plegar-tanda' data-id='" + esc(s.id) + "' data-n='" + td.n + "' data-foco='pt-" + sid + "'" +
      " aria-expanded='" + abierta + "' aria-controls='tb-" + sid + "'>" +
      "<span class='tanda-num' aria-hidden='true'>" + td.n + "</span>" +
      "<span class='tanda-txt'><span class='tanda-titulo'>" + td.nombre + " · " + td.fecha + "</span><span class='tanda-sub'>" + td.menus + "</span></span>" +
      "<span class='tanda-count'><span class='sr'>, </span>" + k.hechos + "/" + k.total + (k.hechos === k.total ? " ✓" : "") + "<span class='sr'> compradas</span></span>" +
      "<span class='chev' aria-hidden='true'>▾</span></button></h3>" +
      "<div class='mini-progress' aria-hidden='true'><div style='width:" + k.pct + "%'></div></div>" +
      "<div class='tanda-body' id='tb-" + sid + "'" + (abierta ? "" : " hidden") + ">";
    html += listaPorCategoria(visibles, ui.filtro === "pendiente" ? "Todo comprado en esta tanda." : "No tienes productos asignados en esta tanda.");
    return html + "</div></section>";
  }

  function listaPorCategoria(visibles, vacio) {
    if (!visibles.length) return "<p class='store-empty'>" + vacio + "</p>";
    var html = "", cats = [];
    visibles.forEach(function (e) { if (cats.indexOf(e.c.categoria) === -1) cats.push(e.c.categoria); });
    cats.forEach(function (cat) {
      html += "<h4 class='cat-title'>" + esc(cat || "Sin categoría") + "</h4><ul class='items'>";
      visibles.filter(function (e) { return e.c.categoria === cat; }).forEach(function (e) { html += filaItem(e.c, e.p); });
      html += "</ul>";
    });
    return html;
  }

  function filaItem(c, x) {
    var r = responsablesDe(c);
    var quien = r.nombres.length ? (r.nombres.length > 3 ? r.nombres.slice(0, 2).join(", ") + " +" + (r.nombres.length - 2) : r.nombres.join(", ")) : "";
    var dom = "item-" + esc(c.id) + "-t" + x.n;
    var otra = parteDe(c, x.n === 1 ? 2 : 1);
    return "<li class='item" + (x.hecho ? " bought" : "") + "' id='" + dom + "'>" +
      "<label><input type='checkbox' class='check' data-item='" + esc(c.id) + "' data-tanda='" + x.n + "' data-foco='ck-" + dom + "'" + (x.hecho ? " checked" : "") + " />" +
      "<span style='min-width:0'><span class='name'>" + esc(c.producto) + "</span>" +
      (x.qty ? "<span class='qty'>" + esc(x.qty) + "</span>" : "") +
      (otra ? "<span class='total'>Total del viaje: " + esc(c.cantidad) + " (" + esc(sinNota(otra.qty)) + " en la tanda " + otra.n + ")</span>" : "") +
      (x.hecho && (x.por || x.cuando)
        ? "<span class='bought-by'>✓ Comprado" + (x.por ? " por " + esc(x.por) : "") + (x.cuando ? " · " + esc(hora(x.cuando)) : "") + "</span>"
        : (quien ? "<span class='who'>" + (r.heredado ? "Equipo: " : "Le toca a: ") + esc(quien) + "</span>" : "")) +
      "</span></label>" +
      "<button type='button' class='icon-btn' data-accion='editar-item' data-id='" + esc(c.id) + "' data-foco='ei-" + dom + "' aria-label='Editar " + esc(c.producto) + "'>Editar</button></li>";
  }

  /* ================= vista: notas y datos ================= */
  function renderNotas() {
    var cont = $("vista-notas");
    var area = $("notas-texto");
    if (area && document.activeElement === area) return; /* no pisar lo que se está escribiendo */
    var html = "<section class='card pad notes-card' aria-labelledby='h-notas'><h2 id='h-notas' style='margin:0'>Notas del viaje</h2>" +
      "<p class='hint'>Alergias, encargos, recordatorios. Se guarda sola mientras escribes" + (VIVO ? " y la ve todo el grupo." : ", en este navegador.") + "</p>" +
      "<label class='sr' for='notas-texto'>Notas del viaje</label>" +
      "<textarea id='notas-texto' rows='7' maxlength='5000' placeholder='Escribe aquí cualquier nota…'>" + esc(nota()) + "</textarea>" +
      "<p class='saved' id='notas-estado' aria-live='polite'></p></section>";

    html += "<section class='card pad' aria-labelledby='h-datos'><h2 id='h-datos' style='margin:0'>Base de datos</h2>";
    if (VIVO) {
      html += "<p class='hint' style='margin-top:.3rem'>Conectada a la Google Sheet del grupo: todo lo que se marca o edita aquí se guarda en la hoja y aparece en los demás teléfonos en unos segundos. Si no hay señal, los cambios esperan en este teléfono y se envían solos al volver la conexión.</p>" +
        "<div class='btn-row' style='margin-top:.75rem'>" +
        (CFG.HOJA_URL ? "<a class='btn accent' target='_blank' rel='noopener' href='" + esc(CFG.HOJA_URL) + "'>Abrir la hoja</a>" : "") +
        "<button type='button' class='btn' data-accion='refrescar'>Actualizar ahora</button>" +
        "<a class='btn' href='data/quindio.xlsx' download>Excel original</a></div>";
    } else {
      html += "<p class='hint' style='margin-top:.3rem'>Modo Excel: los datos vienen de <strong>data/quindio.xlsx</strong> del repositorio. Lo que cambias aquí (" +
        plural(cola.length, "cambio guardado", "cambios guardados") + ") queda solo en este navegador, encima del Excel. Conecta la Google Sheet para compartirlo en vivo.</p>" +
        "<div class='btn-row' style='margin-top:.75rem'><a class='btn accent' href='data/quindio.xlsx' download>Descargar el Excel</a>" +
        "<button type='button' class='btn' data-accion='exportar'>Descargar mis datos (JSON)</button>" +
        (cola.length ? "<button type='button' class='btn danger' data-accion='descartar-local'>Descartar mis cambios</button>" : "") + "</div>";
    }
    html += "</section>";
    cont.innerHTML = html;
  }

  var notasTimer = null;
  document.addEventListener("input", function (e) {
    if (e.target.id !== "notas-texto") return;
    $("notas-estado").textContent = "Escribiendo…";
    clearTimeout(notasTimer);
    notasTimer = setTimeout(function () {
      cambiar([{ tipo: "guardar", tabla: "Notas", fila: { id: "general", valor: e.target.value } }], { sinRender: true });
      var est = $("notas-estado");
      if (est) est.textContent = "Guardado ✓";
    }, 700);
  });
  document.addEventListener("focusout", function (e) {
    if (e.target.id === "notas-texto") setTimeout(function () { if (ui.tab === "notas") renderNotas(); }, 800);
  });

  /* ================= sugerencias menú → compras ================= */
  function contienePalabra(texto, clave) {
    var k = norm(clave).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return k && new RegExp("(^|[^a-z0-9])" + k).test(texto);
  }
  function ingredientesDe(p) {
    if (p.restaurante) return [];
    var texto = norm(p.plato + " " + p.detalle);
    return db.Ingredientes.filter(function (g) { return lista(g.palabras).some(function (k) { return contienePalabra(texto, k); }); });
  }
  function sugerencias() {
    var necesarios = {}, gestionados = {}, enLista = {};
    db.Ingredientes.forEach(function (g) { gestionados[norm(g.producto)] = g; });
    db.Compras.forEach(function (c) { enLista[norm(c.producto)] = c; });
    db.Menu.forEach(function (p) {
      ingredientesDe(p).forEach(function (g) {
        var k = norm(g.producto);
        (necesarios[k] = necesarios[k] || { g: g, platos: [] }).platos.push(p.plato);
      });
    });
    var agregar = Object.keys(necesarios).filter(function (k) { return !enLista[k] && !ignoradas["+" + k]; })
      .map(function (k) { return necesarios[k]; });
    var quitar = db.Compras.filter(function (c) {
      var k = norm(c.producto);
      return gestionados[k] && !necesarios[k] && !c.comprado && !c.comprado2 && !ignoradas["-" + c.id];
    });
    return { agregar: agregar, quitar: quitar };
  }

  /* ================= diálogos ================= */
  var dlg = $("dialogo"), dform = $("dialogo-form");
  function abrirDialogo(html, alEnviar) {
    var origen = document.activeElement && document.activeElement.getAttribute("data-foco");
    dlg.onclose = function () {
      var el = origen && document.querySelector('[data-foco="' + origen + '"]');
      if (el) el.focus({ preventScroll: true });
    };
    dform.innerHTML = html;
    dform.onsubmit = function (e) {
      e.preventDefault();
      if (alEnviar(new FormData(dform), e.submitter) !== false) dlg.close();
    };
    if (!dlg.open) dlg.showModal();
    ajustarCampos();
    var primero = dform.querySelector("[autofocus]");
    if (!primero) { /* al editar, el foco va al título: así no salta el teclado del celular */
      primero = $("dialogo-titulo");
      primero.tabIndex = -1;
    }
    primero.focus();
    dform.scrollTop = 0;
  }
  dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
  /* Campos de una sola línea lógica que crecen para mostrar todo el texto, sin cortarlo */
  function campoTexto(nombre, valor, max, ejemplo, extra) {
    return "<textarea class='auto linea' rows='1' name='" + nombre + "' maxlength='" + max + "' placeholder='" + esc(ejemplo) + "'" + (extra || "") + ">" + esc(valor) + "</textarea>";
  }
  function unaLinea(v) { return String(v || "").replace(/\s+/g, " ").trim(); }
  function ajustarCampo(t) { t.style.height = "auto"; t.style.height = (t.scrollHeight + t.offsetHeight - t.clientHeight) + "px"; }
  function ajustarCampos() { if (dlg.open) dform.querySelectorAll("textarea.auto").forEach(ajustarCampo); }
  dform.addEventListener("input", function (e) { if (e.target.matches("textarea.auto")) ajustarCampo(e.target); });
  dform.addEventListener("keydown", function (e) { /* Enter guarda, como en cualquier campo de una línea */
    if (e.key === "Enter" && !e.isComposing && e.target.matches("textarea.linea")) { e.preventDefault(); dform.requestSubmit(); }
  });
  window.addEventListener("resize", ajustarCampos);
  function errorCampo(nombre, msg) {
    var campo = dform.querySelector("[name='" + nombre + "']");
    var p = dform.querySelector("#err-" + nombre);
    if (p) { p.textContent = msg; p.hidden = false; }
    if (campo) { campo.setAttribute("aria-invalid", "true"); campo.focus(); }
    return false;
  }
  function botonesDialogo(principal, extra) {
    return "<div class='actions'><button type='submit' class='btn accent' value='ok'>" + esc(principal) + "</button>" +
      "<button type='button' class='btn' data-accion='cerrar-dialogo'>Cancelar</button>" + (extra || "") + "</div>";
  }
  function checklistPersonas(seleccion) {
    if (!db.Personas.length) return "<p class='hint'>No hay personas cargadas.</p>";
    return "<ul class='checklist'>" + db.Personas.map(function (p) {
      return "<li><label><input type='checkbox' class='check' name='resp' value='" + esc(p.nombre) + "'" + (seleccion.indexOf(p.nombre) !== -1 ? " checked" : "") + " />" + esc(p.nombre) + "</label></li>";
    }).join("") + "</ul>";
  }
  function opcionesSuper(sel) {
    return db.Supermercados.map(function (s) { return "<option value='" + esc(s.id) + "'" + (s.id === sel ? " selected" : "") + ">" + esc(s.nombre) + "</option>"; }).join("");
  }
  function opcionesCategoria(sel) {
    var cats = CATEGORIAS.slice();
    db.Compras.forEach(function (c) { if (c.categoria && cats.indexOf(c.categoria) === -1) cats.push(c.categoria); });
    return cats.map(function (c) { return "<option" + (c === sel ? " selected" : "") + ">" + esc(c) + "</option>"; }).join("");
  }

  function dialogoPlato(p, diaNuevo) {
    var nuevo = !p;
    p = p || { id: uid("m"), dia: diaNuevo, comida: "cena", personas: 21, restaurante: false, plato: "", detalle: "" };
    var mover = nuevo ? "" : "<label class='field'><span>Mover a otro día</span><select name='mover'><option value=''>Se queda el " + esc(dia(p.dia).etiqueta.toLowerCase()) + "</option>" +
      db.Dias.filter(function (d) { return d.id !== p.dia; }).map(function (d) {
        var otro = db.Menu.filter(function (x) { return x.dia === d.id && x.comida === p.comida; })[0];
        return "<option value='" + esc(d.id) + "'>" + esc(d.corto) + (otro ? ": intercambia con " + esc(otro.plato) : ": solo se mueve") + "</option>";
      }).join("") + "</select></label>";
    abrirDialogo(
      "<h2 id='dialogo-titulo'>" + (nuevo ? "Nuevo plato · " + esc(dia(p.dia).corto) : "Editar plato") + "</h2>" +
      (nuevo ? "" : "<p class='hint'>" + esc(dia(p.dia).etiqueta) + " · " + esc(comida(p.comida).nombre) + "</p>") +
      "<div class='form'>" +
      (nuevo ? "<label class='field'><span>Tiempo de comida</span><select name='comida'>" + COMIDAS.map(function (c) {
        return "<option value='" + c.id + "'" + (c.id === p.comida ? " selected" : "") + ">" + c.nombre + "</option>";
      }).join("") + "</select></label>" : "") +
      "<label class='field'><span>Plato</span>" + campoTexto("plato", p.plato, 160, "Ej.: Caldo de costilla", nuevo ? " autofocus" : "") + "</label>" +
      "<p class='field-error' id='err-plato' hidden></p>" +
      "<label class='field'><span>Detalles</span><textarea class='auto' name='detalle' rows='3'>" + esc(p.detalle) + "</textarea></label>" +
      "<div class='row2 fija'><label class='field'><span>Personas</span><input name='personas' type='number' inputmode='numeric' min='1' max='60' value='" + esc(p.personas) + "' /></label>" +
      "<label class='switch'><input type='checkbox' class='check' name='restaurante'" + (p.restaurante ? " checked" : "") + " />Se come por fuera</label></div>" +
      mover + "</div>" +
      botonesDialogo(nuevo ? "Agregar plato" : "Guardar", nuevo ? "" : "<button type='button' class='btn danger push' id='borrar-plato'>Eliminar</button>"),
      function (fd) {
        var titulo = unaLinea(fd.get("plato"));
        if (!titulo) return errorCampo("plato", "El plato necesita un nombre.");
        var fila = {
          id: p.id, dia: p.dia, comida: nuevo ? fd.get("comida") : p.comida,
          personas: Math.min(60, Math.max(1, parseInt(fd.get("personas"), 10) || p.personas)),
          restaurante: fd.get("restaurante") === "on", plato: titulo, detalle: String(fd.get("detalle") || "").trim()
        };
        if (nuevo && fila.personas === 21 && fila.comida !== "cena") fila.personas = comida(fila.comida).personas;
        var ops = [{ tipo: "guardar", tabla: "Menu", fila: fila }];
        var destino = fd.get("mover");
        if (destino) {
          var otro = db.Menu.filter(function (x) { return x.dia === destino && x.comida === fila.comida && x.id !== p.id; })[0];
          if (otro) ops.push({ tipo: "guardar", tabla: "Menu", fila: { id: otro.id, dia: p.dia } });
          fila.dia = destino;
        }
        cambiar(ops);
        toast(nuevo ? "Plato agregado" : destino ? "Plato movido al " + dia(destino).corto : "Plato guardado");
        if (destino || nuevo) setTimeout(function () { irA("plato-" + p.id, true); }, 80);
      });
    var b = $("borrar-plato");
    if (b) b.onclick = function () {
      var copia = Object.assign({}, p);
      dlg.close();
      cambiar([{ tipo: "borrar", tabla: "Menu", id: p.id }]);
      toast("Plato eliminado", function () { cambiar([{ tipo: "guardar", tabla: "Menu", fila: copia }]); });
    };
  }

  function dialogoItem(c, superNuevo) {
    var nuevo = !c;
    c = c || { id: uid("c"), super: superNuevo, categoria: "Despensa", producto: "", cantidad: "", comprado: false, responsables: "", comprado_por: "", actualizado: "" };
    var equipo = lista(superDe(c.super).responsables);
    abrirDialogo(
      "<h2 id='dialogo-titulo'>" + (nuevo ? "Nuevo producto" : "Editar producto") + "</h2>" +
      "<div class='form'><label class='field'><span>Producto</span>" + campoTexto("producto", c.producto, 200, "Ej.: Queso costeño", nuevo ? " autofocus" : "") + "</label>" +
      "<p class='field-error' id='err-producto' hidden></p>" +
      "<div class='row2'><label class='field'><span>Categoría</span><select name='categoria'>" + opcionesCategoria(c.categoria) + "</select></label>" +
      "<label class='field'><span>Dónde se compra</span><select name='super'>" + opcionesSuper(c.super) + "</select></label></div>" +
      "<div class='field' role='group' aria-labelledby='lbl-cant'><span id='lbl-cant'>Cantidades</span><div class='cantidades'>" +
      "<label><span>Total<small>Todo el viaje</small></span>" + campoTexto("cantidad", c.cantidad, 120, "Ej.: 2 kg") + "</label>" +
      TANDAS.map(function (td) {
        return "<label><span>" + td.nombre + "<small>" + td.fecha + "</small></span>" + campoTexto("tanda" + td.n, c["tanda" + td.n], 120, "Nada en esta tanda") + "</label>";
      }).join("") + "</div>" +
      "<p class='hint'>Deja vacía la tanda en la que no se compra. Si dejas las dos vacías, todo va en la tanda 1.</p></div>" +
      "<div class='field' role='group' aria-labelledby='lbl-toca'><span id='lbl-toca'>¿A quién le toca?</span><p class='hint'>Si no marcas a nadie, queda a cargo del equipo del supermercado" + (equipo.length ? " (" + esc(equipo.join(", ")) + ")" : "") + ".</p>" +
      checklistPersonas(lista(c.responsables)) + "</div></div>" +
      botonesDialogo(nuevo ? "Agregar producto" : "Guardar", nuevo ? "" : "<button type='button' class='btn danger push' id='borrar-item'>Eliminar</button>"),
      function (fd) {
        var nombre = unaLinea(fd.get("producto"));
        if (!nombre) return errorCampo("producto", "El producto necesita un nombre.");
        var fila = { id: c.id, producto: nombre, cantidad: unaLinea(fd.get("cantidad")), categoria: fd.get("categoria"),
          super: fd.get("super"), responsables: fd.getAll("resp").join(", "),
          tanda1: unaLinea(fd.get("tanda1")), tanda2: unaLinea(fd.get("tanda2")) };
        if (!fila.tanda1 && !fila.tanda2) fila.tanda1 = fila.cantidad;
        if (nuevo) { fila.comprado = false; fila.comprado_por = ""; fila.actualizado = ""; fila.comprado2 = false; fila.comprado_por2 = ""; fila.actualizado2 = ""; }
        /* Si una tanda queda sin cantidad, su casilla deja de contar */
        if (!fila.tanda2 && c.comprado2) { fila.comprado2 = false; fila.comprado_por2 = ""; fila.actualizado2 = ""; }
        var cambioSuper = !nuevo && fila.super !== c.super;
        cambiar([{ tipo: "guardar", tabla: "Compras", fila: fila }]);
        toast(nuevo ? "Producto agregado" : cambioSuper ? "Producto movido a " + superDe(fila.super).corto : "Producto guardado");
        setTimeout(function () { irAItem(c.id); }, 80);
      });
    var b = $("borrar-item");
    if (b) b.onclick = function () {
      var copia = Object.assign({}, c);
      dlg.close();
      cambiar([{ tipo: "borrar", tabla: "Compras", id: c.id }]);
      toast("Producto eliminado", function () { cambiar([{ tipo: "guardar", tabla: "Compras", fila: copia }]); });
    };
  }

  function dialogoEquipo(s) {
    abrirDialogo(
      "<h2 id='dialogo-titulo'>Responsables · " + esc(s.corto || s.nombre) + "</h2>" +
      "<p class='hint'>Quedan a cargo de todos los productos de este supermercado que no tengan una persona asignada.</p>" +
      checklistPersonas(lista(s.responsables)) + botonesDialogo("Guardar"),
      function (fd) {
        cambiar([{ tipo: "guardar", tabla: "Supermercados", fila: { id: s.id, responsables: fd.getAll("resp").join(", ") } }]);
        toast("Responsables guardados");
      });
  }

  function dialogoPersona() {
    abrirDialogo(
      "<h2 id='dialogo-titulo'>Agregar persona</h2>" +
      "<div class='form'><label class='field'><span>Nombre</span><input name='nombre' autofocus maxlength='60' placeholder='Ej.: Carlos Vargas' /></label>" +
      "<p class='field-error' id='err-nombre' hidden></p></div>" + botonesDialogo("Agregar"),
      function (fd) {
        var nombre = String(fd.get("nombre") || "").trim().replace(/,/g, " ");
        if (!nombre) return errorCampo("nombre", "Escribe un nombre.");
        if (db.Personas.some(function (p) { return norm(p.nombre) === norm(nombre); })) return errorCampo("nombre", "Esa persona ya está en la lista.");
        cambiar([{ tipo: "guardar", tabla: "Personas", fila: { id: uid("p"), nombre: nombre } }]);
        toast(nombre + " agregado");
      });
  }

  function dialogoSugerencias() {
    var sug = sugerencias();
    var html = "<h2 id='dialogo-titulo'>Ajustes para la lista</h2><p class='hint'>Salen de comparar el menú actual con la lista de compras. Deja marcados los que quieras aplicar; los que desmarques no se volverán a sugerir en este dispositivo. Lo ya comprado nunca se toca.</p>";
    if (sug.agregar.length) {
      html += "<h3 class='sug-h'>Agregar a la lista</h3><ul class='sug-list'>" + sug.agregar.map(function (n) {
        return "<li><label><input type='checkbox' class='check' name='add' value='" + esc(norm(n.g.producto)) + "' checked /><span><span class='n'>" + esc(n.g.producto) +
          (n.g.cantidad ? " <span class='q'>· " + esc(n.g.cantidad) + "</span>" : "") + "</span><span class='s'>" + esc(superDe(n.g.super).nombre) +
          " · por: " + esc(n.platos.slice(0, 2).join("; ")) + "</span></span></label></li>";
      }).join("") + "</ul>";
    }
    if (sug.quitar.length) {
      html += "<h3 class='sug-h rem'>Quitar de la lista</h3><ul class='sug-list'>" + sug.quitar.map(function (c) {
        return "<li><label><input type='checkbox' class='check' name='del' value='" + esc(c.id) + "' checked /><span><span class='n'>" + esc(c.producto) +
          (c.cantidad ? " <span class='q'>· " + esc(c.cantidad) + "</span>" : "") + "</span><span class='s'>" + esc(superDe(c.super).nombre) + " · ningún plato del menú lo usa</span></span></label></li>";
      }).join("") + "</ul>";
    }
    abrirDialogo(html + botonesDialogo("Aplicar"), function (fd) {
      var add = fd.getAll("add"), del = fd.getAll("del"), ops = [];
      sug.agregar.forEach(function (n) {
        var k = norm(n.g.producto);
        if (add.indexOf(k) === -1) { ignoradas["+" + k] = 1; return; }
        ops.push({ tipo: "guardar", tabla: "Compras", fila: { id: uid("c"), super: n.g.super, categoria: n.g.categoria, producto: n.g.producto,
          cantidad: n.g.cantidad, comprado: false, responsables: "", comprado_por: "", actualizado: "" } });
      });
      sug.quitar.forEach(function (c) {
        if (del.indexOf(c.id) === -1) { ignoradas["-" + c.id] = 1; return; }
        ops.push({ tipo: "borrar", tabla: "Compras", id: c.id });
      });
      guardarLS(K.ignoradas, ignoradas);
      if (ops.length) cambiar(ops); else render();
      toast(ops.length ? "Lista actualizada: " + plural(ops.length, "cambio", "cambios") : "Sin cambios en la lista");
    });
  }

  /* ================= toast con deshacer ================= */
  var toastTimer = null;
  function toast(msg, deshacer) {
    var el = $("toast");
    el.innerHTML = "<span>" + esc(msg) + "</span>" + (deshacer ? "<button type='button'>Deshacer</button>" : "");
    el.hidden = false;
    if (deshacer) el.querySelector("button").onclick = function () { el.hidden = true; deshacer(); };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, deshacer ? 6000 : 2600);
  }

  /* ================= buscador ================= */
  var buscar = $("buscar"), resultados = $("resultados");
  function cerrarBusqueda() { resultados.hidden = true; resultados.innerHTML = ""; buscar.setAttribute("aria-expanded", "false"); }
  buscar.addEventListener("input", function () {
    var q = buscar.value.trim();
    if (q.length < 2 || !db) { cerrarBusqueda(); return; }
    var platos = db.Menu.filter(function (p) { return coincide(p.plato + " " + p.detalle, q); }).slice(0, 6);
    var items = db.Compras.filter(function (c) { return coincide(c.producto, q); }).slice(0, 8);
    var html = "";
    if (!platos.length && !items.length) html = "<p class='empty'>Nada coincide con “" + esc(q) + "”.</p>";
    if (platos.length) html += "<p class='group'>En el menú</p>" + platos.map(function (p) {
      return "<button type='button' data-accion='ir-plato' data-id='" + esc(p.id) + "'><span class='t'>" + esc(p.plato) + "</span><span class='s'>" +
        esc(dia(p.dia).corto) + " · " + esc(comida(p.comida).nombre) + (p.restaurante ? " · por fuera" : "") + "</span></button>";
    }).join("");
    if (items.length) html += "<p class='group'>En la lista de compras</p>" + items.map(function (c) {
      var ps = partes(c);
      var estado = itemHecho(c) ? " · ya comprado" : ps.length > 1 ? " · tandas 1 y 2" + (ps[0].hecho ? " (la 1 ya comprada)" : "") : " · tanda " + ps[0].n;
      return "<button type='button' data-accion='ir-item' data-id='" + esc(c.id) + "'><span class='t'>" + esc(c.producto) + (c.cantidad ? " · " + esc(c.cantidad) : "") +
        "</span><span class='s'>" + esc(superDe(c.super).nombre) + estado + "</span></button>";
    }).join("");
    resultados.innerHTML = html;
    resultados.hidden = false;
    buscar.setAttribute("aria-expanded", "true");
  });
  buscar.addEventListener("keydown", function (e) {
    if (e.key === "Escape") cerrarBusqueda();
    if (e.key === "ArrowDown") { var b = resultados.querySelector("button"); if (b) { e.preventDefault(); b.focus(); } }
    if (e.key === "Enter") { var p = resultados.querySelector("button"); if (p) { e.preventDefault(); p.click(); } }
  });
  resultados.addEventListener("keydown", function (e) {
    var bs = Array.prototype.slice.call(resultados.querySelectorAll("button"));
    var i = bs.indexOf(document.activeElement);
    if (e.key === "ArrowDown" && i < bs.length - 1) { e.preventDefault(); bs[i + 1].focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); (i > 0 ? bs[i - 1] : buscar).focus(); }
    if (e.key === "Escape") { cerrarBusqueda(); buscar.focus(); }
  });
  document.addEventListener("click", function (e) { if (!e.target.closest(".searchwrap")) cerrarBusqueda(); });

  /* Lleva a un producto de la lista: abre su supermercado y su tanda pendiente (o la primera) */
  function irAItem(id) {
    var it = porId("Compras", id);
    if (!it) return;
    var ps = partes(it), x = ps.filter(function (p) { return !p.hecho; })[0] || ps[0];
    if (!tandaVisible(x.n)) ui.tanda = "todas";
    if (plegados[it.super]) { delete plegados[it.super]; guardarLS(K.plegados, plegados); }
    if (!tandaAbierta(it.super, x.n)) { tandasAbiertas[it.super + ":" + x.n] = 1; guardarLS(K.tandas, tandasAbiertas); }
    ui.tab = "compras";
    render();
    irA("item-" + id + "-t" + x.n, true);
  }

  /* ================= acciones (delegación de eventos) ================= */
  function irTab(tab) {
    if (ui.tab === tab) return;
    ui.tab = tab;
    render();
    var y = $("principal").getBoundingClientRect().top + window.scrollY - document.querySelector(".stickynav").offsetHeight - 8;
    if (window.scrollY > y) window.scrollTo({ top: y, behavior: "auto" });
  }

  var acciones = {
    "ir-dia": function (b) { ui.dia = b.dataset.id; renderChips(); centrarChip(); irA("dia-" + b.dataset.id, false); },
    "ir-super": function (b) {
      if (plegados[b.dataset.id]) { delete plegados[b.dataset.id]; guardarLS(K.plegados, plegados); renderCompras(); }
      irA("super-" + b.dataset.id, true);
    },
    "plegar": function (b) {
      var id = b.dataset.id;
      if (plegados[id]) delete plegados[id]; else plegados[id] = 1;
      guardarLS(K.plegados, plegados); render();
    },
    "plegar-todos": function () {
      var ids = db.Supermercados.map(function (s) { return s.id; });
      var todos = ids.every(function (id) { return plegados[id]; });
      plegados = {};
      if (!todos) ids.forEach(function (id) { plegados[id] = 1; });
      guardarLS(K.plegados, plegados); render();
    },
    "ir-plato": function (b) {
      var p = porId("Menu", b.dataset.id); buscar.value = ""; cerrarBusqueda();
      ui.tab = "menu"; ui.expandido[p.id] = true; render(); irA("plato-" + p.id, true);
    },
    "ir-item": function (b) {
      buscar.value = ""; cerrarBusqueda();
      ui.tab = "compras"; ui.filtro = "todo";
      irAItem(b.dataset.id);
    },
    "plegar-tanda": function (b) {
      var k = b.dataset.id + ":" + b.dataset.n;
      tandasAbiertas[k] = tandaAbierta(b.dataset.id, Number(b.dataset.n)) ? 0 : 1;
      guardarLS(K.tandas, tandasAbiertas); render();
    },
    "filtro-tanda": function (b) {
      ui.tanda = b.dataset.id;
      /* Al elegir una tanda, se abre en todos los supermercados */
      if (ui.tanda !== "todas") db.Supermercados.forEach(function (s) { tandasAbiertas[s.id + ":" + ui.tanda] = 1; });
      guardarLS(K.tandas, tandasAbiertas); render();
    },
    "expandir": function (b) { ui.expandido[b.dataset.id] = !ui.expandido[b.dataset.id]; renderMenu(); },
    "editar-plato": function (b) { dialogoPlato(porId("Menu", b.dataset.id)); },
    "agregar-plato": function (b) { dialogoPlato(null, b.dataset.dia); },
    "ver-sugerencias": dialogoSugerencias,
    "filtro": function (b) { ui.filtro = b.dataset.id; renderCompras(); },
    "editar-item": function (b) { dialogoItem(porId("Compras", b.dataset.id)); },
    "agregar-item": function (b) { dialogoItem(null, b.dataset.id); },
    "equipo-super": function (b) { dialogoEquipo(porId("Supermercados", b.dataset.id)); },
    "agregar-persona": dialogoPersona,
    "quitar-persona": function (b) {
      var p = porId("Personas", b.dataset.id);
      if (!p) return;
      var ops = [{ tipo: "borrar", tabla: "Personas", id: p.id }], deshacer = [{ tipo: "guardar", tabla: "Personas", fila: Object.assign({}, p) }];
      ["Supermercados", "Compras"].forEach(function (t) {
        db[t].forEach(function (f) {
          var l = lista(f.responsables);
          if (l.indexOf(p.nombre) === -1) return;
          ops.push({ tipo: "guardar", tabla: t, fila: { id: f.id, responsables: l.filter(function (n) { return n !== p.nombre; }).join(", ") } });
          deshacer.push({ tipo: "guardar", tabla: t, fila: { id: f.id, responsables: f.responsables } });
        });
      });
      cambiar(ops);
      toast(p.nombre + " quitado", function () { cambiar(deshacer); });
    },
    "cerrar-dialogo": function () { dlg.close(); },
    "refrescar": function () { if (VIVO) { cargarRemoto().then(function () { toast("Datos al día"); }).catch(function () { toast("Sin conexión con la hoja"); }); } },
    "exportar": function () {
      var blob = new Blob([JSON.stringify(db, null, 1)], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "quindio-datos.json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    },
    "descartar-local": function (b) {
      if (b.dataset.armado !== "1") {
        b.dataset.armado = "1"; b.textContent = "Toca otra vez para confirmar";
        setTimeout(function () { if (b.isConnected) { b.dataset.armado = ""; b.textContent = "Descartar mis cambios"; } }, 4000);
        return;
      }
      cola = []; guardarLS(K.cola, cola);
      cargarExcel().then(function () { render(); toast("Volviste a los datos del Excel"); });
    }
  };

  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-accion]");
    if (b && acciones[b.dataset.accion]) acciones[b.dataset.accion](b, e);
  });

  document.addEventListener("change", function (e) {
    var t = e.target;
    if (t.matches(".check[data-item]")) {
      var c = porId("Compras", t.getAttribute("data-item"));
      if (!c) return;
      var n = Number(t.getAttribute("data-tanda")) || 1, suf = n === 2 ? "2" : "";
      var antes = { id: c.id }, fila = { id: c.id }, v = t.checked;
      ["comprado", "comprado_por", "actualizado"].forEach(function (f) { antes[f + suf] = c[f + suf]; });
      fila["comprado" + suf] = v; fila["comprado_por" + suf] = v ? yo : ""; fila["actualizado" + suf] = v ? new Date().toISOString() : "";
      cambiar([{ tipo: "guardar", tabla: "Compras", fila: fila }]);
      if (v) toast("✓ " + c.producto + " · tanda " + n, function () { cambiar([{ tipo: "guardar", tabla: "Compras", fila: antes }]); });
    } else if (t.id === "yo") {
      yo = t.value; guardarLS(K.yo, yo); renderCompras();
    }
  });

  /* Pestañas: clic y flechas del teclado */
  document.querySelector(".tabs").addEventListener("click", function (e) {
    var b = e.target.closest("[data-tab]");
    if (b) irTab(b.dataset.tab);
  });
  document.querySelector(".tabs").addEventListener("keydown", function (e) {
    var orden = ["menu", "compras", "notas"], i = orden.indexOf(ui.tab);
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      var n = orden[(i + (e.key === "ArrowRight" ? 1 : orden.length - 1)) % orden.length];
      irTab(n); $("tab-" + n).focus();
    }
  });
  $("estado").addEventListener("click", function () {
    if (VIVO) { red.reintento = 0; enviar(); cargarRemoto().catch(function () { red.error = true; estado(); }); }
    else irTab("notas");
  });

  iniciar();
})();
