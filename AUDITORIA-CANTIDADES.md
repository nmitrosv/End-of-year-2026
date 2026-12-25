# Auditoría de cantidades de la lista de compras

**Segunda revisión: 21 de diciembre de 2026.** Revisión de los 95 productos de la lista
contra los 27 platos del menú, con el número de personas que tiene hoy cada comida.
Solo se cambiaron cantidades: no se agregó, quitó ni renombró ningún producto.
(La primera revisión, del 5 de diciembre, está en el historial del repositorio.)

## Supuestos

- **Personas por comida** (tal como están en el menú; incluyen a las 2 señoras de servicio
  en desayuno, almuerzo y snack, todos los días):

  | Día | Desayuno | Almuerzo | Snack | Cena |
  | --- | --- | --- | --- | --- |
  | 27 dic | | | 18 | 16 |
  | 28 dic | 18 | 22 | 22 | 20 |
  | 29 dic | 22 | restaurante | 22 | 20 |
  | 30 dic | 22 | 26 | 26 | 24 |
  | 31 dic | 26 | 26 | 22 | 20 |
  | 1 ene | 22 | 22 | 22 | 20 |
  | 2 ene | 22 | 22 | 22 | 20 |
  | 3 ene | 22 | | | |

  En total: 154 desayunos, 118 almuerzos cocinados, 154 snacks y 140 cenas.
- **Hay un niño** que come como un adulto pero no toma alcohol.
- **El almuerzo del 29 es en restaurante**: el sudado ya no suma yuca, papa ni carne.
- **Porciones por persona (crudo):** carnes 200 g (regla de las notas), pollo con hueso
  unos 300 g cuando es el plato fuerte, arroz 80 g, papa 150 a 200 g, fríjol seco 90 g,
  filete de pescado 200 g, un plátano maduro grande para 4 personas (regla de las notas),
  un aguacate papelillo grande para 5 personas.
- **Arepas:** no todo el mundo come arepa en cada comida. Se calculó 60 % en los desayunos
  (también hay pan) y 75 % en sopa, bandeja y parrillada. Paquetes de 5.
- Las compras de la cena y el snack del 27 (que se hacen en Manizales) siguen contadas en
  la lista.

## 1. Se compraba de más (baja)

| Producto | Antes | Ahora | Cálculo |
| --- | --- | --- | --- |
| Papa pastusa | 13 kg | **7 kg** | Sancocho del 28 (22 × 160 g = 3,5 kg) y ensalada de papa del 31 (20 × 150 g = 3 kg). La sopa del 30 es sin papa, el sudado es en restaurante y la parrillada usa criolla. |
| Papa criolla | 6 kg | **4 kg** | Solo la parrillada del 2 (22 × 180 g). Ningún snack del menú lleva papa criolla. |
| Yuca | 8 kg | **4 kg** | Solo el sancocho (22 × 180 g, con cáscara). El sudado es en restaurante. |
| Mazorca tierna | 25 | **22** | Sancocho (8 mazorcas en trozos) y parrillada (media o una por persona: 14). |
| Tomate chonto | 10 kg | **8 kg** | Pericos ×2 (2 kg), hogao (0,7), hamburguesas (0,8), tacos (0,8), ensalada campesina (1,3), guisos de sancocho, fríjoles, arroz con pollo y sopa (2 kg), guacamoles (0,5). |
| Lechuga, pepino y hierbas | 6 kg + 4 atados | **5 kg + 4 atados** | Ensalada de la tilapia (1,6 kg), ensalada de verdes del 31 (1,5 kg), ensalada campesina (1,1 kg), hamburguesas (0,3 kg). |
| Limones | 7 kg | **4 kg** | Limonada del 27 (1,2 kg), tilapia, cebolla encurtida, 4 guacamoles, aderezos y para servir con sopas. |
| Uvas del brindis | 3 kg | **2,5 kg** | 20 personas en la cena × 12 uvas = 240 uvas (el niño también). |
| Brócoli | 2 kg | **1,5 kg** | Solo los vegetales al vapor del 27 (16 personas). |
| Coliflor | 2 kg | **1 kg** | Igual: una cabeza grande alcanza para 16. |
| Pimentón | 8 | **6** | Ensalada de la bandeja (3), arroz con pollo (2), sopa (1). |
| Huevos | 12 cubetas | **11 cubetas** (330) | 2 por persona en 6 desayunos y 1,5 en el calentado (unos 295), 26 para la bandeja y unos 10 de cocina. |
| Arroz blanco | 15 kg | **13 kg** | Cena del 27 (1,3), sancocho (1,8), bandeja (2,1), calentado (1), tilapia (2,1), arroz árabe (1,6), arroz con pollo (2,2): 12,1 kg más margen. |
| Fríjol cargamanto | 4 kg | **3,5 kg** | Bandeja (26 × 90 g = 2,3 kg) y calentado del 31 (26 × 50 g = 1,3 kg). |
| Filete de pechuga (plancha) | 4 kg | **3,5 kg** | Cena del 27 para 16 × 200 g = 3,2 kg. |
| Carne molida | 4 kg | **3,5 kg** | Bandeja para 26 × 135 g. La bandeja ya lleva chicharrón, chorizo y huevo, así que no aplica la regla de 200 g para esta carne sola. |
| Filetes de tilapia | 6 kg | **5,5 kg** | 26 × 200 g = 5,2 kg. |
| Lomo de cerdo | 6 unidades | **4,5 kg** | Cena del 31 para 20 × 200 g = 4 kg, más margen por ser la cena especial. Se pasa a kilos porque el tamaño de "una unidad" cambia mucho. |
| Empanadas congeladas | 46 + 70 mini | **45 + 66 mini** | 18 × 2,5 el 27 y 22 × 3 mini el 31 (snack ligero antes de la cena). |
| Buñuelos listos | 50 | **40** | 2 por persona en la cena del 31, que además tiene torta, natilla y helado. Se ponen duros en un par de días. |
| Pepinillos | 2 tarros | **1 tarro** | Solo las hamburguesas del 28. |

