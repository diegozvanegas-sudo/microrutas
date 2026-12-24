# Hoja de ruta (propuesta, falta el visto bueno de Diego)

| Paso | Prioridad | Qué | Esfuerzo | Cómo se sabe que quedó |
|---|---|---|---|---|
| 1 | P1 | Permisos: repasar las tablas, archivos y envíos posteriores a la migración 0025 (una migración nueva y la función de WhatsApp) | S | Una cuenta sin acceso a Microrrutas no lee, no cambia y no envía |
| 2 | P1 | Paginar las lecturas que se cortan en 1.000 filas (`auditorias_zv`, `reportes_ejecucion`) | S | Prueba con más de 1.000 filas |
| 3 | P1 | Actualizar Vite a 6.4.6 | S | Pruebas, build y capturas iguales |
| 4 | P2 | Lint antes de publicar; escaneo de secretos y Dependabot en GitHub | S | Un error de lint detiene la publicación |
| 5 | P2 | Pruebas de navegación con datos inventados: entrar, visita, PQR, descuento, sin señal | M | Corren antes de publicar |
| 6 | P2 | Registro de errores de la página | M | Un error provocado queda registrado |
| 7 | P2 | Ensayo de restauración de una copia | S | Copia abierta en una base vacía |
| 8 | P2 | Salto de la pantalla en Revisión (CLS 0,571) | S | CLS menor de 0,1 |
| 9 | P2 | Separar `subsanaciones/app.js` por partes, después del paso 5 | L | Mismas pruebas, sin cambios visibles |
| 10 | P3 | Una sola `esc()`; estilos comunes entre secciones | M | Capturas iguales |
| 11 | P3 | Mapa completo: 18 MB al abrir. Decidir si se aligera o se retira | M | Decisión de Diego |

No aplica por ahora: cambiar de framework, backend propio, microservicios, varios servidores. El tamaño del equipo y de los datos no lo pide.
