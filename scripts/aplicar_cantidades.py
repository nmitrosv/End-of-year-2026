"""Aplica a la Google Sheet las cantidades propuestas en AUDITORIA-CANTIDADES.md
(segunda revisión, 21 de diciembre de 2026).

Uso:
  python scripts/aplicar_cantidades.py URL_DEL_APPS_SCRIPT simular
  python scripts/aplicar_cantidades.py URL_DEL_APPS_SCRIPT aplicar

Reglas de seguridad:
  - Un producto ya marcado como comprado no se toca.
  - Si alguien ya cambió a mano la cantidad o el nombre de un producto,
    se respeta su cambio y ese producto se omite.
  - Se puede ejecutar varias veces: lo que ya está aplicado se salta.
"""
import json
import sys
import urllib.request

# Segunda revisión (21 de diciembre de 2026), con el número de personas por comida
# que tiene hoy el menú. Detalle y cálculos en AUDITORIA-CANTIDADES.md.
# Solo cambian cantidades: no se agregan, quitan ni renombran productos.
# id: (cantidad_original, cantidad_nueva, nombre_original, nombre_nuevo o None)
CAMBIOS_REVISION_2 = {  # ya aplicados el 21 de diciembre (versión 315 de la hoja)
    # Frutas y verduras
    "mercar-01": ("3 kg", "8 kg (unos 25 plátanos)", None, None),
    "mercar-02": ("3 kg", "5,5 kg (unos 14 plátanos grandes)", None, None),
    "mercar-03": ("13 kg", "7 kg", None, None),
    "mercar-04": ("6 kg", "4 kg", None, None),
    "mercar-05": ("8 kg", "4 kg", None, None),
    "mercar-06": ("25 unidades", "22 unidades", None, None),
    "mercar-09": ("30 kg surtida (mitad el 27, mitad el 30)",
                  "40 kg surtida (mitad el 27, mitad el 30)", None, None),
    "mercar-10": ("30 unidades", "32 papelillo (comprar un día antes de cada uso)", None, None),
    "mercar-11": ("10 kg", "8 kg (en dos compras)", None, None),
    "mercar-14": ("6 kg + 4 atados", "5 kg + 4 atados", None, None),
    "mercar-15": ("7 kg", "4 kg", None, None),
    "mercar-16": ("3 kg (≈ 260 uvas)", "2,5 kg (≈ 240 uvas, 12 por persona)", None, None),
    "c-mxch1uwyof9r": ("2 kg", "1,5 kg", None, None),
    "c-mxch48lzqe5d": ("2 kg", "1 kg (una cabeza grande)", None, None),
    "c-mxcjwzgek2oz": ("8 unidades", "6 unidades", None, None),
    # Lácteos, huevos, granos y panadería
    "exito-01": ("12 cubetas de 30", "11 cubetas de 30", None, None),
    "exito-02": ("8 kg (mitad el 27, mitad el 30)", "9 kg (mitad el 27, mitad el 30)", None, None),
    "exito-03": ("16 litros", "20 litros", None, None),
    "exito-05": ("15 kg", "13 kg", None, None),
    "exito-06": ("4 kg", "3,5 kg", None, None),
    "exito-21": ("12 paquetes", "35 paquetes de 5 (unas 175 arepas): mitad el 27, mitad el 30", None, None),
    "exito-24": ("1 kg (perros y mazorcada)", "1,5 kg (hamburguesas, perros y mazorcada)", None, None),
    "exito-26": ("1 kg (perros y mazorcada)", "1,5 kg (hamburguesas, perros, mazorcada y ensalada de papa)", None, None),
    "c-mxcl42vvwxxr": ("21 unidades", "24 unidades", None, None),
    # Carnes
    "exito-31": ("4 kg", "3,5 kg", None, None),
    "exito-32": ("4 kg", "3,5 kg", None, None),
    "exito-34": ("6 kg", "5,5 kg (unos 26 filetes de 200 g)", None, None),
    "exito-36": ("40 unidades", "48 unidades (26 bandeja y 22 parrillada)", None, None),
    "c-mxckyod3o1qe": ("4 Kg", "7 kg", None, None),
    "c-mxcl2dmxhm1c": ("21 unidades", "24 unidades", None, None),
    "c-mxclb77v7eaf": ("6 unidades", "4,5 kg", None, None),
    # Listos, congelados y despensa
    "ara_d1-01": ("unas 46 empanadas (27) + unas 70 mini (31): contar unidades por paquete",
                  "unas 45 empanadas (27) y unas 66 mini (31): contar unidades por paquete", None, None),
    "ara_d1-02": ("8 paquetes: 4 de deditos y 4 de pandebonos",
                  "unos 66 deditos (29) y unos 52 pandebonos o pandeyucas (30): contar unidades por paquete",
                  None, None),
    "c-mxcl8ayuh7uw": ("2 paquetes", "3 kg", None, None),
    "c-mxckoewmv44x": ("50 unidades", "40 unidades", None, None),
    "c-mxckpvu6046b": ("2 tarros", "1 tarro", None, None),
    # Aseo
    "c-mxckuplq6i8d": ("22 rollos", "30 rollos (además de la dotación inicial de la finca)", None, None),
}

