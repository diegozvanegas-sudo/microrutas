# Revisión de interfaz · tandas 1 y 2

Fecha: 24/12/2026 · versión revisada: `bf7ea41` · la revisión no cambió código. **Los arreglos se hicieron después, en local y sin subir (25/12/2026).**

**Resultado:** hay 11 problemas de gravedad alta: 4 estorban de verdad en el trabajo y 7 lo son sobre todo por regla. Los tres que más afectan el trabajo son:

1. **Subsanaciones:** si falta un dato al guardar, el aviso sale **detrás** de la ventana y no se ve. Parece que «Guardar» no hace nada.
2. **Mapa rápido:** en celular acostado, y en uno de 320 × 640, varios botones de «Acciones» quedan tapados o fuera de la pantalla.
3. **Informe diario:** un texto largo sin espacios en una sugerencia saca de la pantalla «Agregar» y «×».

## Estado de los arreglos (25/12/2026)

**Los 26 hallazgos están corregidos en local.** Las tablas de abajo quedan como estaban: cuentan cómo era antes.

- **Corrección a M1:** el informe decía que en celular acostado no había cómo deslizarse en «Acciones». Sí se podía, pero nada lo indicaba. Y el problema era mayor de lo dicho: Safari deja ver entre 630 y 760 px de alto, así que con el iPhone de pie también podían quedar botones tapados. Ahora salen en 2 columnas (acostado, en una fila) y el botón no cambia de sitio al abrir.
- **S3 cubre más que lo propuesto:** el pie fijo también se aplica en tablet; en un iPad de 768 × 1024 «Guardar» quedaba fuera de la pantalla.
- **C1, segunda causa:** `src/api.js` volvía a armar el error y perdía su código; por eso seguía saliendo «Error interno».
- **P2, segunda causa:** la ventana del llamado tenía un alto mínimo mayor que un iPhone SE acostado.
- **Privacidad:** el nombre y el teléfono del ejemplo de la queja ahora son inventados. Los anteriores siguen en el historial de Git, que es público.

**Segunda pasada (25/12/2026), también en local:**

- **Fallo que trajo el arreglo de C1:** al poner el error en palabras se perdía «timeout», y una visita que no entraba por demora de la base ya no quedaba en la cola del equipo. Corregido en `src/api.js`.
- **Aviso perdido:** ⭐ Por defecto del mapa podía borrar el aviso al volver a dibujarse (`src/mapa/defecto.js`).
- **Análisis de lotes:** la zona de toque de las barras ya queda sobre cada barra (`src/analisis/graficos.js`).
- **C4, C5, C8 y P3 en el resto de la app:** ventanas con nombre, confirmación propia, `:hover` solo con mouse y desplazamiento sin animar si el equipo lo pide. No se tocó `index.html`.
- **C1 en más secciones:** los errores de la base salen en palabras en Análisis, Cronogramas, Preguntar, Buscar, Usuarios, Horarios, Cruce, Descuentos, Espartillos y Requerimiento.

### Tamaños de iPhone y iPad (`captura.mjs --iphone`, 31 tamaños)

| Equipo | Pantalla | Lo que se ve en Safari, de pie | Acostado |
| --- | --- | --- | --- |
| SE 1.ª | 320 × 568 | 320 × 568 (sin restar las barras) | 568 × 320 |
| SE 2.ª y 3.ª, 8 | 375 × 667 | 375 × 553 (aprox.) | 667 × 375 |
| 12 y 13 mini | 375 × 812 | 375 × 629 | 712 × 325 |
| 12, 13 y 14 | 390 × 844 | 390 × 664 | 750 × 340 |
| 16e y 17e | 390 × 844 | 390 × 651 | 726 × 340 |
| 14 Pro, 15 y 16 | 393 × 852 | 393 × 659 | 734 × 343 |
| 16 Pro, 17, 17 Pro y 18 Pro | 402 × 874 | 402 × 681 | 756 × 352 |
| XR, 11 y 11 Pro Max | 414 × 896 | 414 × 715 | 800 × 364 |
| Air | 420 × 912 | 420 × 719 | 794 × 370 |
| 12 a 14 Pro Max y Plus | 428 × 926 | 428 × 746 | 832 × 378 |
| 14 Pro Max, 15 y 16 Plus | 430 × 932 | 430 × 739 | 814 × 380 |
| 16, 17 y 18 Pro Max | 440 × 956 | 440 × 763 | 838 × 390 |
| Duo (plegable) | sin medida publicada | 466 × 678 y 626 × 890 (calculado) | – |
| iPad | 744 a 1032 de ancho | 744 × 1133 a 1032 × 1376 | hasta 1376 × 1032 |