## 2. Faltaba (sube)

| Producto | Antes | Ahora | Cálculo |
| --- | --- | --- | --- |
| Plátano verde | 3 kg | **8 kg** (unos 25) | Patacones del 27 (16 personas: 8 plátanos) y del 31 (26: 13), más sancocho (5). |
| Plátano maduro | 3 kg | **5,5 kg** (unos 14) | Regla de las notas, uno grande para 4: bandeja (26: 7) y parrillada (22: 6), más uno de margen. |
| Fruta surtida | 30 kg | **40 kg**, en dos compras | Unos 25 kg comestibles: 154 desayunos × 80 g (12 kg), fruta picada del 28 y salpicón del 1 (6,6 kg), fruta de la cena del 30 (2,4 kg), mango y manzana de ensaladas (1,5 kg), jugo natural del 31 (2 kg). Piña, papaya y sandía pierden casi la mitad en cáscara. |
| Aguacates | 30 | **32 papelillo** | Sancocho (5), tacos (5), bandeja (7), ensalada de la tilapia (3), ensalada campesina (3), perros (4), parrillada (5). Comprar un día antes de cada uso. |
| Queso | 8 kg | **9 kg**, en dos compras | Arepas con queso en 7 desayunos (3,7 kg), revueltos del 2 (0,7), fruta con queso (0,9), hamburguesas (0,5), tacos (0,8), arepa con queso del 30 (0,7), arepitas (0,7), mazorcada (0,8). |
| Leche deslactosada | 16 L | **20 L** | Café con leche de 7 desayunos (11 L), chocolate del 29 (3 L), natilla (2,5 L), cereal (3 L), café de los snacks del 30 y del 2 (1 L). |
| Arepas listas | 12 paquetes | **35 paquetes de 5** (unas 175) | 154 desayunos × 60 % (92), sopa del 30 (18), bandeja (20), parrillada (17), arepitas del 2 (22): unas 170. Mitad el 27 y mitad el 30. |
| Salsa de tomate | 1 kg | **1,5 kg** | Tres noches con salsa: hamburguesas con papas, perros con papas y mazorcada. |
| Mayonesa | 1 kg | **1,5 kg** | Hamburguesas, perros y mazorcada (1 kg) más la ensalada de papa del 31. |
| Pechuga entera (arroz con pollo y tacos) | 4 kg | **7 kg** | Arroz con pollo (22) y tacos (20): 42 porciones × 165 g con hueso. Con 4 kg quedaban menos de 100 g por persona. |
| Chorizos | 40 | **48** | Uno por persona en la bandeja (26) y en la parrillada (22). |
| Carne de hamburguesa y pan | 21 y 21 | **24 y 24** | 20 personas en la cena y algunos repiten. |
| Papas precocidas | 2 paquetes | **3 kg** | 20 × 150 g. Se pasa a kilos porque el tamaño del paquete varía. |
| Deditos y pandebonos | 8 paquetes | **66 deditos + 52 pandebonos** | 22 × 3 deditos el 29 y 26 × 2 pandebonos o pandeyucas el 30. Contar unidades por paquete al comprar. |
| Papel higiénico | 22 rollos | **30 rollos** | La finca da la dotación inicial; para 22 personas durante 7 días se gastan unos 35 a 40 rollos. |

