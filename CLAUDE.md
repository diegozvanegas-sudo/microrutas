# Microrrutas · reglas de trabajo

Responder siempre en español. La app la usa la interventoría del corte de césped en el computador y en el celular.

## Solo se toca la sección que se pidió (regla del usuario, siempre)

- Si el pedido es de una sección (p. ej. «LV y RyT · Horas extras», «Fotos con su lote», «Requerimientos»), se cambian **solo los archivos de esa sección**. Nada de otras páginas, otros menús, estilos compartidos ni archivos generales «de paso».
- Si el arreglo de verdad necesita tocar algo compartido (un estilo general, `sesion.js`, el menú de todas las páginas), **primero se pregunta** y se explica qué más se afectaría.
- Mejoras que se noten en otras secciones se proponen al final, no se hacen sin permiso.

## Probar y verificar todo antes de subir (regla del usuario, siempre)

Nada se sube (commit ni push) sin haber pasado por esto, y al usuario se le dice qué se verificó y qué no:
1. **Pruebas:** `npm test` en `web/` (todas en verde) y pruebas nuevas para la lógica que se agregó o cambió.
2. **Lint:** `npx eslint src` sin errores (queda en 0; las globales de scripts clásicos como Leaflet `L` se declaran con `/* global L */`).
3. **Compilar:** `npx vite build` (a una carpeta temporal) sin errores.
4. **Con datos reales** cuando el usuario los dio (Excel, .zip, PDF): correr la lógica con ellos y revisar que el resultado tenga sentido (cuántas filas, qué quedó vacío y por qué).
5. **Ver la pantalla** de lo que cambió, en computador (1280 px) y celular (390 px): `node tools/captura.mjs <página o copia .html> <salida>` hace las dos capturas y avisa si algo se sale del ancho. Con `--todos` son 8 tamaños (celulares desde 320 px, acostado, tablets y PC) con el dedo simulado; con `--iphone`, los 31 de iPhone y iPad (lo que deja ver Safari). Si la página pide sesión, se arma una copia con sus estilos y datos de ejemplo. Mirar las capturas, no solo generarlas.
6. **PDF, Excel o .zip que genera la app:** generarlo de verdad y mirar las páginas o el contenido.
7. Lo que no se pudo probar (p. ej. una página externa como EMVARIAS) se dice claro, con el riesgo y qué debe probar el usuario.

## Interfaz: lo básico que siempre se hace (sin que lo pidan)

Toda pantalla, ventana (`<dialog>`) o herramienta nueva o cambiada cumple esto antes de darla por terminada:

### Abrir y cerrar
- **Las herramientas abren vacías.** Al cerrarlas (botón Cerrar, Esc o tocando afuera: escuchar el evento `close` del `<dialog>`) se borra lo que se cargó: archivos elegidos, listas, textos pegados, resultados, mensajes de estado. Se conservan solo las **preferencias** (diseño, orden, casillas de opciones) y lo que por diseño se guarda en el equipo (p. ej. la programación del mes, un borrador de texto): eso se dice en la ventana.
- Si se cierra mientras procesa, no se rompe: o se espera a que termine o se cancela, pero al volver a abrir no aparece mezclado lo viejo con lo nuevo.
- Volver a elegir archivos reemplaza lo anterior (no lo suma a escondidas).

### Espacio y márgenes
- Nada pegado al borde: todo `<dialog>` lleva su contenido en `<div class="cuerpo">`, que tiene margen interno general (`dialog > .cuerpo { padding: 18px }`, 14 px en celular) en `src/subsanaciones/estilos.css`, `src/diario/estilos.css` y `src/pqr/estilos.css`. No quitarlo ni dejar contenido fuera de `.cuerpo`.
- Botones con separación entre ellos (`gap`), alto mínimo cómodo para el dedo (~36-44 px) y que en celular se acomoden en varias filas sin salirse.
- Listas largas con su propio desplazamiento y el pie (Cerrar / acción principal) siempre visible.

### Mismo comportamiento en todos los menús
- Las ventanas nuevas copian el patrón de las que ya existen: título `<h2>` con ícono, texto de ayuda corto (`.sub`), contenido, y `.pie` abajo con «Cerrar» a la izquierda de la acción principal (`.primario` o `.wa`).
- Las herramientas del menú «Más» se pueden abrir con `?herramienta=<nombre>` (lista en `app.js`).
- Estados de carga visibles («Leyendo…»), botones deshabilitados mientras se procesa, y errores explicados en palabras (qué pasó y qué hacer), nunca en silencio.

