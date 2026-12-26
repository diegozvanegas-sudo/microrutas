# Pendientes del frontend

Rama `arreglos-frontend`, en local y sin subir. Empezó el 25/12/2026. Máximo 3 rondas de revisión.

**Estados:** ✅ arreglada · 🟡 decisión de Diego (cuenta como cerrada) · ⬜ abierta

**Gravedad:** *grave* = pierde datos, seguridad o una función principal rota · *media* = estorba de verdad o tiene otra vía

## Antes de la ronda 1

| Estado | Gravedad | Falla | Dónde |
| --- | --- | --- | --- |
| ✅ | Grave | Si la base se demoraba al guardar una visita, no quedaba en la cola del equipo | `web/src/api.js` |
| ✅ | Media | ⭐ Por defecto del mapa podía borrar el aviso de abajo | `web/src/mapa/defecto.js` |
| ✅ | Media | 9 confirmaciones usaban la ventana del navegador, que no sale en algunos celulares | `web/src/subsanaciones/ui.js` y 7 secciones |
| ✅ | Media | Zona de toque corrida en las barras de Análisis de lotes | `web/src/analisis/graficos.js` |

Los 26 hallazgos anteriores, ya corregidos, están en `REVISION_INTERFAZ.md`.

## Ronda 1

### Funcionamiento: Subsanaciones, Mapa, Diario y Revisión

| N.º | Estado | Gravedad | Falla | Dónde (`web/src/`) |
| --- | --- | --- | --- | --- |
| 1 | ✅ | Grave | Cerrar una visita mientras guarda: la respuesta cierra la siguiente y borra lo escrito | `subsanaciones/app.js` |
| 2 | ✅ | Grave | El enlace de las fotos puede quedar en otra visita | `subsanaciones/app.js` |
| 3 | ✅ | Grave | Despacho: la respuesta lenta de la base borra lo que se está escribiendo | `revision/despacho.js` |
| 4 | ✅ | Grave | Una pre-ruta cambiada sin señal se pierde al recargar | `subsanaciones/app.js` |
| 5 | ✅ | Grave | LV y RyT: cambiar de revisión mientras suben las fotos cruza las dos | `revision/main.js` |
| 6 | ✅ | Media | Un PDF de fotos que falla bloquea los siguientes | `evidencia_cola.js` |
| 7 | ✅ | Media | Una baja ya hecha o un cambio rechazado no sale nunca de la cola | `subsanaciones/app.js` |
| 8 | ✅ | Media | «Varios lotes» no guarda en el equipo si no hay señal | `subsanaciones/app.js` |
| 9 | ✅ | Media | Si «Eliminar» falla, se borra la edición de la revisión sin subir | `revision/main.js` |
| 10 | ✅ | Media | Informe diario: se pueden sobrescribir actividades del otro equipo | `diario/informe.js` |
| 11 | ✅ | Media | Auditoría: una consulta fallida congela el avance y la fila | `subsanaciones/auditoria.js` |
| 12 | 🟡 | Media | **Decisión de Diego:** las visitas sin subir de una persona se suben a nombre de otra si cambian de cuenta en el mismo equipo | `subsanaciones/main.js` |

### Interfaz: el resto de secciones

