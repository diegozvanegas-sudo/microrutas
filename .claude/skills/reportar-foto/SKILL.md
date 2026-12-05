---
name: reportar-foto
description: Analiza fotos de campo de la interventoría (marca de agua con fecha, hora y coordenadas) y devuelve el texto listo para WhatsApp con la plantilla que corresponde (hallazgos de corte, árboles, EPP en operación, aseo) y el lote donde se tomó. Usar cuando el usuario pase fotos y pida «el copy», «el reporte» o «analiza esta foto».
---

# Reportar foto

1. **Reglas y plantillas:** lee `datos/contrato/analizador_fotos/INSTRUCCIONES.md` y síguelo al pie de la letra (es el mismo texto del proyecto de Claude.ai del celular). Si no existe, o si `web/src/subsanaciones/hallazgos.js` es más nuevo, primero corre en `web/`: `node tools/generar_instrucciones_fotos.mjs`.
2. **Lote:** con las coordenadas de la marca de agua corre en `web/`: `node tools/lote_por_foto.mjs <lat> <lon>` (acepta «6.27290N 75.58922W»). `dentro` = la foto cae dentro del lote; `cerca` = los más cercanos con su distancia en metros al borde. Da lote, microrruta, cuadrilla y dirección de la programación; si nada queda a menos de ~50 m, dilo.
3. **Entrega:** el texto copiable en un bloque de código y debajo 2-4 viñetas: de dónde salió la dirección, lote, fecha/hora/coordenadas y qué debe confirmar el usuario. Un reporte por novedad; fotos del mismo punto y hora son un solo reporte.
4. Solo lee: no guarda visitas ni cambia nada de la app. Si el usuario quiere registrarlo, se hace en Subsanaciones o en el Mapa rápido.
