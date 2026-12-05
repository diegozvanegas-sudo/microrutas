---
name: informe-fotos
description: Arma el informe mensual de registro fotográfico (operación y posoperación) desde un .zip de fotos de campo: elige solo las buenas, sin novedades ni repetidas, las deja en 2 carpetas y genera el PDF con la plantilla del informe anterior. Usar cuando el usuario pase un .zip de fotos y pida «las mejores fotos», «el registro fotográfico» o «el informe de fotos».
---

# Informe fotográfico (solo PC)

Herramientas en `web/tools/informe_fotos/` (correr con `python -I`, desde esa carpeta). Plantilla privada: `datos/contrato/plantillas/registro_fotografico_agosto2026.pdf` (portada en la pág. 1, hoja membreteada en blanco en la última). Carpeta de trabajo: el scratchpad de la sesión, nunca el repositorio.

## Antes de empezar, preguntar (una sola vez)
- El .zip (si no lo dice, buscar el más reciente en Descargas y confirmarlo) y **el periodo**: qué días entran. Avisar si el zip trae días de otro mes.
- La fecha de la portada (por defecto, hoy) y el nombre del PDF (por defecto `RF CC CW394406 <MES> <AÑO>.pdf`).

## Pasos
1. `python -I preparar.py <zip> <trabajo>` → miniaturas, `grupos.json` (momentos: mismas fotos con < 20 s) y hojas `hojas/hNN.jpg`. Descarta solo verticales (número del lote), rojas y oscuras; la nitidez no descarta.
2. **Mirar todas las hojas** y anotar los momentos candidatos de cada sección (solo los días del periodo).
3. Para los momentos de operación (pocos y valiosos): `python -I detalle.py <trabajo> <ids> det` y elegir las mejores fotos de cada uno («187-2»).
4. Escribir `seleccion.json` (`{"op": [...], "post": [...]}`: momentos, «momento-n» o nombre de archivo) y revisarla en grande: `python -I detalle.py <trabajo> --grande seleccion.json revision`. Mirar cada foto con los criterios de abajo y quitar lo que no cumpla.
5. `python -I armar.py <zip> <trabajo> seleccion.json "<Descargas>/<carpeta nueva>" <plantilla> <dd/mm/aaaa> "<nombre>.pdf"` → «1 Durante la operacion», «2 Posoperacion» (originales, numeradas en el orden del PDF) y el PDF. Si la carpeta existe se detiene: usar otro nombre, **nunca borrar**.
6. Renderizar las páginas del PDF (pymupdf, ~45 dpi en una sola hoja) y mirarlas antes de entregar.

## Criterios
**Operación buena:** cuadrilla trabajando con EPP completo (overol, casco, careta, guantes en buen estado); guadañador con malla de protección; señalización y PMT en pie; mamparas con el contrato visible; combustible con su rótulo; carnés **con foto visible**; vehículo de recolección.
**Posoperación buena:** lote cortado parejo, bordes y alrededor de árboles hechos, sin residuos de corte, sin basura, foto abierta del lote (no de cerca).
**Fuera siempre:**
- Toda novedad del catálogo (`web/src/subsanaciones/hallazgos.js`): pasto alto o disparejo, bordes y taludes sin cortar, residuos o bolsas sin recoger, basura (botellas, icopor, bolsas), escombro, árboles caídos o con heridas, EPP o herramientas en mal estado, herramientas o señales tiradas, personal sentado o sin EPP, carros parqueados en la zona de trabajo, carné sin foto.
- **Repetidas:** del mismo sitio y momento (o el mismo tramo minutos después) queda una sola, la más clara. Tampoco dos fotos casi iguales de la misma mampara o rótulo.
- Movidas, oscuras, tapadas por el dedo, números de lote y fotos de otro servicio (aseo, RCD).

## Al entregar
Dónde quedó (carpeta y PDF), cuántas por sección y páginas, qué se descartó por novedad y por repetida (por tipo, no foto a foto), qué no se pudo verificar y qué debe revisar el usuario (mes, contrato de la portada, carnés con nombres del personal). No se sube nada ni se borra nada.