| N.º | Estado | Gravedad | Falla | Dónde (`web/`) |
| --- | --- | --- | --- | --- |
| 13 | ✅ | Grave | Instrumentos: «Vaciar lista» borra todo sin preguntar | `src/instrumento/lote_ui.js` |
| 14 | ✅ | Grave | Descuentos: «Quitar» un lote borra su dibujo y sus fotos sin preguntar | `src/descuentos/main.js` |
| 15 | ✅ | Grave | Despacho: la × de una volqueta borra la fila de una | `src/revision/despacho.js` |
| 16 | ✅ | Grave | Espartillos y Cercanía: elegir un Excel reemplaza la programación de todos sin preguntar | `src/espartillos/main.js`, `src/optimizar/main.js` |
| 17 | ✅ | Grave | Descuentos en celular: el pie fijo tapa casi media pantalla | `src/descuentos/estilos.css` |
| 18 | ✅ | Media | Horas en celular: al deslizar la tabla no se sabe de quién es la fila | `src/horas/estilos.css` |
| 19 | ✅ | Media | Tramos: el campo Zona no sugiere nada (id repetido) | `tramos.html` |
| 20 | ✅ | Media | Base: las frases largas se cortan en celular | `src/base/main.js` |
| 21 | ✅ | Media | Ventanas de Base, Informe y Horarios sin pie fijo | hojas de estilo de cada una |
| 22 | ✅ | Media | Cronogramas: «Zona N» con poco contraste | `src/cronogramas/estilos.css` |
| 23 | ✅ | Media | Cronogramas: el motivo de «aproximado» no se lee en celular | `src/cronogramas/main.js` |
| 24 | ✅ | Media | Envíos programados: «Cancelar» borra el adjunto sin preguntar | `src/whatsapp/` |
| 25 | ✅ | Media | Descuentos: puntos del dibujo muy pequeños para el dedo | `src/descuentos/` |
| 26 | ✅ | Media | Requerimiento y Radicar: botones bajos y pegados | `src/requerimiento/estilos.css` |
| 27 | ✅ | Media | Radicar: rótulos sin unir a su campo | `src/radicar/main.js` |
| 28 | ✅ | Media | Requerimiento: el texto del ANS se corta | `src/requerimiento/estilos.css` |
| 29 | ✅ | Media | Revisión: las tarjetas no responden al teclado | `src/revision/main.js` |
| 30 | ✅ | Media | Pendientes: no se edita con teclado y la casilla es pequeña | `src/diario/pendientes.js` |
| 31 | ✅ | Media | Informe y Revisión: quitar una actividad u operario no se puede deshacer | `src/diario/informe.js`, `src/revision/main.js` |
| 32 | ✅ | Media | Cercanía en celular: «Ver días» queda fuera de la vista | `src/optimizar/main.js` |
| 33 | ✅ | Media | Contrato: «Abrir WhatsApp» con poco contraste | `src/contrato/estilos.css` |
| 34 | ✅ | Media | Instrumentos: campos sin rótulo | `instrumento.html` |

### Funcionamiento: el resto de secciones

| N.º | Estado | Gravedad | Falla | Dónde (`web/src/`) |
| --- | --- | --- | --- | --- |
| 35 | ✅ | Grave | PQR respondido sin señal: si se reabre y se vuelve, ya no se sube | `pqr/main.js` |
| 36 | ✅ | Grave | Análisis: la marca se guarda en el polígono que no está en pantalla | `analisis/main.js` |
| 37 | ✅ | Grave | Descuentos: cambiar de documento mientras suben las fotos guarda el equivocado | `descuentos/main.js` |
| 38 | ✅ | Media | Descuentos: una foto agregada mientras llegan las guardadas se pierde | `descuentos/main.js` |
| 39 | ✅ | Media | Requerimiento: al reintentar anexos se duplica una imagen y se pierde otra | `requerimiento/listos_ui.js` |
| 40 | ✅ | Media | Cruce: quitar un reporte sin señal dice «quitado» y luego reaparece | `cruce/guardado.js` |
| 41 | ✅ | Media | Tramos: la segunda edición mientras sube la primera se pierde | `tramos/main.js` |
| 42 | ✅ | Media | Horas: cambiar la tolerancia borra las horas escritas a mano | `horas/main.js` |
| 43 | ✅ | Media | Requerimiento y Radicar: «Nuevo» borra el borrador sin preguntar | `requerimiento/main.js`, `radicar/main.js` |
| 44 | ✅ | Media | PQR: la lectura de una foto puede escribir en otro PQR | `pqr/main.js` |
| 45 | ✅ | Media | Programar WhatsApp: cerrar durante la subida esconde el error | `whatsapp/programar.js` |
| 46 | ✅ | Media | Base: la zona vuelve a «Cualquier zona» después de agregar | `base/main.js` |
| 47 | ✅ | Media | Preguntar: un fallo de red detiene la actualización automática | `preguntar/main.js` |
| 48 | ✅ | Media | Descuentos: agregar o quitar un lote pisa los textos escritos a mano | `descuentos/main.js` |