## 3. Se quedan igual (están bien)

Naranjas (30 kg: un vaso de 150 ml para el 60 % de los desayunos; el 25 de diciembre se
cambiaron por 15 botellas de 1 L de jugo listo, con la misma base), maíz tierno desgranado,
cebollas, zanahoria y verduras para sopa (6 kg), ajo, mantequilla, pan tajado, café, té,
chocolate, panela, aceite, aliños, mezcla de natilla, vino espumoso (4 botellas: 24 copas para
19 adultos) y la sidra sin alcohol del niño, salchichas y pan de perros (25), mostaza, salsa de
piña, jamón, tortillas, crema agria, pollo pierna pernil (10 kg: sancocho 6,6 kg y sopa 3,6 kg),
chicharrón (4 kg), carne de parrillada (6 kg: también alimenta la mazorcada), morcilla,
papas de paquete, papa ripio, bocadillo, ají, apio, jengibre, leche de coco, aceite de oliva,
balsámico, salsa soya, salsa de ciruelas, fideos, cerveza para adobar, torta negra y los
productos de aseo.

Tampoco se tocaron los productos que **no aparecen en ningún plato del menú** y que el grupo
agregó por gusto (helado, arequipe, obleas, mora, cereal, salchichas rancheras, champiñones,
galletas, Clight, café instantáneo): sin un plato que los use no hay con qué calcularlos.

## Para revisar ustedes (no se cambió nada)

- **Agua (4 botellones de 20 L):** alcanza si el agua de la llave de la finca se puede tomar
  o usar para cocinar. Si solo se va a tomar agua embotellada, harían falta unos 8; se puede
  reponer allá.
- **Gaseosas (12 + 12 botellas de 1,5 L):** dan unos 300 ml por persona en almuerzos y cenas
  si la mitad toma gaseosa. Depende del gusto del grupo.
- **El menú pide cosas que no están en la lista:** nueces para la ensalada de la bandeja y
  la del 31, y curry para la tilapia (puede estar en los aliños).

## Ajuste posterior: costilla de res

Se agregó **Costilla de res para el sancocho del 28: 2 kg** (unos 90 g por persona para 22).
Es una cantidad prudente porque el sancocho ya lleva 6,6 kg de pollo pierna pernil
(300 g por persona): la costilla complementa y da sabor al caldo, no es la proteína
principal. Cerca de la mitad del peso es hueso. Por eso no se tocó el pollo.

## Efecto total

- **Bajan unos 22 kg** entre papa (8), yuca (4), limón (3), tomate (2), arroz (2), verduras,
  uvas y fríjol, más 1,5 kg de pechuga, carne molida y tilapia.
- **Suben unos 18 kg** entre fruta (10), plátano (7,5) y queso (1), más 3 kg de pechuga
  entera, 4 L de leche y unas 115 arepas. Lo que más faltaba eran las arepas, el plátano y
  la pechuga entera.

## Recomendación de compra

Fruta, arepas, queso, tomate y verduras de hoja se dañan rápido: mitad el 27 y la otra mitad
hacia el 30. Los aguacates, un día antes de cada uso. Lo seco y las carnes congelables pueden
ir en la compra grande inicial.