### Ayudar al usuario a terminar
- Si a muchas filas les falta lo mismo, ofrecer arreglarlo de una vez (p. ej. «poner este lote a todas las que no tienen», «leer la marca de agua de las fotos sin GPS»), en vez de obligar a hacerlo una por una.
- Ofrecer la opción que falta en el momento en que se nota (p. ej. si las fotos llegaron sin GPS, el botón para leer la marca de agua aparece ahí mismo, sin volver a elegirlas).
- Contadores claros arriba (cuántas, cuántas bien, cuántas por revisar) y un filtro «ver solo las que hay que revisar» cuando la lista es larga.
- No reutilizar nombres de clases genéricos que ya existen con otro estilo (p. ej. `.aviso` es una caja naranja grande): usar prefijos propios de la herramienta.

### Computador y celular
- Todo lo que se ve se revisa en ancho de computador y de celular (≈ 360-400 px): sin desplazamiento horizontal, textos que no se corten feo, campos que no se monten.

## Otras reglas
- No mover ni reubicar lo que ya existe; analizar todos los usos antes de tocar algo que se reutiliza.
- El repositorio es público: nada del contrato, convenios ni datos privados en el código (van en `datos/contrato/`, fuera de git, y se cargan a Supabase).
- Migraciones de Supabase una por una y con confirmación (`db:esquema` falla en producción).
- Cambios del mapa solo en `web/mapa_rapido.html`; `index.html` solo si lo piden.
- El corte de celular del Mapa rápido es ancho ≤ 760 px, o alto ≤ 500 px con puntero táctil (`window.CORTE_MOVIL`). Con mouse, una ventana baja sigue en escritorio. La cuadrilla 11 tiene color propio en `src/mapa/colores_cuadrilla.js` (`#f9a8d4`); C1–C10 no se mueven. El aviso fijo (sin señal, cuadrilla que no cargó, visitas sin subir) sale de `src/mapa/aviso_mapa.js`.
- Tamaños y colores de la interfaz del mapa: `src/mapa/tokens.css` (lo importa `pagina.css`, así que Manto también lo usa). Los de cuadrilla no van ahí. Los íconos de los botones salen de `src/mapa/iconos.js` (SVG de Lucide copiados, sin instalar el paquete). «Lista», los lotes que se ven, está en `src/mapa/lista_lotes.js`. `web/estilos.html` es el catálogo local: no está en el menú ni en el build.
- El buscador («lote 532», «z2 cc 0327», barrio sin tilde) está en `src/mapa/buscar_codigo.js`; las comunas, en `src/mapa/barrios.js`. La letra del badge usa `colorTextoCuadrilla` (blanco solo si el contraste llega a 4,5). Sin sesión, la ficha lo dice: `window.mapaHaySesion` lo publica `src/mapa/main.js`.
- 🧭 **Girar mapa** (sur arriba, botón en el Mapa rápido, guardado en `localStorage.mapa_girado`): usa `public/js/leaflet-rotate.js` (GPL-3.0), que solo se carga con el giro activado; por eso el repositorio es GPL-3.0 (`LICENSE`).
- Menú **🧹 Aseo** (recorridos de la interventoría de aseo): se agrega a todas las páginas desde `src/encabezado.js` (lista `ASEO`), no en cada `.html`. Su primera sección es 🚶 Tramos a revisar (`tramos.html`, `src/tramos/`, tabla `tramos_revisar` 0034); el dibujo del tramo se hace en el Mapa rápido (`?tramo=<id>`).
  Recorridos por zona (vías principales + puntos críticos, el más corto por las calles de OSM): `python -I tools/recorridos_zonas.py <salida.sql>` en `web/` arma un SQL para pegar en Supabase (vías en `base_info`, tramos `rz:…` en `tramos_revisar`); las vías de cada zona están en `VIAS` del script; con `--base <export.json>` las de esas zonas (y sus 📍 puntos, ubicados en `SITIOS`) salen de la Base (todas las zonas desde el 15/12/2026; si el texto ya está en `VIAS`, se usan sus nombres y su rango).
  En el Mapa rápido, sección 🚶 Tramos: chips por zona (varias), «🎯 Elegir tramos» (uno, varios o «Solo») y «➕ Punto crítico» (toque en el mapa); cada zona con su color (`colorZona`); lógica en `src/mapa/tramos_filtro.js`, guardado en `rapido_tramos_filtro` (entra en ⭐ Por defecto).
