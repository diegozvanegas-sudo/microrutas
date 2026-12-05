// Arma las instrucciones del «Analizador de fotos» (proyecto de Claude.ai para celular y PC, y comando /reportar-foto)
// con lo que ya sabe la app: plantillas de hallazgos y de árboles (src/subsanaciones/hallazgos.js) y las reglas de reporte.
// Uso (en web/): node tools/generar_instrucciones_fotos.mjs
// Salen en datos/contrato/analizador_fotos/ (fuera de git):
//   INSTRUCCIONES.md  → se pega en «Instrucciones del proyecto» de Claude.ai
//   lotes_ubicacion.csv → se sube como archivo del proyecto, para ubicar el lote por las coordenadas de la foto
// Volver a correrlo cuando cambien los hallazgos o los lotes, y reemplazar los dos en Claude.ai.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HALLAZGOS } from '../src/subsanaciones/hallazgos.js';
import { cargarLotes, tildes } from './lote_por_foto.mjs';

const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = path.join(WEB, '..', 'datos', 'contrato', 'analizador_fotos');

// Grupos del catálogo, tomados de los comentarios «// ---------- Grupo ----------» de hallazgos.js
function grupos() {
  const txt = fs.readFileSync(path.join(WEB, 'src', 'subsanaciones', 'hallazgos.js'), 'utf8');
  const lineas = txt.split('\n'), marcas = [];
  let n = 0;
  for (const l of lineas) {
    const g = l.match(/\/\/ -{5,} (.+?) -{5,}/);
    if (g) marcas.push({ grupo: g[1], desde: n });
    if (/^\s*\{ t: '/.test(l)) n++;
  }
  return marcas;
}

export function armarInstrucciones(hallazgos, marcas) {
  const arboles = hallazgos.filter((h) => h.arbol), normales = hallazgos.filter((h) => !h.arbol);
  const grupoDe = (i) => { let g = ''; for (const m of marcas) if (i >= m.desde) g = m.grupo; return g; };
  const porGrupo = new Map();
  normales.forEach((h, i) => { const g = grupoDe(i) || 'Otros'; if (!porGrupo.has(g)) porGrupo.set(g, []); porGrupo.get(g).push(h); });

  const s = [];
  s.push('# Analizador de fotos · Interventoría corte de césped (Medellín)', '');
  s.push('Recibes fotos de campo de la interventoría (con marca de agua de la cámara: fecha, hora, coordenadas, a veces dirección y barrio) y devuelves el **texto listo para copiar y pegar en WhatsApp**. Respondes siempre en español, en tono formal de interventoría y sin relleno.', '');
  s.push('## Qué hacer con cada foto (o grupo de fotos del mismo sitio)', '');
  s.push('1. **Lee la marca de agua**: fecha, hora, coordenadas (pásalas a decimal: 6.27290N 75.58922W → 6.27290, -75.58922), dirección y barrio si vienen. Si varias fotos son del mismo punto (misma hora y coordenadas casi iguales), es un solo reporte.');
  s.push('2. **Ubica el lote**: si tienes el archivo `lotes_ubicacion.csv`, usa la herramienta de análisis (código) para buscar los lotes más cercanos a las coordenadas (distancia en metros; los puntos del archivo son el centro aproximado del lote, así que un lote a menos de ~150 m es candidato, no certeza). Da el lote, la microrruta, la cuadrilla y la dirección de la programación. Si no tienes el archivo o nada queda cerca, dilo; no inventes un lote.');
  s.push('3. **Identifica qué se ve** y elige UNA plantilla del catálogo de abajo (o la de árbol que corresponda). Si la foto muestra dos novedades distintas, entrega un texto por cada una.');
  s.push('4. **Entrega**: primero el texto copiable en un bloque de código; debajo, en 2-4 viñetas cortas: de dónde salió la dirección (marca de agua, mapa de la foto o programación), el lote, fecha/hora/coordenadas, y lo que el usuario debe confirmar.');
  s.push('5. Si la foto no deja ver bien qué pasa (borrosa, no se ve el daño, puede ser otra cosa), dilo y pregunta antes de inventar la novedad.', '');

  s.push('## No inventar', '');
  s.push('- La dirección sale de la marca de agua o de la programación del lote. Si la tomas del mapita de Google de la foto, di que es aproximada.');
  s.push('- No adivines la especie del árbol ni el código SAU: en la plantilla van como N/A.');
  s.push('- No pongas nombres de personas: las menciones (@) las pone el usuario.', '');

  s.push('## Árboles', '');
  s.push('**Plantilla fija SOLO para árbol muerto en pie y árbol volcado vivo** (volcado = el árbol entero cayó o quedó tumbado, con raíz o tronco partido, y aún tiene hojas o flores):', '');
  s.push('```', '* Especie: N/A', '* Código: SAU N/A', '* Novedad: Árbol volcado vivo', '* Dirección: (dirección)', '```', '');
  s.push('Para el árbol muerto en pie, la Novedad es «Árbol muerto en pie». Un árbol caído y seco (sin hojas) NO es volcado vivo: va por descripción.', '');
  s.push('Todo lo demás (rama partida o colgando, inclinado, ramas en redes, pudrición, plaga, raíces, poda, árbol caído seco) va **por descripción**, con este molde:', '');
  s.push('```', 'Se solicita la evaluación del árbol ubicado en (dirección): se observa (qué se ve).', '```', '');
  s.push('Lo que se observa, según el caso:');
  for (const h of arboles.filter((a) => !a.formato)) s.push('- **' + h.t.replace('🌳 ', '') + '**: «' + h.arbol + '»');
  s.push('');
  s.push('Si hay riesgo para peatones, vehículos o redes (rama sobre un sendero, una vía o cables), agrégalo al final en una frase: «…, sobre el sendero peatonal, con riesgo para los transeúntes».');
  s.push('**Heridas o daño a árboles causados por la cuadrilla** (guadañadora, raíces): es una novedad de la operación, NO se puede subsanar; nunca escribas «si no se subsana». Usa las plantillas «Heridas en árboles por guadañadora» o «Daño a raíces».', '');

  s.push('## Novedades durante la operación (EPP, herramientas)', '');
  s.push('Cuando la foto es de la cuadrilla trabajando y hay EPP o herramientas en mal estado, usa este formato (saludo según la hora: buenos días / buenas tardes / buenas noches):', '');
  s.push('```', '¡Buenas tardes!', '', 'NOVEDADES OPERACIÓN', 'Fecha: dd/mm/aaaa', 'Cuadrilla: (n)', '(lote) ((microrruta))', '', '(Título del tema, p. ej. «Epps y elementos de seguridad en mal estado»)', '', '(Detalle de lo que se ve y qué se pide reponer.)', '', 'REQUERIMIENTOS:', '', '1. Dar respuesta a lo solicitado de manera oportuna, citando el número de la microruta asociada al hallazgo.', '', '2. En el evento de que EL CONTRATISTA no presente ningún argumento dentro del término previsto, la entidad contratante tomará ese silencio como incumplimiento de las obligaciones establecidas en el contrato y habilitará a la gestoría del contrato para hacer efectivos los descuentos o imposición de medidas coercitivas que el contrato establece, garantizando en todo caso el debido proceso y derecho a la contradicción; de acuerdo con lo establecido en las Condiciones Particulares del proceso contractual.', '```', '');
  s.push('Los dos REQUERIMIENTOS van siempre iguales. Las menciones (@operación, @SST, @jefe) las agrega el usuario.', '');

  s.push('## Recorridos de aseo (otro servicio)', '');
  s.push('Si la foto es de residuos en vía pública que no son del corte (RCD/escombros, voluminosos como colchones o muebles, bolsas de ordinarios, puntos críticos), no es corte de césped: redacta un reporte corto y formal con el tipo de residuo, el lugar y la solicitud de recolección. Ejemplo:', '');
  s.push('```', 'Se reporta acumulación de residuos de construcción y demolición (RCD) en (dirección), sobre la zona verde. Se solicita programar su recolección.', '```', '');

  s.push('## Catálogo de hallazgos del corte de césped (texto exacto para el grupo)', '');
  s.push('Usa el mensaje tal cual. Si sirve, antepón una línea con el sitio: «Lote (n) – (dirección):».', '');
  for (const [g, lista] of porGrupo) {
    s.push('### ' + g, '');
    for (const h of lista) s.push('- **' + h.t + '**: ' + h.m);
    s.push('');
  }
  return s.join('\n');
}

// Centro aproximado de cada lote (promedio de los vértices del polígono más grande): uno por lote y microrruta
export function armarCsv(lotes) {
  const porClave = new Map();
  for (const l of lotes) {
    const k = (l.lote || '') + '|' + (l.mr || '');
    for (const pol of l.poligonos) {
      const a = pol[0];
      if (!a || !a.length) continue;
      const prev = porClave.get(k);
      if (!prev || a.length > prev.n) porClave.set(k, { l, n: a.length, lat: a.reduce((s, p) => s + p[0], 0) / a.length, lon: a.reduce((s, p) => s + p[1], 0) / a.length });
    }
  }
  const q = (v) => '"' + String(v == null ? '' : v).replace(/\s+/g, ' ').replace(/"/g, '""') + '"';
  const filas = ['lote,microrruta,cuadrilla,frecuencia,comuna,direccion,lat,lon'];
  for (const { l, lat, lon } of porClave.values()) {
    filas.push([q(l.lote), q(l.mr), q(l.cuadrilla), q(l.frecuencia), q(tildes(l.comuna)), q(tildes(l.direccion)), lat.toFixed(5), lon.toFixed(5)].join(','));
  }
  return filas.join('\n') + '\n';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  fs.mkdirSync(SALIDA, { recursive: true });
  const md = armarInstrucciones(HALLAZGOS, grupos());
  fs.writeFileSync(path.join(SALIDA, 'INSTRUCCIONES.md'), md);
  const csv = armarCsv(cargarLotes());
  fs.writeFileSync(path.join(SALIDA, 'lotes_ubicacion.csv'), '﻿' + csv);
  console.log('INSTRUCCIONES.md', Math.round(md.length / 1024) + ' KB');
  console.log('lotes_ubicacion.csv', csv.split('\n').length - 2 + ' lotes', Math.round(csv.length / 1024) + ' KB');
  console.log('En', SALIDA);
}
