# Año nuevo en el Quindío

Menú día a día y lista de compras compartida del viaje a la finca en Armenia
(27 de diciembre de 2026 al 3 de enero de 2027).

## Enlaces

| Qué | Enlace |
| --- | --- |
| Página publicada (GitHub Pages) | https://nmitrosv.github.io/End-of-year-2026/ |
| Vista inmediata desde la rama, sin configurar nada | https://raw.githack.com/nmitrosv/End-of-year-2026/HEAD/index.html |

GitHub Pages se activa una sola vez: **Settings > Pages > Build and deployment > Source: GitHub Actions**.
Después de eso, cada push publica la página sola (workflow `Publicar en GitHub Pages`).

## La base de datos

Toda la información vive en 7 tablas, con los mismos nombres de pestañas y columnas en todas partes:

| Pestaña | Para qué |
| --- | --- |
| `Dias` | Los 8 días del viaje y su nota (llegada, salida, fin de año) |
| `Menu` | Un plato por fila: día, comida, personas, si se come por fuera |
| `Compras` | Un producto por fila: supermercado, cantidad total y lo que se compra en cada **tanda** (`tanda1` el 27 de diciembre, `tanda2` el 30), con su casilla de comprado, quién lo compró y cuándo (`comprado`, `comprado_por`, `actualizado` para la tanda 1; las mismas con `2` para la tanda 2) |
| `Supermercados` | Dirección, horario, recomendación y equipo responsable |
| `Personas` | Los nombres para repartir las compras |
| `Ingredientes` | Qué palabras de un plato piden qué producto (para sugerir ajustes a la lista) |
| `Notas` | Las notas del viaje |

La página funciona en dos modos, según `js/config.js`:

1. **Modo Excel** (`API_URL` vacío). Lee `data/db.json`, que se genera desde
   **`data/quindio.xlsx`**. Lo que cada quien marca queda en su propio navegador.
   Sirve para ver la página ya mismo, pero **no comparte** las compras entre teléfonos.
2. **Modo en vivo** (`API_URL` lleno). Lee y escribe en una **Google Sheet** del grupo
   con exactamente las mismas pestañas. Cuando alguien marca un producto, se guarda en
   la hoja en menos de un segundo y los demás lo ven en unos 10 segundos, sin recargar.
   Sin señal, los cambios esperan en el teléfono y se envían solos al volver la conexión.

Además, el workflow `Respaldar la Google Sheet en el Excel del repo` copia la hoja a
`data/quindio.xlsx` cada 3 horas, así que el Excel del repositorio también queda al día.

### Conectar la base de datos en vivo (unos 5 minutos)

1. Crea una hoja nueva en https://sheets.new (con la cuenta de Google del grupo).
2. En la hoja: **Extensiones > Apps Script**. Borra lo que haya y pega el contenido de
   [`apps-script/Code.gs`](apps-script/Code.gs). Guarda.
3. En el editor de Apps Script elige la función **`instalar`** y pulsa **Ejecutar**.
   Acepta los permisos. Esto crea las 7 pestañas y las llena con los datos del Excel del repositorio.
   (También puedes subir `data/quindio.xlsx` a Google Drive y abrirlo como hoja de Google:
   las pestañas ya vienen listas.)
4. **Implementar > Nueva implementación > Tipo: Aplicación web**.
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier usuario**

   Copia la URL que termina en `/exec`.
5. Pega esa URL en `js/config.js`, en `API_URL` (y si quieres, el enlace de la hoja en `HOJA_URL`).
   Haz commit y push.
6. Opcional, para el respaldo automático: en GitHub, **Settings > Secrets and variables >
   Actions > Variables > New repository variable**, nombre `API_URL`, valor la misma URL.

El indicador junto a las pestañas muestra el estado: **En vivo**, **Guardando…**,
**Sin conexión** (con los cambios pendientes) o **Solo aquí** (modo Excel).

> La URL `/exec` no es pública en ningún listado, pero quien tenga el enlace de la página
> puede editar los datos, igual que en la versión anterior. No pongas información sensible.

### Actualizar el Apps Script cuando cambia `Code.gs`

La URL `/exec` no cambia; solo hay que pegar el código nuevo y publicar una versión nueva.

1. Abre la Google Sheet > **Extensiones > Apps Script** (en el celular, abre la hoja en el
   navegador en modo "versión para computador").
2. Selecciona todo el código del editor, bórralo y pega el contenido actual de
   [`apps-script/Code.gs`](apps-script/Code.gs). Guarda (ícono del disquete).
3. **Implementar > Gestionar implementaciones** > lápiz (Editar) > en **Versión** elige
   **Nueva versión** > **Implementar**.

Las columnas nuevas se crean solas en la pestaña la primera vez que se guarda algo.

### Editar los datos a mano

- **En modo en vivo:** edita directamente la Google Sheet. La página toma los cambios
  en la siguiente sincronización.
- **En modo Excel:** edita `data/quindio.xlsx`, y luego regenera el JSON:

  ```bash
  pip install openpyxl
  python scripts/excel_a_json.py data/quindio.xlsx data/db.json
  ```

  (Al publicar en Pages, el workflow lo regenera solo.)

Respeta los encabezados de la fila 1 y la columna `id` de cada pestaña. Las columnas
`comprado`, `comprado2` y `restaurante` son VERDADERO/FALSO; `responsables` es una lista separada por comas.

## Estructura

```
index.html               Página
css/estilos.css          Estilos (claro y oscuro)
js/config.js             Modo: Excel o Google Sheet
js/app.js                Lógica: render, sincronización, sugerencias
data/quindio.xlsx        Base de datos en Excel (fuente de verdad del modo Excel)
data/db.json             Lo que lee la página, generado desde el Excel
apps-script/Code.gs      API de la Google Sheet
scripts/                 Conversión Excel <-> JSON
.github/workflows/       Publicación en Pages y respaldo de la hoja
AUDITORIA.md             Revisión de la versión anterior y qué cambió
```

Para probar en tu computador: `python -m http.server` en la carpeta y abre http://localhost:8000.
