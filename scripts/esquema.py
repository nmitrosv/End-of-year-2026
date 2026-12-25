"""Esquema único de la base de datos (Excel / Google Sheet).

Cada pestaña es una tabla con encabezados en la fila 1 y una columna `id`.
La app web, el Apps Script y estos scripts usan exactamente estos nombres.
"""

PESTANAS = {
    "Dias": ["id", "etiqueta", "corto", "nota"],
    "Menu": ["id", "dia", "comida", "personas", "restaurante", "plato", "detalle"],
    "Compras": ["id", "super", "categoria", "producto", "cantidad", "comprado",
                "responsables", "comprado_por", "actualizado",
                "tanda1", "tanda2", "comprado2", "comprado_por2", "actualizado2"],
    "Supermercados": ["id", "nombre", "corto", "rol", "direccion", "distancia",
                      "horario", "recomendacion", "mapa", "responsables"],
    "Personas": ["id", "nombre"],
    "Ingredientes": ["id", "palabras", "producto", "cantidad", "super", "categoria"],
    "Notas": ["id", "valor"],
}

BOOLEANAS = {"restaurante", "comprado", "comprado2"}
NUMERICAS = {"personas"}

ANCHOS = {
    "id": 14, "etiqueta": 26, "corto": 10, "nota": 34, "dia": 12, "comida": 11,
    "personas": 10, "restaurante": 12, "plato": 48, "detalle": 80, "super": 11,
    "categoria": 18, "producto": 56, "cantidad": 26, "comprado": 11,
    "responsables": 40, "comprado_por": 22, "actualizado": 20,
    "tanda1": 40, "tanda2": 40, "comprado2": 11, "comprado_por2": 22, "actualizado2": 20, "nombre": 30,
    "rol": 36, "direccion": 50, "distancia": 50, "horario": 40,
    "recomendacion": 80, "mapa": 50, "palabras": 30, "valor": 80,
}
