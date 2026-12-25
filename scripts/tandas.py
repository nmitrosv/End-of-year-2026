"""Partición de la lista de compras en dos tandas (respuestas del 25 de diciembre de 2026).

Tanda 1: se compra el 27 de diciembre para los menús del 27, 28, 29 y 30.
Tanda 2: se compra el 30 de diciembre para los menús del 31, 1, 2 y 3 de enero.

Reglas acordadas:
  - Lo seco, el aseo y lo que no ocupa nevera ni se daña va completo en la tanda 1.
  - Los productos que no aparecen en ningún plato del menú van completos en la tanda 1.
  - Lo fresco se reparte según los platos de cada mitad; las dos partes suman la
    cantidad total del producto.

id: (cantidad tanda 1, cantidad tanda 2). Cadena vacía = no se compra en esa tanda.
"""

# Cantidades totales cuyo texto decía "mitad el 27, mitad el 30" o "en dos compras":
# ahora eso lo dicen las tandas. El número total no cambia.
# id: (cantidad_actual, cantidad_sin_la_nota)
TOTALES_LIMPIAR = {
    "mercar-08": ("30 kg (mitad el 27, mitad el 30)", "30 kg"),
    "mercar-09": ("40 kg surtida (mitad el 27, mitad el 30)", "40 kg surtida"),
    "mercar-10": ("20 papelillo (comprar un día antes de cada uso)", "20 papelillo"),
    "mercar-11": ("8 kg (en dos compras)", "8 kg"),
    "exito-02": ("9 kg (mitad el 27, mitad el 30)", "9 kg"),
    "exito-21": ("35 paquetes de 5 (unas 175 arepas): mitad el 27, mitad el 30",
                 "35 paquetes de 5 (unas 175 arepas)"),
    "otro-hielo": ("unos 40 kg en toda la estadía, en 3 o 4 compras (más para la noche del 31)",
                   "unos 40 kg en toda la estadía"),
}

