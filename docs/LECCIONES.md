# Lecciones

- 2026-12-12 · En `mapa_rapido.html` todo el código va en una sola función grande: una variable nueva con un nombre que ya existe (p. ej. `plegadas`, que es del panel de capas) pisa la otra sin error y la ficha salía toda abierta · antes de declarar una variable ahí, buscarla con grep (`var nombre`).
- 2026-12-12 · Las capturas con Chrome sin ventana pueden salir con la pantalla de antes si se toman justo después de un cambio · esperar ~1,5 s antes de capturar y confirmar con `checkVisibility()` lo que se ve.
- 12/12/2026 · Un Word de adición salió sin el membrete: el formato predeterminado (DESC-FORMATO en convenio_secciones) solo lo lee quien tiene «Puede ver el contrato» y sesión · si sale sin formato, mirar «⚙️ Formato del documento» (ahora dice el motivo) antes de tocar el código.
- 2026-12-15 · Varios puntos críticos marcados «Zona 6» (y vías que el usuario pone en su zona, como Cra 70 o Av Guayabal) caen fuera del polígono de esa zona en capa_zonas.js · al cruzar por zona, no filtrar por el polígono a secas: buscar hasta ~1,5 km afuera y avisar.
- 2026-12-15 · `deFilaCritico` botaba el `id` y `mezclarCriticos` descartaba todo lo de la base: los puntos críticos de otros equipos nunca salían en el mapa (la tabla estaba vacía, nadie lo notó) · al convertir filas de la base, probar la ida y vuelta completa (fila → mezclar → se ve), no solo los campos.