### Decisiones de Diego (cuentan como cerradas)

- 🟡 **Visitas sin subir y cambio de cuenta (12):** hoy lo pendiente de una persona se sube a nombre de quien entre después en ese equipo. ¿Se sube solo lo propio, o se avisa al salir?
- 🟡 **Pre-ruta vieja sin subir:** si estuvo días sin señal, al subir puede reemplazar una más nueva que la misma persona hizo en otro equipo. ¿Gana siempre la más nueva? Lo mismo pasa con un punto crítico editado sin señal.
- 🟡 **Visitas que ya se hayan duplicado (61):** el arreglo evita las nuevas, pero las que ya estén en la base siguen ahí. ¿Se buscan los pares (mismo lote, fecha y persona) para que usted decida cuáles borrar?

Notas: en la 17, el pie de Descuentos no quedaba fijo en Chrome, así que no tapaba tanto como se decía; igual quedó compacto. En iPhone no se probó.

## Ronda 2

| N.º | Estado | Gravedad | Falla | Dónde (`web/src/`) |
| --- | --- | --- | --- | --- |
| 49 | ✅ | Grave | Descuentos: guardar mientras llegan las imágenes guardadas podría borrarlas | `descuentos/main.js` |
| 50 | ✅ | Media | Programación del día: elegir un Excel reemplaza la de todos sin preguntar | `subsanaciones/app.js` |
| 51 | ✅ | Media | Programación del día · Lote: dice que el cambio queda «en este equipo», pero cambia la de todos | `subsanaciones.html`, `subsanaciones/app.js` |
| 52 | ✅ | Media | Una caída pasajera de la base (502, 503) se muestra como «no aceptó el cambio» y ofrece descartar una visita buena | `api.js`, `subsanaciones/app.js` |
| 53 | ✅ | Media | Mapa: si fallan las lecturas, al volver la señal no se piden otra vez | `mapa/main.js` |
| 54 | ✅ | Media | Mapa: al volver la señal no suben los tramos y puntos dibujados hasta recargar | `mapa_rapido.html` |
| 55 | ✅ | Media | Mapa: dos veces Esc podrían cerrar la ventana mientras guarda | `mapa/rapido.js` |
| 56 | ✅ | Grave | Tramos: el arreglo 41 dejó sin subir los cambios hasta recargar (regresión, nunca se publicó) | `tramos/main.js` |
| 57 | ✅ | Media | Radicar: tras recargar, «Nueva PQR» sigue borrando el borrador sin preguntar | `radicar/main.js` |
| 58 | ✅ | Media | Instrumentos: al armar las filas de otro día se arrastran enlaces, «No» y fecha del anterior | `instrumento/lote_ui.js`, `instrumento/main.js` |
| 59 | ✅ | Media | Horas: llegar poco antes del inicio del turno contaba casi un día de extra. Ahora se toma la llegada más cercana a la hora final, como el TOTAL del Excel (un extra real de más de 12 h daría 0) | `horas/cruce.js`, `horas/distribucion.js` |

## Ronda 3 (última)

| N.º | Estado | Gravedad | Falla | Dónde (`web/src/`) |
| --- | --- | --- | --- | --- |
| 60 | ✅ | Media | Instrumentos: un formulario a medias de otro día queda con la fecha de hoy y el enlace de fotos viejo | `instrumento/main.js`, `instrumento/lote.js` |
| 61 | ✅ | Grave | Corregir o subsanar sin señal una visita recién subida (sin haber actualizado la lista) crea otra visita, y la vieja puede quedar PENDIENTE. **Ya pasa en la versión publicada** | `subsanaciones/cola_visitas.js` |

## Cierre

Las 3 rondas se hicieron. De las 61 fallas graves y medias, 60 están arregladas y 1 es decisión de Diego; ninguna quedó abierta.

**Sin probar:** la base y Drive reales, celulares físicos, Safari y lectores de pantalla.