TANDAS = {
    # ---------- Frutas y verduras (Mercar) ----------
    "mercar-01": ("4 kg (unos 13: patacones del 27 y sancocho)", "4 kg (unos 12: patacones del 31)"),
    "mercar-02": ("3 kg (unos 7, pintones: bandeja del 30)", "2,5 kg (unos 7: parrillada del 2)"),
    "mercar-03": ("3,5 kg (sancocho del 28)", "3,5 kg (ensalada de papa del 31)"),
    "mercar-04": ("", "4 kg (parrillada del 2)"),
    "mercar-05": ("4 kg (sancocho del 28)", ""),
    "mercar-06": ("8 (sancocho del 28)", "14 (parrillada del 2)"),
    "mercar-07": ("700 g (huevos con maíz del 29)", "1,8 kg (mazorcada del 2)"),
    "mercar-08": ("12 kg (3 desayunos)", "18 kg (4 desayunos)"),
    "mercar-09": ("17 kg surtida (3 desayunos, fruta con queso del 28, fruta de la cena del 30)",
                  "23 kg surtida (4 desayunos, salpicón del 1, jugo del 31, mango y manzana de las ensaladas)"),
    "mercar-10": ("11 (3 maduros para el 28, el resto pintones para el 29 y el 30)",
                  "9 (2 maduros para el 31, el resto pintones para el 1 y el 2)"),
    "mercar-11": ("4 kg", "4 kg"),
    "mercar-12": ("2 kg de cabezona y 1 kg de larga", "2 kg de cabezona y 1 kg de larga"),
    "mercar-13": ("4,5 kg (verduras al vapor del 27, ensalada de la bandeja, sopa del 30)",
                  "1,5 kg (arroz con pollo del 1)"),
    "mercar-14": ("500 g + 2 atados (hamburguesas, hierbas para sancocho y tacos)",
                  "4,5 kg + 2 atados (ensaladas del 31 y del 1)"),
    "mercar-15": ("2 kg", "2 kg"),
    "mercar-16": ("", "2,5 kg (≈ 240 uvas, 12 por persona)"),
    "mercar-17": ("400 g (unas 8 cabezas)", ""),
    "c-mxcgzklekh5w": ("2 tarros", ""),
    "c-mxch1uwyof9r": ("1,5 kg (cena del 27)", ""),
    "c-mxch48lzqe5d": ("1 kg (cena del 27)", ""),
    "c-mxcjvwy1zapt": ("2 atados (sancocho y sopa)", ""),
    "c-mxcjwzgek2oz": ("4 (ensalada de la bandeja y sopa)", "2 (arroz con pollo)"),
    "c-mxck3jvg11pn": ("1 raíz", ""),
    "c-mxclds5l8nmv": ("2 bandejas", ""),
    # ---------- Lácteos, huevos y panadería ----------
    "exito-01": ("6 cubetas de 30 (lo que sobre pasa a la segunda mitad)", "5 cubetas de 30"),
    "exito-02": ("4,5 kg", "4,5 kg"),
    "exito-03": ("9 litros", "11 litros (incluye la natilla del 31)"),
    "exito-04": ("500 g", "500 g"),
    "exito-09": ("3 paquetes", "5 paquetes"),
    "exito-21": ("16 paquetes de 5 (unas 80 arepas)", "19 paquetes de 5 (unas 95 arepas)"),
    "exito-23": ("", "4 paquetes (25 panes)"),
    "exito-27": ("", "1 kg (desayuno del 2)"),
    "exito-28": ("5 paquetes de 12 (tacos del 29)", ""),
    "exito-29": ("2 frascos de 400 g (tacos del 29)", ""),
    "c-mxcl42vvwxxr": ("24 unidades (hamburguesas del 28)", ""),
    # ---------- Carnes ----------
    "exito-22": ("", "25 unidades (perros del 1)"),
    "exito-30": ("10 kg (sancocho del 28 y sopa del 30)", ""),
    "exito-31": ("3,5 kg (cena del 27)", ""),
    "exito-32": ("3,5 kg (bandeja del 30)", ""),
    "exito-33": ("4 kg (bandeja del 30)", ""),
    "exito-34": ("", "5,5 kg (unos 26 filetes de 200 g)"),
    "exito-35": ("", "6 kg (parrillada y mazorcada del 2)"),
    "exito-36": ("26 unidades (bandeja del 30)", "22 unidades (parrillada del 2)"),
    "exito-37": ("", "1,5 kg (parrillada del 2)"),
    "exito-costilla": ("2 kg (sancocho del 28)", ""),
    "c-mxckyod3o1qe": ("3,5 kg (tacos del 29)", "3,5 kg (arroz con pollo del 1)"),
    "c-mxcl2dmxhm1c": ("24 unidades (hamburguesas del 28)", ""),
    "c-mxclb77v7eaf": ("", "4,5 kg (cena del 31)"),
    "c-mxcdag10sdoe": ("2 paquetes", ""),
    # ---------- Listos y congelados ----------
    "ara_d1-01": ("unas 45 empanadas (snack del 27): contar unidades por paquete",
                  "unas 66 mini (snack del 31): contar unidades por paquete"),
    "ara_d1-02": ("unos 66 deditos (29) y unos 52 pandebonos o pandeyucas (30): contar unidades por paquete", ""),
    "c-mxcl8ayuh7uw": ("3 kg (hamburguesas del 28)", ""),
    "c-mxckoewmv44x": ("", "40 unidades (cena del 31)"),
    # ---------- Hielo: se derrite, va en varias compras ----------
    "otro-hielo": ("unos 18 kg, en 2 compras (27 y 29)", "unos 22 kg, en 2 compras (30 y 31, más para la noche del 31)"),
}

