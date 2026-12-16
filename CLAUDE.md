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
5. **Ver la pantalla** de lo que cambió, en computador (1280 px) y celular (390 px): `node tools/captura.mjs <página o copia .html> <salida>` hace las dos capturas y avisa si algo se sale del ancho. Si la página pide sesión, se arma una copia con sus estilos y datos de ejemplo. Mirar las capturas, no solo generarlas.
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
- 🧭 **Girar mapa** (sur arriba, botón en el Mapa rápido, guardado en `localStorage.mapa_girado`): usa `public/js/leaflet-rotate.js` (GPL-3.0), que solo se carga con el giro activado; por eso el repositorio es GPL-3.0 (`LICENSE`).
- Menú **🧹 Aseo** (recorridos de la interventoría de aseo): se agrega a todas las páginas desde `src/encabezado.js` (lista `ASEO`), no en cada `.html`. Su primera sección es 🚶 Tramos a revisar (`tramos.html`, `src/tramos/`, tabla `tramos_revisar` 0034); el dibujo del tramo se hace en el Mapa rápido (`?tramo=<id>`).
  Recorridos por zona (vías principales + puntos críticos, el más corto por las calles de OSM): `python -I tools/recorridos_zonas.py <salida.sql>` en `web/` arma un SQL para pegar en Supabase (vías en `base_info`, tramos `rz:…` en `tramos_revisar`); las vías de cada zona están en `VIAS` del script; con `--base <export.json>` las de esas zonas (y sus 📍 puntos, ubicados en `SITIOS`) salen de la Base (todas las zonas desde el 15/12/2026; si el texto ya está en `VIAS`, se usan sus nombres y su rango).
  En el Mapa rápido, sección 🚶 Tramos: chips por zona (varias), «🎯 Elegir tramos» (uno, varios o «Solo») y «➕ Punto crítico» (toque en el mapa); cada zona con su color (`colorZona`); lógica en `src/mapa/tramos_filtro.js`, guardado en `rapido_tramos_filtro` (entra en ⭐ Por defecto).
- 🗑 **Puntos críticos** (`criticos.html`, `src/criticos/`, menú 🧹 Aseo; tabla `puntos_criticos` 0033): la lista completa para agregar, corregir y quitar («✓ Ya no es crítico», no se borra). Los 117 del plano salen de `capa_puntos_criticos.js` y no se mueven; usa la misma copia `criticos_base` que el mapa, y «Ver en el mapa» es `mapa_rapido.html?critico=<id>`.
  Filtro 🚶 Tramo (lee `tramos_revisar`, no escribe): `deTramo` en `src/criticos/lista.js` da sus puntos en el orden del recorrido; «Del recorrido» = está en `geo.puntos` del tramo, «Pasa cerca» = a ≤ 70 m de su línea.
