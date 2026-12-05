"""Convierte un JSON con las pestañas de la base de datos en data/quindio.xlsx.

Uso:
  python scripts/json_a_excel.py entrada.json data/quindio.xlsx

La entrada puede ser el JSON de la app (data/db.json) o la respuesta del
Apps Script (`?accion=todo`), que trae las pestañas dentro de `datos`.
"""
import json
import sys
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill

sys.path.insert(0, str(Path(__file__).parent))
from esquema import ANCHOS, BOOLEANAS, NUMERICAS, PESTANAS  # noqa: E402


def a_bool(v):
    if isinstance(v, bool):
        return v
    return str(v).strip().lower() in ("true", "verdadero", "1", "si", "sí", "x")


def construir(datos, destino):
    wb = Workbook()
    wb.remove(wb.active)
    encabezado = Font(bold=True, color="FFFFFF")
    relleno = PatternFill("solid", fgColor="1E4634")
    for nombre, columnas in PESTANAS.items():
        ws = wb.create_sheet(nombre)
        ws.append(columnas)
        for celda in ws[1]:
            celda.font = encabezado
            celda.fill = relleno
        for fila in datos.get(nombre, []):
            valores = []
            for col in columnas:
                v = fila.get(col, "")
                if col in BOOLEANAS:
                    v = a_bool(v)
                elif col in NUMERICAS and v not in ("", None):
                    v = int(float(v))
                elif v is None:
                    v = ""
                valores.append(v)
            ws.append(valores)
        for i, col in enumerate(columnas):
            letra = ws.cell(row=1, column=i + 1).column_letter
            ws.column_dimensions[letra].width = ANCHOS.get(col, 16)
        for fila in ws.iter_rows(min_row=2):
            for celda in fila:
                celda.alignment = Alignment(vertical="top", wrap_text=True)
        ws.freeze_panes = "B2"
        ws.auto_filter.ref = ws.dimensions
    wb.save(destino)


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    datos = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    if "datos" in datos:
        datos = datos["datos"]
    faltan = [p for p in PESTANAS if p not in datos]
    if faltan:
        sys.exit("Faltan pestañas en el JSON: " + ", ".join(faltan))
    construir(datos, sys.argv[2])
    print("Excel escrito en", sys.argv[2])


if __name__ == "__main__":
    main()
