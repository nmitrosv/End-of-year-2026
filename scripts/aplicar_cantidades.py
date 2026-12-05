"""Aplica a la Google Sheet las cantidades propuestas en AUDITORIA-CANTIDADES.md.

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

# id: (cantidad_original, cantidad_nueva, nombre_original, nombre_nuevo o None)
CAMBIOS = {
    # Se compra de más
    "mercar-01": ("12 kg", "10 kg", None, None),
    "mercar-02": ("8 kg", "7 kg", None, None),
    "mercar-03": ("20 kg", "13 kg", None, None),
    "mercar-07": ("3 kg", "2,5 kg", None, None),
    "mercar-12": ("6 kg de cada una", "4 kg de cabezona y 2 kg de larga", None, None),
    "mercar-13": ("10 kg surtidas", "6 kg surtidas",
                  "Zanahoria, habichuela, arveja y verduras para sopas y cremas",
                  "Zanahoria, habichuela, arveja y verduras para sopas"),
    "mercar-15": ("5 kg", "3,5 kg", None, None),
    "mercar-17": ("1 kg", "400 g (unas 8 cabezas)", None, None),
    "exito-06": ("5 kg", "3 kg", None, None),
    "exito-07": ("2 kg", "1,5 kg", None, None),
    "exito-13": ("3 kg", "1,5 kg", None, None),
    "exito-17": ("6 botellas", "4 botellas (brindis de 20 adultos)", None, None),
    "exito-25": ("1 frasco de 400 g", "1 frasco de 200 g", None, None),
    "exito-27": ("1,5 kg", "1 kg", None, None),
    "olimpica-01": ("14 kg", "10 kg",
                    "Pollo entero / presas (sancocho, sudados, sopas)",
                    "Pollo entero / presas (sancocho y sopa de lentejas)"),
    "olimpica-02": ("12 kg", "9 kg", None, None),
    "olimpica-04": ("6 kg", "3 kg",
                    "Carne molida (bandeja paisa y empanadas)",
                    "Carne molida (bandeja paisa)"),
    "olimpica-06": ("8 kg", "5 kg",
                    "Carne para sudar y asar (sobrebarriga o muchacho)",
                    "Carne para sudar (sobrebarriga o muchacho)"),
    "olimpica-07": ("5,5 kg", "5 kg", None, None),
    "olimpica-10": ("2 kg", "1,5 kg", None, None),
    "ara_d1-04": ("4 paquetes grandes", "2 paquetes grandes", None, None),
    # Probablemente falta
    "mercar-08": ("25 kg", "30 kg (mitad el 27, mitad el 30)", None, None),
    "mercar-09": ("20 kg surtida", "30 kg surtida (mitad el 27, mitad el 30)", None, None),
    "exito-02": ("6 kg", "8 kg (mitad el 27, mitad el 30)", None, None),
    "exito-03": ("12 litros", "16 litros", None, None),
    "exito-23": ("3 paquetes", "4 paquetes (25 panes, uno por salchicha)", None, None),
    "exito-24": ("1 botella de 500 ml", "1 kg (perros y mazorcada)", None, None),
    "exito-26": ("1 frasco de 500 g", "1 kg (perros y mazorcada)", None, None),
    "ara_d1-01": ("4 paquetes", "unas 46 empanadas (27) + unas 70 mini (31): contar unidades por paquete", None, None),
    "ara_d1-02": ("4 paquetes", "8 paquetes: 4 de deditos y 4 de pandebonos", None, None),
}

NUEVOS = [
    {"id": "exito-sin-alcohol", "super": "exito", "categoria": "Bebidas",
     "producto": "Sidra sin alcohol o jugo de uva espumoso (brindis del niño)",
     "cantidad": "1 botella", "comprado": False, "responsables": "",
     "comprado_por": "", "actualizado": ""},
]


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
