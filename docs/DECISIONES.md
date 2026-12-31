# Decisiones de diseño

## 2026-12-31 · El lote editado de Manto Verde es una fila completa, no una lista de retoques
- **Qué:** `manto_lotes` guarda el lote entero (descripción, dirección y secciones con su dibujo). Con `version` nadie pisa a otro sin saberlo, y cada versión anterior queda en `manto_lotes_historial`.
- **Por qué:** mover esquinas, unir o repartir partes no cabe en «agregar / quitar» de `manto_dibujos`. Esos dibujos siguen valiendo y entran al lote cuando se edita.
- **Secciones:** los polígonos con el mismo texto de la capa. Si dos se montan, el sitio queda en la más pequeña y se cuenta una vez.
- **Documento CAMBIOS:** archivo aparte con el formato oficial. El área del contrato no se cambia con el dibujo: sería alterar un dato de pago sin aval de EMVARIAS.

## 2026-12-24 · Las fotos sin señal esperan a su visita
- **Qué:** los bytes del PDF van en IndexedDB y la lista en `evidencias_cola`. No suben mientras la visita esté en cola o abierta en pantalla: al guardarse completa borraría el enlace.
- **Qué se respeta:** el enlace que la visita tenía al guardarla se reemplaza; el que alguien puso después, no.

## 2026-12-24 · Un WhatsApp programado que quedó en duda no se reintenta solo
- **Por qué:** si se corta la respuesta, el mensaje pudo haber salido. Es mejor mirar el chat que mandarlo dos veces a un grupo. Queda en «error» con esa explicación (función `whatsapp` y 0052).

## 2026-12-24 · Los tokens del mapa no son los de toda la app
- **Qué:** `src/mapa/tokens.css` fija el control (36 px con mouse, 44 con el dedo), la letra, los espacios, los radios y dos sombras, más un color por función (marca, peligro, aviso, info, ok). `pagina.css` los importa, así que Manto Verde los usa. Los de cuadrilla siguen en `colores_cuadrilla.js`.
- **Por qué no un CSS de toda la app:** el resto de secciones tiene su hoja. Meterlos ahí cambiaría pantallas que no se pidieron.
- **Íconos:** se copiaron solo los SVG de Lucide que usa el mapa (`iconos.js`). No se instaló el paquete. Los emojis de WhatsApp, de los mensajes y de los nombres de capa se quedan.

## 2026-12-24 · La letra de la cuadrilla cambia; el color del lote, no
- **Qué:** en el badge, C4, C8 y C10 usan letra `#111827` porque el blanco no llega a contraste 4,5. El relleno de C1–C10 no se mueve. El lote elegido tampoco se pinta de amarillo: se queda su color y un contorno lo distingue del tentativo.
- **Por qué no oscurecer el lote:** ese color ya lo conoce quien usa el mapa. Cambiarlo confundiría C1–C10 entre sí.

## 2026-12-24 · El Mapa rápido trata como celular una pantalla táctil baja, y la cuadrilla 11 tiene color propio
- **Corte:** no basta el ancho. Un celular acostado (844×390, táctil) usa el diseño de celular. Un monitor con mouse, aunque la ventana sea baja, sigue en escritorio. Un táctil de 1280×800 también.
- **C11:** 11 % 10 caía en el azul de C1. Color propio `#f9a8d4`, más claro, para distinguirlo también con daltonismo. La paleta de C1 a C10 no se mueve (recorrerla cambiaría C10). No hay cuadrilla 21.

## 2026-12-23 · Manto Verde se genera desde el Mapa rápido, no es una copia
- **Qué:** `manto_verde.html` sale de `mapa_rapido.html` con unos cambios puntuales; cada uno debe encontrar su texto o falla la prueba. Las preferencias van aparte (`manto_…`).
- **Por qué no una copia:** cada arreglo del mapa habría que hacerlo dos veces. Por qué no un modo más: habría que tocar el Mapa rápido.
- **Dibujos:** parten del espacio público y el catastro de la Alcaldía, revisados a ojo sobre la ortofoto. 🟢 clara, 🟡 confirmar en campo, 🔴 la descripción no alcanza. No reemplazan la capa oficial.

