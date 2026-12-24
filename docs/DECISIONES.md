# Decisiones de diseño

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