Fuentes: descriptores de Playwright, [iPhone](https://screensizechecker.com/devices/iphone-viewport-sizes), [iPad](https://screensizechecker.com/devices/ipad-viewport-sizes), [iPad 2024](https://useyourloaf.com/blog/ipad-2024-screen-sizes) y [tabla de 2026](https://dev.to/screensize/screen-sizes-viewport-cheat-sheet-for-2026-kba).

### Cómo se comprobó

- **WebKit (el motor de Safari), 9 equipos:** Subsanaciones con 12 ventanas, Mi día, PQR, Informe y Mapa; aviso, errores, pies, foco, Esc y «Acciones».
- **Las 33 páginas:** en los 31 tamaños de iPhone y iPad (WebKit) y en los 8 de `--todos` (Chrome).
- **No es un iPhone real:** falta el teclado en pantalla, VoiceOver, la cámara y abrir la app desde el ícono de inicio.

## Cómo leer las tablas

- **Alta:** impide o esconde algo, o cumple una regla que la skill marca siempre como alta. **Media:** estorba. **Baja:** detalle.
- **«Alta (regla)»** significa que la skill obliga a ponerla alta, pero en el uso diario de esta app pesa menos.
- Las rutas son desde `web/`. En «Ahora» está lo que hay; en «Propuesta», el cambio más pequeño que lo arregla.

## Alcance

- **Revisión completa:** Mapa rápido, Subsanaciones, Mi día y PQR.
- **Solo medición del ancho (tanda 2):** Revisión, Informe, Requerimiento, Radicar, Pendientes y WhatsApp.
- **Tamaños:** los 8 de `captura.mjs --todos` en las pantallas de inicio. Con ventanas y menús abiertos: 320, 390, 844 × 390, 768, 1280 y zoom de 200 %.
- **Datos:** sesión y datos de ejemplo, incluido un enlace largo sin espacios. No se tocó la base real.
- **Técnica del proyecto:** HTML, CSS y JavaScript propios con Vite, sin librería de componentes. Colores en `src/mapa/tokens.css` y en el `:root` de cada hoja de estilos.
- **Reglas leídas:** `CLAUDE.md` y `AGENTS.md`.

| Tema | Qué se inspeccionó | Hallazgos |
| --- | --- | --- |
| Accesibilidad | Nombres de los controles, recorrido con Tab en inicio, ficha, Nueva visita y Nuevo PQR; Esc en el mapa; movimiento reducido | 8 |
| Distribución | 8 tamaños, ventanas abiertas, zoom de 200 % | 6 |
| Textos | Avisos, errores, pantallas vacías y confirmaciones | 4 |
| Tipografía | Tamaños de letra, textos cortados, campos | 5 |
| Color | Contraste medido sobre el fondo de cada texto | 2 |
| Acabado | Animaciones, efectos al pasar el mouse, desplazamiento dentro de ventanas | 1 |

## Lo que se repite en varias páginas

Estos se arreglan una sola vez. Tocan archivos compartidos, así que se preguntan antes de cambiar.

| N.º | Gravedad | Tema | Dónde | Ahora | Propuesta | Por qué |
| --- | --- | --- | --- | --- | --- | --- |
| C1 | Alta | Textos | `src/errores.js:13`, `src/subsanaciones/app.js:172`, `src/midia/main.js:48`, `src/pqr/main.js:247` | Un error que no está en la lista sale tal cual («Error interno»). En Subsanaciones no dice qué hacer; Mi día y PQR sí ofrecen reintentar | En Subsanaciones usar `textoError` y agregar «Revise la señal y toque ↻ Actualizar», con el botón ahí mismo como en PQR | Un error debe decir cómo salir de él |
| C2 | Alta (regla) | Tipografía | `src/encabezado.css:13` | A 320 px la frase bajo el título se corta con «…» en Mi día y PQR, sin forma de leerla completa | Dejar que baje a dos renglones en celular (quitar `nowrap`) | Texto cortado sin manera de verlo. Es solo una descripción: pesa poco |
| C3 | Alta (regla) | Color | `src/encabezado.css:57` | «⋯ Más» abierto: `#167a55` sobre `#d7f0e4` = 4,42 (mínimo 4,5) | Usar el verde oscuro que ya existe, `#0f6847` (5,65) | WCAG 1.4.3. Falla por muy poco |
| C4 | Alta (regla) | Accesibilidad | `src/mapa/pagina.css:262` y `:281`, `src/encabezado.css:30`, `src/subsanaciones/estilos.css:388` | Las hojas que suben y las flechas se animan aunque el equipo pida menos movimiento | `transition: none` dentro de `prefers-reduced-motion: reduce`, como ya se hace con `.halo-lote` | Se midió con esa preferencia activa: siguen en 0,15–0,22 s |
| C5 | Media | Accesibilidad | `subsanaciones.html:102` y otras 18; `pqr.html:213`, `:239`, `:262` | 22 ventanas no tienen nombre para el lector de pantalla (de 23) | `aria-labelledby` con el id del título, como en `#dlg-auditoria` | WCAG 4.1.2: se anuncia «diálogo» sin decir cuál |
| C6 | Media | Tipografía | `src/subsanaciones/estilos.css:532`, `src/mapa/pagina.css` (`.fila input`), `src/pqr/estilos.css:97` | En tablet parada, los 22 campos visibles de Subsanaciones y el buscador del mapa miden menos de 16 px. En celular acostado, los de Subsanaciones. En PQR, el mensaje del llamado (14 px) | Aplicar los 16 px también con `(pointer: coarse)` | El iPhone y el iPad acercan la pantalla al tocar el campo (no probado en un equipo real) |
| C7 | Baja | Distribución | `src/subsanaciones/estilos.css`, `src/mapa/pagina.css`, `src/pqr/estilos.css` | En la tablet varios botones miden 24–35 px de alto | Usar `--control`, que ya sube a 44 px con el dedo | Regla del proyecto: 36–44 px |
| C8 | Baja | Acabado | 39 reglas `:hover` en las seis hojas de estilos | Ninguna está limitada a equipos con mouse | Ponerlas en `@media (hover: hover)` cuando se toque cada archivo | En celular el efecto puede quedarse pegado tras tocar (no verificado en equipo real) |

## 1. Mapa rápido

También le aplican C4, C6, C7 y C8.

| N.º | Gravedad | Tema | Dónde | Ahora | Propuesta | Por qué |
| --- | --- | --- | --- | --- | --- | --- |
| M1 | Alta | Distribución | `src/mapa/pagina.css:396-402`, `mapa_rapido.html:3580` | «Acciones» abierto baja en una sola columna. En 844 × 390 solo se ven bien «Quitar todo» y parte de «Tomar foto»; en 320 × 640 quedan tapados o cortados «Posibles hallazgos», «Subsanaciones» y «PQR» | Al abrir, acomodar los íconos en dos o más columnas cuando no alcance el alto | Son herramientas de campo y no hay cómo desplazarse hasta ellas |
| M2 | Alta (regla) | Accesibilidad | `mapa_rapido.html:28` y `:37`, `src/mapa/pagina.css:262` y `:281` | La ficha y la hoja de capas cerradas solo se corren hacia abajo: Tab entra a sus botones, que no se ven | `visibility: hidden` mientras están cerradas | WCAG 2.4.7 y 2.4.11: el foco se pierde. También puede pasar con el lector de pantalla |
| M3 | Alta (regla) | Tipografía | `src/mapa/pagina.css:38` | A 320 px se corta la instrucción «Toque Capas (abajo) y elija una o varias cuadrillas…» | Permitir dos renglones en celular | Es la única guía cuando el mapa abre vacío |
| M4 | Media | Distribución | `src/mapa/pagina.css:126-129` | El aviso de abajo tapa la ficha: en celular acostado cubre los nombres de «Llegar», «Subsanar» y «Sin novedad» durante 3,5 s | Con `body.con-ficha`, mostrar el aviso arriba del mapa | Tapa justo lo que se va a tocar |
| M5 | Media | Accesibilidad | `mapa_rapido.html:1661` | En celular la ficha abierta no se cierra con Esc y el foco se queda en la página. La hoja de capas sí se cierra | Cerrar con Esc, y llevar y devolver el foco | Esperado en una ventana con `role="dialog"` |
| M6 | Baja | Tipografía | `src/mapa/pagina.css:54` y `:393` | Nombres de los botones de la izquierda a 9,5 px en PC y tablet | Subir a 11–12 px (`--letra-sm`) | Muy pequeños para leer al sol |
| M7 | Baja | Textos | `mapa_rapido.html` (`#buscar`) | A 320 y 768 px el ejemplo del buscador se corta | Un ejemplo más corto para esos anchos | Se pierden los formatos aceptados |

**Lo que está bien:** nada se sale en los 8 tamaños, todos los controles tienen nombre y no se midió ningún texto con contraste bajo en la barra, las hojas y la ficha.

**Veredicto: Bloquear** (M1, M2, M3 y C4).

## 2. Subsanaciones

También le aplican C1, C3, C4, C5, C6, C7 y C8.

| N.º | Gravedad | Tema | Dónde | Ahora | Propuesta | Por qué |
| --- | --- | --- | --- | --- | --- | --- |
| S1 | Alta | Accesibilidad | `src/subsanaciones/ui.js:5`, `subsanaciones.html:836`, `src/subsanaciones/app.js:969` | En Nueva visita, tocar «Guardar» sin lote muestra «Indique la microrruta o el lote» **detrás** de la ventana. Comprobado en 390 y 1280 px | Mostrar el aviso dentro de la ventana abierta (mover `#toast` al `<dialog>` activo) y agregarle `role="status"` | La persona cree que «Guardar» no funciona. Afecta todo aviso que salga con una ventana abierta |
| S2 | Alta (regla) | Accesibilidad | `src/subsanaciones/app.js:379` | Las 4 tarjetas de conteo filtran al tocarlas, pero son `<div>`: no se llega con el teclado | Que sean `<button>` con `aria-pressed` | WCAG 2.1.1. Hay otra vía: el filtro «Estado» |
| S3 | Media | Distribución | `src/subsanaciones/estilos.css:504` y `:545` | Con el celular acostado, «Guardar» y «Cancelar» quedan al final de un formulario de 1.177 px; de pie sí se ven siempre. Igual en «Fotos con su lote» | Aplicar el pie fijo también con `(max-height: 500px) and (pointer: coarse)` | Regla del proyecto: el pie siempre visible |
| S4 | Media | Textos | `subsanaciones.html:66`, `#hall-buscar`, `#fl-lote` | El texto de ejemplo se corta hasta en PC, y ahí está la única pista de que se pueden buscar varios lotes | Ejemplo corto («481, 429, 397») y la explicación en un renglón de ayuda | En celular no existe el `title` que lo explica |
| S5 | Baja | Tipografía | `src/subsanaciones/estilos.css` (`.tit`, `.tag-op`, `small`) | Textos de 11 px | 12 px | Mínimo recomendado para leer en campo |

**Lo que está bien:** nada se sale en los 8 tamaños, el pie queda fijo con el celular de pie, y la confirmación de la app pone el foco en «Cancelar».

**Veredicto: Bloquear** (S1, S2, C1, C3 y C4).

## 3. Mi día

No tiene hallazgos propios de gravedad alta. Le aplican C2, C3, C4 y C8.

| N.º | Gravedad | Tema | Dónde | Ahora | Propuesta | Por qué |
| --- | --- | --- | --- | --- | --- | --- |
| D1 | Media | Textos | `src/midia/main.js:48`, `mi_dia.html:22` | Si falla la base, el mismo error sale 5 veces y pide tocar «↻ Actualizar», que está escondido en «⋯ Más» | Poner el botón «↻ Reintentar» en el aviso; si fallan todos, mostrar uno solo | La salida existe, pero hay que buscarla |

**Lo que está bien:** nada se sale, los enlaces largos se parten y las pantallas vacías dicen con claridad que no hay nada.

**Veredicto: Bloquear**, solo por lo compartido (C2, C3 y C4).

## 4. PQR

También le aplican C2, C3, C4, C5, C6, C7 y C8.

| N.º | Gravedad | Tema | Dónde | Ahora | Propuesta | Por qué |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | Alta (regla) | Color | `src/pqr/estilos.css:142`, `:143` y `:165` | Número blanco en los pines del recorrido: sobre naranja 2,80; sobre gris 2,56; sobre verde claro 3,09 (mínimo 4,5) | Tonos más oscuros: `#c2410c` (5,18), `#475569` (7,58) y `#4d7c0f` (4,99) | El número es el orden de la visita y se lee en la calle. El naranja se vio en pantalla; los otros dos se calcularon con sus colores |
| P2 | Media | Distribución | `pqr.html:213`, `src/pqr/estilos.css:91` | En «Llamado de atención», «Copiar» y «Enviar por WhatsApp» quedan por debajo de lo visible a 320 px y con el celular acostado | Pie fijo abajo, como en «Varios PQR desde fotos» | Regla del proyecto: el pie siempre visible |
| P3 | Media | Accesibilidad | `src/pqr/main.js:998`, `:1262`, `:1266`, `:1281` y `:1370` | Usa la confirmación del navegador. El propio proyecto anota que no aparece en algunos celulares (`src/subsanaciones/ui.js:8`) | Usar una ventana propia, como `confirmar()` de Subsanaciones | Si no aparece, «Eliminar» no haría nada (no reproducido) |
| P4 | Baja | Accesibilidad | `pqr.html` (`#v-cobro`), `src/pqr/estilos.css:101` | Casillas con zona de toque de 21 px de alto en «Llamado» y en la visita | `min-height: 36px` en su `<label>` | Difíciles de acertar con el dedo |

**Lo que está bien:** nada se sale en los 8 tamaños tras el arreglo de `bf7ea41`, el error ofrece «↻ Reintentar» y antes de responder dice exactamente qué falta.

**Por revisar aparte (privacidad):** el texto de ejemplo de la queja (`pqr.html`, cuadro «Texto de la queja») trae nombre, teléfono y dirección con aspecto de caso real, y el repositorio es público. Si es real, hay que cambiarlo por datos inventados.

**Veredicto: Bloquear** (P1, C2, C3 y C4).

## Tanda 2 · medición en los 8 tamaños

| Página | Resultado |
| --- | --- |
| Revisión, Requerimiento, Radicar, Pendientes, WhatsApp | Nada se sale |
| **Informe** | **Se sale** |

| N.º | Gravedad | Tema | Dónde | Ahora | Propuesta | Por qué |
| --- | --- | --- | --- | --- | --- | --- |
| I1 | Alta | Distribución | `src/diario/estilos.css:54` | Una sugerencia con un enlace largo ensancha la página a unos 1.440 px; «Agregar» y «×» quedan fuera. Visto en 320 y 1280 px | `min-width: 0; overflow-wrap: anywhere` en `.sugerencia span` | Mismo caso que la lista de PQR |

En los otros seis tamaños no salió porque esa sugerencia solo apareció al abrir la página por primera vez. La causa no depende del ancho. A estas seis páginas no se les revisó contraste, teclado, textos ni ventanas, así que no tienen veredicto.

## Comprobaciones

**Hechas**

- `node tools/captura.mjs <página> <salida> --todos` en las 10 páginas: 9 bien, Informe falla.
- Recorrido con unas 60 pulsaciones de Tab por pantalla, en 390 y 1280 px. En el mapa el foco cae en botones escondidos (M2); en las demás no se confirmó ninguna falla.
- Contraste medido en el navegador. Se descartaron las lecturas de la cabecera de la pre-ruta: el medidor no entendía su color mezclado.
- Base sin datos y base con error, en Subsanaciones, Mi día y PQR.

**No verificado**

- Celulares, iPad y iPhone reales; teclado en pantalla que tape campos; lectura al sol.
- Lectores de pantalla (TalkBack, VoiceOver): solo se leyeron los nombres que da Chrome.
- Contraste de la cabecera de la pre-ruta y de lo dibujado sobre el mapa.
- En Subsanaciones se abrieron Nueva visita, Excel, Posibles hallazgos y Fotos con su lote; las otras 16 ventanas no. En PQR no se abrió la vista previa del Excel.
- En el mapa: pre-ruta, tramos, recordatorios, Mi ubicación, revisión de descripciones y sin señal. La ortofoto no cargó en la prueba; se vio el fondo de Esri.
- Indicador de foco del botón del calendario en los campos de fecha.

## Orden sugerido

1. S1, M1 e I1: afectan el trabajo diario y son cambios pequeños.
2. C1, P1 y S3: errores claros, pines legibles y «Guardar» a la vista.
3. C2, C3 y C4: un solo cambio sirve para todas las páginas.
4. Lo demás, cuando se toque cada sección.