# Secos, aseo, lo que no se daña y lo que no tiene plato en el menú: completo en la tanda 1.
COMPLETO_T1 = [
    "exito-05", "exito-06", "exito-10", "exito-11", "exito-12", "exito-13", "exito-14",
    "exito-15", "exito-16", "exito-17", "exito-18", "exito-19", "exito-20", "exito-24",
    "exito-25", "exito-26", "exito-sin-alcohol", "ara_d1-03", "ara_d1-04", "ara_d1-05",
    "ara_d1-06", "ara_d1-07", "ara_d1-08", "ara_d1-09", "ara_d1-vegetales",
    "c-mxcdevmmmga8", "c-mxcj2vpb5cmk", "c-mxck4hp5i88h", "c-mxckkpowugly",
    "c-mxckmp3z3kys", "c-mxckmymj9331", "c-mxckpaytdj5a", "c-mxckpvu6046b",
    "c-mxckqpfsd5n0", "c-mxckqyta8tg0", "c-mxckrkin55xa", "c-mxcks12ourv0",
    "c-mxckuplq6i8d", "c-mxclcqqgbhov", "c-mxcld3wlko2c", "c-mxclf39v03sl",
    "c-mxclj1id0q8m", "c-mxclmxgyieo1", "c-mxclx857is8u",
]

# Total con el que se calculó cada partición. Si en la hoja hay otro total, alguien lo
# cambió: ese producto no se carga y hay que volver a repartirlo.
TOTALES_BASE = {
    "mercar-01": "8 kg (unos 25 plátanos)",
    "mercar-02": "5,5 kg (unos 14 plátanos grandes)",
    "mercar-03": "7 kg",
    "mercar-04": "4 kg",
    "mercar-05": "4 kg",
    "mercar-06": "22 unidades",
    "mercar-07": "2,5 kg",
    "mercar-08": "30 kg (mitad el 27, mitad el 30)",
    "mercar-09": "40 kg surtida (mitad el 27, mitad el 30)",
    "mercar-10": "20 papelillo (comprar un día antes de cada uso)",
    "mercar-11": "8 kg (en dos compras)",
    "mercar-12": "4 kg de cabezona y 2 kg de larga",
    "mercar-13": "6 kg surtidas",
    "mercar-14": "5 kg + 4 atados",
    "mercar-15": "4 kg",
    "mercar-16": "2,5 kg (≈ 240 uvas, 12 por persona)",
    "mercar-17": "400 g (unas 8 cabezas)",
    "c-mxcgzklekh5w": "2 tarros",
    "c-mxch1uwyof9r": "1,5 kg",
    "c-mxch48lzqe5d": "1 kg (una cabeza grande)",
    "c-mxcjvwy1zapt": "2 atado",
    "c-mxcjwzgek2oz": "6 unidades",
    "c-mxck3jvg11pn": "1 raiz",
    "c-mxclds5l8nmv": "2 bandejas",
    "exito-01": "11 cubetas de 30",
    "exito-02": "9 kg (mitad el 27, mitad el 30)",
    "exito-03": "20 litros",
    "exito-04": "1 kg",
    "exito-09": "8 paquetes",
    "exito-21": "35 paquetes de 5 (unas 175 arepas): mitad el 27, mitad el 30",
    "exito-23": "4 paquetes (25 panes, uno por salchicha)",
    "exito-27": "1 kg",
    "exito-28": "5 paquetes de 12 unidades",
    "exito-29": "2 frascos de 400 g",
    "c-mxcl42vvwxxr": "24 unidades",
    "exito-22": "25 unidades",
    "exito-30": "10 kg",
    "exito-31": "3,5 kg",
    "exito-32": "3,5 kg",
    "exito-33": "4 kg",
    "exito-34": "5,5 kg (unos 26 filetes de 200 g)",
    "exito-35": "6 kg",
    "exito-36": "48 unidades (26 bandeja y 22 parrillada)",
    "exito-37": "1,5 kg",
    "exito-costilla": "2 kg",
    "c-mxckyod3o1qe": "7 kg",
    "c-mxcl2dmxhm1c": "24 unidades",
    "c-mxclb77v7eaf": "4,5 kg",
    "c-mxcdag10sdoe": "2 paquetes",
    "ara_d1-01": "unas 45 empanadas (27) y unas 66 mini (31): contar unidades por paquete",
    "ara_d1-02": "unos 66 deditos (29) y unos 52 pandebonos o pandeyucas (30): contar unidades por paquete",
    "c-mxcl8ayuh7uw": "3 kg",
    "c-mxckoewmv44x": "40 unidades",
    "otro-hielo": "unos 40 kg en toda la estadía, en 3 o 4 compras (más para la noche del 31)",
}
