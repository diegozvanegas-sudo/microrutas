# Decisiones de diseño

## 2026-12-12 · Adiciones de área en la misma sección y tabla que los descuentos
- **Qué:** las adiciones (zona verde que falta en un lote, o lote nuevo) se hacen en 📐 Descuentos y adiciones y se guardan en la tabla `descuentos`, con tipo `adicion_…`.
- **Por qué no una tabla o sección aparte:** reutiliza el dibujo en el mapa, las imágenes, el PDF/Word, las fotos y el historial sin duplicar código; la tabla ya guarda `tipo` como texto libre y `filas` como JSON, así que no hace falta migración.
- **Cuidado:** todo lo que lea la tabla debe distinguir la clase por el prefijo `adicion_` (hoy: `src/descuentos/tipos.js` → `esAdicion` y `src/mapa/ficha.js` → `esAdicion`). Si no, restaría las adiciones.
