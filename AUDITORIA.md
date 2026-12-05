# Auditoría de la versión anterior

Archivo revisado: `ano-nuevo-en-el-quindio-html-dinamico.html` (385 KB, un solo archivo).

## Hallazgos

### Datos y colaboración (el problema principal)

| # | Hallazgo | Impacto |
| --- | --- | --- |
| 1 | Todo se guardaba en `localStorage`: cada teléfono tenía su propia lista. | Dos personas en el supermercado no veían lo que la otra ya había comprado. Se podía comprar doble. |
| 2 | La única forma de compartir era exportar e importar un JSON a mano. | Nadie lo hace en medio de una compra; los datos se desincronizan. |
| 3 | No se registraba quién compró algo ni cuándo. | Imposible saber a quién preguntar. |
| 4 | Los datos (menú, compras, personas, mapa de ingredientes) estaban escritos dentro del código. | Cambiar una cantidad exigía editar JavaScript. |
| 5 | Las propuestas de "actualizar la lista según el menú" se guardaban como una cola de diferencias. | Se acumulaban propuestas viejas o duplicadas, y la propuesta "ajustar cantidad" deshacía las cantidades corregidas a mano. Había lógica redundante (`menuChanged` se calculaba dos veces seguidas). |

### Código

| # | Hallazgo | Impacto |
| --- | --- | --- |
| 6 | 280 KB de los 385 KB eran la foto de portada en base64 dentro del HTML. | La página no mostraba nada hasta descargar todo; la foto no se podía guardar en caché. |
| 7 | Cada clic en una casilla reconstruía toda la vista de compras y volvía a conectar cada botón. | Parpadeo, pérdida del foco del teclado y de la posición en móviles lentos. |
| 8 | El "scroll-spy" de días reconstruía el calendario completo en cada desplazamiento. | Trabajo innecesario mientras se hace scroll. |
| 9 | La búsqueda de ingredientes era por subcadena (`"uvas"` también coincide con `"nuevas"`). | Sugerencias erróneas posibles. |
| 10 | Las personas se identificaban solo por el nombre, sin evitar duplicados con distinta mayúscula. | Responsables repetidos. |
| 11 | Las cifras de la portada (23, 21, 27) estaban fijas en el HTML. | Quedaban mal al marcar comidas por fuera o agregar platos. |

### Interfaz y accesibilidad

| # | Hallazgo | Impacto |
| --- | --- | --- |
| 12 | Eliminar un plato, un producto o una persona era inmediato, sin confirmación ni "deshacer". | Pérdida de datos por un toque accidental. |
| 13 | La ventana de ajustes no atrapaba el foco ni se cerraba con Escape; al cerrarla el foco se perdía. | Difícil de usar con teclado o lector de pantalla. |
| 14 | Las pestañas eran botones `aria-pressed`, no un `tablist`. | Los lectores de pantalla no las anunciaban como pestañas. |
| 15 | Formularios de edición en línea dentro de la lista. | La lista "saltaba" al abrir o cerrar un formulario. |
| 16 | No había forma de ver solo lo pendiente ni solo lo que le toca a uno. | En el supermercado había que recorrer los 65 productos. |
| 17 | El calendario repetía la misma función que la fila de días. | Ocupaba media pantalla sin aportar. |
| 18 | En modo oscuro, las casillas usaban un verde fijo de bajo contraste. | Difícil ver si algo estaba marcado. |

### Datos a revisar

- En `Personas` aparece **"Caldo Maggie"**, que parece un error de digitación o una broma. Lo dejé tal cual; se puede quitar desde la pestaña Compras > Personas o en el Excel.

## Qué cambió en la nueva versión

- **Base de datos compartida**: Google Sheet con 7 pestañas, leída y escrita por la página mediante un Apps Script. Cada cambio toca solo la fila afectada, con bloqueo, así que dos personas marcando a la vez no se pisan. Sincronización cada 10 s, cola de cambios sin conexión con reintentos.
- **Excel en el repositorio** (`data/quindio.xlsx`) con las mismas pestañas: es la fuente del modo sin conexión compartida, la semilla de la Google Sheet y su respaldo automático cada 3 horas.
- **Compras pensadas para el supermercado**: filtros Todo / Pendientes / Lo mío, "¿Quién eres?" para registrar *Comprado por Lorena · hoy 10:32 a. m.*, responsables por supermercado con opción de asignar por producto, mover un producto a otro supermercado.
- **Sugerencias menú → lista calculadas en vivo**: compara el menú actual con la lista cada vez, sin colas guardadas. Propone agregar lo que falta y quitar lo que ya ningún plato usa; nunca toca lo comprado ni las cantidades que alguien corrigió.
- **Edición en ventanas (`<dialog>` nativo)**: foco atrapado, Escape para cerrar, vuelta del foco al botón de origen.
- **Deshacer** en marcar comprado, eliminar plato, eliminar producto y quitar persona.
- **Rendimiento**: foto como archivo aparte (186 KB, con caché), detalles largos recortados con "Ver más", scroll-spy que solo cambia atributos.
- **Cifras calculadas** de los datos y cuenta regresiva al viaje ("Faltan 22 días", luego "Día 3 de 8").
- **Accesibilidad**: `tablist` con flechas del teclado, búsqueda navegable con flechas, contraste revisado en modo oscuro, enlace para saltar al contenido.