## 2026-12-23 · La pre-ruta avisa con una hora en la base, en el celular y en el PC
Cada parada de `rutas` lleva `actualizado`, y lo escribe la base al guardar. Quitar una cuadrilla borra esas filas, así que la fila ya no puede avisar: `rutas_version` guarda una hora por usuario y se mueve en cada alta, cambio o borrado (migración 0042). Si esa hora es la que ya tiene el equipo, no se vuelven a bajar las paradas. Si cambió, se bajan todas y el borrado se ve enseguida. La migración 0042 quedó aplicada en Supabase el 2026-12-23.

## 2026-12-23 · La lista pinta la copia y la base manda solo lo nuevo
Visitas, PQR, revisiones, la página de Descuentos y la ficha del mapa (descuentos y reportes de 75 días) se leen con `src/delta.js`: si la copia es de hoy, se pide `actualizado` posterior a la marca; una vez al día o si no hay copia, se baja todo (así se ve lo borrado). La marca es el `actualizado` de la base, no la fecha ya escrita en pantalla. En visitas, PQR, revisiones y los descuentos de la ficha la marca es de la cuenta. En la página de Descuentos y en los reportes de la ficha no: esas dos lecturas las comparte todo el equipo. Copias del mapa: `mapa_descuentos` y `mapa_reportes` (sin el texto). No pisan `descuentos_lista` ni `cruce_reportes`. El Cruce sigue bajando sus reportes enteros, porque ahí el borrado se ve al momento y hace falta el texto. Al guardar un reporte se escribe `actualizado`; si no, un reporte corregido no se mueve y el mapa no lo ve hasta el día siguiente.

## 2026-12-23 · La visita sin señal vive en el equipo hasta que la base la acepta
La visita sin señal se guarda en este equipo (`subsanaciones_visitas_cola`, id `LOCAL-…`) hasta que la base la acepta y pone el id `SUB-` u `OPE-`.

## 2026-12-12 · Adiciones de área en la misma sección y tabla que los descuentos
- **Qué:** las adiciones (zona verde que falta en un lote, o lote nuevo) se hacen en 📐 Descuentos y adiciones y se guardan en la tabla `descuentos`, con tipo `adicion_…`.
- **Por qué no una tabla o sección aparte:** reutiliza el dibujo en el mapa, las imágenes, el PDF/Word, las fotos y el historial sin duplicar código; la tabla ya guarda `tipo` como texto libre y `filas` como JSON, así que no hace falta migración.
- **Cuidado:** todo lo que lea la tabla debe distinguir la clase por el prefijo `adicion_` (hoy: `src/descuentos/tipos.js` → `esAdicion` y `src/mapa/ficha.js` → `esAdicion`). Si no, restaría las adiciones.

## 2026-12-27 · Cierres de seguridad (0054)
- **Qué:** contraseña nueva cierra sesiones; cuenta desactivada no lee al instante (`es_admin`, `tiene_app`); el dueño de descuentos y reportes de ejecución no cambia; el número de la visita lo pone la base; tope de 30 preguntas a Claude por persona y 100 entre todos al día; avisos al administrador en ☀️ Mi día (`admin_alertas`).
- **Por qué así:** todo se decide en la base, no en la página. Los avisos salen de lo que la base ya registra, sin servicio externo: los ingresos fallidos y los errores del servidor NO salen ahí, se miran en Supabase › Logs.
- **Cuidado:** cambiar la contraseña impide renovar la sesión, pero el permiso ya entregado sirve hasta vencer (en Supabase, 1 hora si no se cambió). Ante un celular robado, primero desactivar la cuenta: eso corta al instante.

## 2026-12-27 · Firmas de las visitas y fotos de los descuentos (0055)
- **Qué:** el id y la fecha de creación de un descuento los fija la base, y quien lo creó solo borra fotos ajenas subidas después de crearlo; una visita nueva no trae firmas ni fecha de registro ajenas; al eliminar una cuenta, su trabajo queda sin dueño y no a nombre del administrador; las reglas de «ver» de las tablas que crecen usan `(select …)`.
- **Por qué así:** «↶ Deshacer» repone la visita desde el historial (`cambios`), no con lo que mande el navegador.
- **Cuidado:** un disparador que firme `usuario := auth.uid()` debe respetar el vacío que deja la base al eliminar una cuenta (`pg_trigger_depth() > 1 and new.usuario is null`). Una columna nueva de `visitas` que deba firmar la base se vacía en `visitas_asignar_id`.