- 📐 **Análisis de lotes** (`analisis.html`, `src/analisis/`, menú «Más»): si cada polígono cumple con su descripción (calles, área, tipo de zona, programación). Solo lee; los datos se recalculan con `node tools/generar_analisis_lotes.mjs` en `web/` cuando cambie la capa o la programación (salen en `public/data/analisis/`). Los límites se mueven en la página, sin recalcular. Lo único que guarda es «🔎 Mi revisión» por polígono (tabla `lotes_revisados`, 0035; sin sesión o sin la tabla no aparece).
- ⚡ **Acciones rápidas del mapa** (sin salir de `mapa_rapido.html`): ✅ sin novedad (uno o varios), ➕ pre-ruta y ✕ quitar de la pre-ruta (botón solo si el lote está en una), ✓ subsanar con evidencia y ✅ sin novedad en LV/RyT y tramos. Una sola ventana `<dialog class="mr-dlg">` en `src/mapa/rapido.js` (HTML en `rapido_html.js`, estilos `rapido.css`, lógica en `sinnovedad.js`, `preruta.js`, `subsanar.js`, `revisar.js`); la página la llama por `window.MapaRapido` y repinta con los eventos `subs-cambio` y `tramos-cambio`. Sin sesión abre la página de siempre.
- 🔔 **Recordatorios de lote** (tabla `lotes_recordatorios`, 0036; cada uno lo ve solo quien lo crea): se crean, editan y cierran (resultado + fotos → PDF → Drive › Recordatorios) en el Mapa rápido (`MapaRapido.recordatorios` en `src/mapa/rapido.js`, lógica en `src/mapa/recordatorios.js`); 🔔 en el mapa y chip en Herramientas. Subsanaciones solo los muestra en la visita del lote (`#dlg-rc-lote`).
- 📋 **Lotes a revisar** (Subsanaciones): un texto o pantallazo con varios días arma la pre-ruta con la fecha de cada día (`separarDias` en `mensaje.js`, lógica en `dias_ruta.js`); los ejecutados en dos días se preguntan. El lector ignora horas y fechas como lotes; «🔎 Sacar los lotes de la imagen» usa `ocr.js` + `limpiarOcr`.
  Espartillos (`04_05_ES_0177`): entran con la cuadrilla del renglón «Cuadrilla N» de arriba (`porCuad`); sus datos van aparte en `public/data/espartillos_lotes.js` (no cuentan en el cumplimiento) y se rearman con `node tools/generar_espartillos_lotes.mjs` en `web/` cuando cambie la capa.
