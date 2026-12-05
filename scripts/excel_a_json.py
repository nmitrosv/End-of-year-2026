"""Lee data/quindio.xlsx y escribe data/db.json, que es lo que carga la página
cuando no hay Google Sheet conectada (modo Excel del repositorio).

Uso:
  python scripts/excel_a_json.py data/quindio.xlsx data/db.json
"""
import json
import sys
from pathlib import Path

from openpyxl import load_workbook

sys.path.insert(0, str(Path(__file__).parent))
from esquema import BOOLEANAS, NUMERICAS, PESTANAS  # noqa: E402


def leer(origen):
    wb = load_workbook(origen, data_only=True)
    datos = {}
    for nombre, columnas in PESTANAS.items():
        if nombre not in wb.sheetnames:
            sys.exit(f"El Excel no tiene la pestaña '{nombre}'")
        filas = list(wb[nombre].iter_rows(values_only=True))
        cabecera = [str(c).strip() if c is not None else "" for c in filas[0]]
        faltan = [c for c in columnas if c not in cabecera]
        if faltan:
            sys.exit(f"A la pestaña '{nombre}' le faltan columnas: {', '.join(faltan)}")
        tabla = []
        for fila in filas[1:]:
            registro = dict(zip(cabecera, fila))
            if not registro.get("id"):
                continue
            limpio = {}
            for col in columnas:
                v = registro.get(col)
                if col in BOOLEANAS:
                    v = v is True or str(v).strip().lower() in ("true", "verdadero", "1", "si", "sí", "x")
                elif col in NUMERICAS:
                    v = int(v) if v not in (None, "") else 0
                else:
                    v = "" if v is None else str(v)
                limpio[col] = v
            tabla.append(limpio)
        datos[nombre] = tabla
    return datos


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    datos = leer(sys.argv[1])
    Path(sys.argv[2]).write_text(json.dumps(datos, ensure_ascii=False, indent=1), encoding="utf-8")
    print("JSON escrito en", sys.argv[2], {k: len(v) for k, v in datos.items()})


if __name__ == "__main__":
    main()