# Ajustes pedidos después de la revisión, ya aplicados: costilla de res
# (exito-costilla, versión 316) y líquido para vegetales (ara_d1-vegetales, versión 317).
CAMBIOS = {}
NUEVOS = []

# Líneas de las notas generales que se cambian (texto nuevo) o se borran (None).
# Se comparan sin importar mayúsculas ni espacios; el resto de la nota queda igual.
# Ya aplicado antes: se borró "Liquido limpiar vegetales" (versión 318).
LINEAS_NOTA_CAMBIAR = {
    "Confirmar si hay air fryer.":
        "Air fryer: sí hay una en la finca.",
    "Horario personal de servicio.":
        "Personal de servicio: de 8:00 a. m. a 5:00 p. m., con una hora de descanso para "
        "almorzar. El almuerzo del personal lo damos nosotros (los huéspedes).",
    "¿Cuántas neveras hay? De que capacidad?":
        "Neveras: hay dos de gran capacidad, un nevecón de dos puertas y una nevera grande "
        "de una puerta.",
    "Reconfirmar personal de servicio para el 1 de enero.":
        "El personal de servicio sí trabaja el 1 de enero.",
    "Preguntar si la finca da el papel higiénico.":
        "Papel higiénico: Terralago da la dotación inicial en todos los baños. Cuando se "
        "acabe, lo reponemos nosotros.",
    "Preguntar si hay hieleras aparte.":
        "Hielo: hay recipientes para guardar hielo, pero no hay máquina de hielo.",
    "Preguntar si se pueden descargar maletas antes de las 3pm.":
        "Maletas: se pueden dejar antes de las 3:00 p. m. sin problema.",
    "Preguntar si hay que llevar sabanas y toallas (incluidas de piscina).":
        "Sábanas y toallas: la finca da ropa de cama, toallas de baño y una toalla de "
        "piscina por huésped.",
}


def norm(s):
    return " ".join(str(s or "").lower().split())


def pedir(url, cuerpo=None):
    if cuerpo is None:
        req = urllib.request.Request(url + "?accion=todo")
    else:
        req = urllib.request.Request(url, data=json.dumps(cuerpo).encode("utf-8"),
                                     headers={"Content-Type": "text/plain;charset=utf-8"})
    with urllib.request.urlopen(req, timeout=60) as r:
        resp = json.loads(r.read().decode("utf-8"))
    if not resp.get("ok"):
        sys.exit("La hoja respondió con error: " + json.dumps(resp, ensure_ascii=False))
    return resp