- ⏳ **Lotes tentativos** (propuestos, sin aceptar): en `datos/origen/lotes_correcciones.js` con `TENTATIVO` lleno. `leerZonas()` los excluye (no van a `lotes_*.js`, análisis, áreas ni Supabase); solo salen en la capa ⏳ Tentativos del Mapa rápido (`capa_tentativos.js`). Al aceptarlo: quitar `TENTATIVO`, poner el número real y regenerar.
- **PQR · antes de responder** (`src/pqr/validar.js`): ninguna respuesta se copia, se usa ni se guarda como respondida con espacios sin llenar (`[fecha del corte]`, `[ID]`, cualquier `[…]`) ni con fechas imposibles. Si una plantilla nueva deja un espacio, agregarlo a `HUECOS` con su cuadro. Contra la fecha del PQR: «Ya estaba ejecutado» exige corte ≤ fecha del PQR y ninguna visita es anterior al PQR.
- 📷 **Analizador de fotos** (fuera de la app): `/reportar-foto` en el PC (`.claude/skills/reportar-foto/`) y un proyecto de Claude.ai para el celular. Ambos usan `datos/contrato/analizador_fotos/` (INSTRUCCIONES.md + lotes_ubicacion.csv), que se rearma con `node tools/generar_instrucciones_fotos.mjs` en `web/` cuando cambien `hallazgos.js` o los lotes; el lote por coordenadas sale de `tools/lote_por_foto.mjs`.
- 🖼️ **Informe fotográfico** (solo PC): `/informe-fotos` (`.claude/skills/informe-fotos/`) elige de un .zip las fotos buenas de operación y posoperación (sin novedades ni repetidas) y arma 2 carpetas + PDF con la plantilla privada `datos/contrato/plantillas/`. Scripts en `web/tools/informe_fotos/` (`python -I`); nunca borran ni sobrescriben.
- 🗂️ **Ficha del lote** (Mapa rápido, `popupLote`): cada parte es una sección plegable (`seccionF`, `<details data-sec>`) y lo que el usuario deja plegado se guarda en `localStorage.rapido_ficha_plegadas`. Arriba «Este sector» (texto del polígono) y abajo la descripción completa. Las acciones son íconos con nombre corto (`.ico`): dejar el dedo encima dice el nombre completo. Sin «KML 3D».
- 📐 **Descuentos y adiciones** (`descuentos.html`, `src/descuentos/`): una adición es un tipo con clave `adicion_…` (`esAdicion` en `tipos.js`), en la misma tabla `descuentos` (sin migración); su área se suma. La ficha del Mapa rápido (`src/mapa/ficha.js`) las separa por ese prefijo: un tipo de adición nuevo debe empezar por `adicion_`. Filas con `nuevo` (lote nuevo, sin lote) y `otras` (varias partes dibujadas).
- 🔀 **Modos del Mapa rápido** (Todo · 🌿 Césped · 🧹 Aseo, arriba del panel de capas; `?modo=`): qué sección, capa y herramienta va en cada modo está en `public/js/mapa_modos.js` (`SECCIONES`, `CAPAS`, `HERR_CESPED`; prueba `tests/mapa_modos.test.mjs`). Lo del modo oculto se apaga y queda en `rapido_modo_guardado` hasta volver. Una sección o capa nueva del mapa se clasifica ahí (sin clasificar = sale en los dos).
- 🗂 **Barra del Mapa rápido** (computador): arriba solo buscador, modo y cuadrillas; lo demás en el panel «🗂 Capas y herramientas» (`.mas-capas` en `pintarChips`; en el celular sigue la hoja de capas igual). Ajustes (⭐ Por defecto, ◎ GPS, 🔭 Ver todo) en la sección `ajustes`; 🎨 Colores (`pintarColores`) muestra solo lo prendido. Estilos de la página en `src/mapa/pagina.css` (antes dentro del HTML).
- ⚡ **Rendimiento del Mapa rápido**: la página espera la señal solo 2 s (regla propia en `vite.config.js`); las ortofotos (Alcaldía y Esri) se guardan en la caché `ortofotos` (tope 1.500) y Google/Calles con `crossOrigin` (caja aparte `teselas-cors`: nunca mezclar pedidos CORS con las copias opacas de `teselas`, el fondo sale gris). Los datos de la ficha (`deLaBase` en `src/mapa/main.js`) se piden cuando el mapa ya se ve y no en 🧹 Aseo; las auditorías bajan solo lo que cambió (`src/mapa/base_local.js`, completo una vez al día).
- ⭐ **Por defecto del Mapa rápido** (`src/mapa/defecto.js`, tabla `preferencias_usuario` 0038, clave `mapa_defecto`, de cada usuario): guarda las claves `rapido_…` de `CLAVES` y la página las escribe al arrancar (bloque tras `leer()` en `mapa_rapido.html`), así siempre abre igual. Una preferencia nueva del mapa que deba entrar se agrega a `CLAVES`.
- 📚 **Base de información** (`base.html`, `src/base/`, menú «Más»; tabla `base_info` 0037; desde 0039 todos agregan y corrigen y solo el admin oculta y borra, y cada fila tiene ficha opcional: mensaje, dirección y enlace https a una foto, en `src/base/ficha.js`; los reportes solo usan el texto): fuente única de las vías principales por zona y de las frases de RCD, voluminosos, material vegetal y otras. Lógica compartida en `src/base_info.js`; la usan Revisión (casillas y frases bajo el reporte), Informe diario (chips 📚) y Tramos (frases en la nota). Las vías se escriben como «Zona N: vía, vía», el formato que ya lee el reporte.
- 📥 **Llenar el Excel de programación** (📊 Cruce, `src/cruce/llenar_excel.js` + `llenar_ui.js`): pone X, FECHA y OBSERVACIÓN en Q1, Q2, SIF_CC y SIF_ESP del Excel del contratista con reportes del Cruce, revisiones (`visitas`) y pre-ruta (`rutas`; los espartillos no llegan al Cruce). Solo llena casillas vacías y nunca inventa fechas; descarga una copia `_lleno.xlsx`.
  Reglas: «ADELANTADO Q1» solo si un lote de Q2 se hizo en fechas de Q1; SIF mensual/trimestral → la primera ejecución del mes va en Q1 (así lo llena el usuario); fechas a ≤ 4 días = mismo corte.
- Probar con `npm test` y `npx eslint src` en `web/`, y compilar con `vite build` antes de subir.