- 🗑 **Puntos críticos** (`criticos.html`, `src/criticos/`, menú 🧹 Aseo; tabla `puntos_criticos` 0033): la lista completa para agregar, corregir y quitar («✓ Ya no es crítico», no se borra). Los 117 del plano salen de `capa_puntos_criticos.js` y no se mueven; usa la misma copia `criticos_base` que el mapa, y «Ver en el mapa» es `mapa_rapido.html?critico=<id>`.
  Filtro 🚶 Tramo (lee `tramos_revisar`, no escribe): `deTramo` en `src/criticos/lista.js` da sus puntos en el orden del recorrido; «Del recorrido» = está en `geo.puntos` del tramo, «Pasa cerca» = a ≤ 70 m de su línea.
- 📐 **Análisis de lotes** (`analisis.html`, `src/analisis/`, menú «Más»): si cada polígono cumple con su descripción (calles, área, tipo de zona, programación). Solo lee; los datos se recalculan con `node tools/generar_analisis_lotes.mjs` en `web/` cuando cambie la capa o la programación (salen en `public/data/analisis/`). Los límites se mueven en la página, sin recalcular. Lo único que guarda es «🔎 Mi revisión» por polígono (tabla `lotes_revisados`, 0035; sin sesión o sin la tabla no aparece).
- 🔍 **Auditar ZIP** (`subsanaciones.html#auditar`, `src/subsanaciones/auditoria.js`): varias cuadrillas leen a la vez; el portal ya lanza un proceso por ZIP. Por defecto: `claude-haiku-5-5`, 10 llamadas y 10 fotos. Una caja estima el tiempo con el número de archivos y el ritmo medido. Tiempos y tokens (entrada, salida, caché) en `auditorias_zv_tiempos` (0041), los escribe la página. El motor solo imprime la línea `USO`. Tope del portal: 12 llamadas por lectura y 20 fotos por llamada. El candado del token de Claude no se comparte entre procesos. La casilla «Cuadrar adelanto» no se recuerda: apagada, la revisión queda como siempre.
- 🌱 **Manto Verde** (`manto_verde.html`, menú 🌿): solo para verificar polígonos y descripciones y sacar el Excel CAMBIOS: sin Subsanar, Ruta, Hallazgo, PQR ni enlaces a otras secciones (no agregarlos; «Salir» solo sale en la app instalada). Las 11 cuadrillas, cada lote por secciones. La página se genera desde `mapa_rapido.html` (`tools/manto_html.mjs`): no editarla a mano. Se publica con `node tools/generar_manto_verde.mjs` en `web/`, también al cambiar el Mapa rápido o los lotes (la C4 parte de `datos/origen/manto_verde.json`; las demás, de la capa). Es una propuesta: no cambia lotes, áreas ni descuentos.
  ✏️ Editar textos y dibujo: `src/mapa/manto_editor_ui.js` (cuentas en `manto_lote.js`), tabla `manto_lotes` 0056, una fila por microrruta editada, encima de los archivos; edita todo el que entra a Manto Verde. «⬇️ Excel» baja el documento **CAMBIOS** (`manto_excel.js`): la plantilla PRECOODES con lo nuestro; `AREA m2` es siempre la del contrato y lo dibujado va a la derecha. Las filas oficiales se cargan con `npm run plantilla` en la raíz.
  Diseño propio en `src/mapa/manto_diseno.css` (todo bajo `body.manto`, 4 tamaños de letra: 12, 16, 20 y 40): no cambia el Mapa rápido. 🌙 Modo nocturno, opcional, en «Vista» (`body.noche`, `localStorage.manto_noche`); al dibujar, la foto queda clara. Si cambia el color del botón de buscar, actualizar la guardia `mapa-estilos` en `tools/manto_html.mjs` (si no, la página se recarga sola).
- El resto de «Otras reglas» (las secciones de la app) sigue en AGENTS.md, que leen Claude y Grok:
@AGENTS.md