def main():
    if len(sys.argv) != 3 or sys.argv[2] not in ("simular", "aplicar"):
        sys.exit(__doc__)
    url, modo = sys.argv[1], sys.argv[2]
    datos = pedir(url)["datos"]
    compras = {c["id"]: c for c in datos["Compras"]}
    ops, cambios_nombre = [], {}
    aplicar, saltar = [], []

    for cid, (q_viejo, q_nuevo, n_viejo, n_nuevo) in CAMBIOS.items():
        c = compras.get(cid)
        if not c:
            saltar.append((cid, "ya no existe en la hoja"))
            continue
        nombre = c["producto"]
        if c.get("comprado") is True:
            saltar.append((nombre, "ya está comprado"))
            continue
        fila = {"id": cid}
        if norm(c["cantidad"]) == norm(q_viejo):
            fila["cantidad"] = q_nuevo
        elif norm(c["cantidad"]) != norm(q_nuevo):
            saltar.append((nombre, f"alguien cambió la cantidad a mano ({c['cantidad']})"))
            continue
        if n_nuevo and norm(nombre) == norm(n_viejo):
            fila["producto"] = n_nuevo
            cambios_nombre[norm(n_viejo)] = n_nuevo
        if len(fila) == 1:
            saltar.append((nombre, "ya estaba aplicado"))
            continue
        ops.append({"tipo": "guardar", "tabla": "Compras", "fila": fila})
        aplicar.append((fila.get("producto", nombre), c["cantidad"], fila.get("cantidad", c["cantidad"])))

    existentes = {norm(c["producto"]) for c in datos["Compras"]}
    for n in NUEVOS:
        if n["id"] in compras or norm(n["producto"]) in existentes:
            saltar.append((n["producto"], "ya estaba en la lista"))
            continue
        ops.append({"tipo": "guardar", "tabla": "Compras", "fila": n})
        aplicar.append((n["producto"], "(nuevo)", n["cantidad"]))

    for nota in datos.get("Notas", []):
        if nota["id"] != "general":
            continue
        lineas = str(nota.get("valor") or "").split("\n")
        cambios = {norm(k): v for k, v in LINEAS_NOTA_CAMBIAR.items()}
        quedan, vistas = [], set()
        for l in lineas:
            k = norm(l)
            if k in cambios:
                vistas.add(k)
                aplicar.append(("Notas generales", l.strip(), cambios[k] or "(se borra la línea)"))
                if cambios[k]:
                    quedan.append(cambios[k])
            else:
                quedan.append(l)
        for k, v in LINEAS_NOTA_CAMBIAR.items():
            if norm(k) not in vistas:
                saltar.append(("Nota: " + k, "esa línea ya no está en la nota"))
        if quedan != lineas:
            ops.append({"tipo": "guardar", "tabla": "Notas",
                        "fila": {"id": "general", "valor": "\n".join(quedan).rstrip()}})

    # La tabla Ingredientes alimenta las sugerencias de la página: se mantiene coherente.
    nuevas_q = {}
    for cid, (q_viejo, q_nuevo, n_viejo, n_nuevo) in CAMBIOS.items():
        nuevas_q[norm(n_viejo or (compras.get(cid) or {}).get("producto", ""))] = (q_viejo, q_nuevo)
    for g in datos["Ingredientes"]:
        k = norm(g["producto"])
        fila = {"id": g["id"]}
        if k in nuevas_q and norm(g["cantidad"]) == norm(nuevas_q[k][0]):
            fila["cantidad"] = nuevas_q[k][1]
        if k in cambios_nombre:
            fila["producto"] = cambios_nombre[k]
        if len(fila) > 1:
            ops.append({"tipo": "guardar", "tabla": "Ingredientes", "fila": fila})

    print(f"\n=== {len(aplicar)} cambios en la lista de compras ===")
    for nombre, antes, despues in aplicar:
        print(f"  {nombre}\n      {antes}  ->  {despues}")
    if saltar:
        print(f"\n=== {len(saltar)} productos que no se tocan ===")
        for nombre, motivo in saltar:
            print(f"  {nombre}: {motivo}")

    if modo == "simular":
        print("\nSIMULACIÓN: no se cambió nada. Ejecuta de nuevo con modo 'aplicar' para guardar.")
        return
    if not ops:
        print("\nNo hay nada que aplicar.")
        return
    r = pedir(url, {"ops": ops})
    print(f"\nAPLICADO: {r['aplicadas']} filas guardadas en la Google Sheet (versión {r['version']}).")


if __name__ == "__main__":
    main()
