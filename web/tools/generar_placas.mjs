// Placas oficiales de Medellín para ubicar direcciones justo en su sitio (js/placas.js). Correr desde web/:
//   node tools/generar_placas.mjs [copia.tsv]     (si la copia no existe, la baja y la deja ahí; ~480.000 placas)
// Fuente: Nomenclatura Domiciliaria, Alcaldía de Medellín · GeoMedellín, Subsecretaría de Catastro (CC BY-SA 4.0), en la
// copia pública de ArcGIS Online de julio de 2023: el servidor de la Alcaldía rechaza las descargas por consola.
// Escribe public/data/rapido/placas/<grupo>.js: { 'CL 80B': { '90A': 'placa lat lng placa lat lng …' } }, todo en enteros
// y como diferencia con el anterior (lat = 6 + n/1e5, lng = -75 - n/1e5).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

globalThis.window = globalThis;
createRequire(import.meta.url)('../public/js/placas.js');
const { grupoDe } = globalThis.placasOficiales;

const URL_CAPA = 'https://services5.arcgis.com/YhTWUwP5Hkje7zsA/arcgis/rest/services/Nomenclatura_Medellin/FeatureServer/18/query?';
const copia = process.argv[2] || path.join(os.tmpdir(), 'nomenclatura_medellin.tsv');

async function pedir(p) {
  for (let i = 1; ; i++) {
    try {
      const j = await (await fetch(URL_CAPA + new URLSearchParams({ f: 'json', ...p }), { signal: AbortSignal.timeout(60000) })).json();
      if (j.error) throw new Error(j.error.message);
      return j;
    } catch (e) {
      if (i === 5) throw e;
      await new Promise((r) => setTimeout(r, 4000 * i));
    }
  }
}
async function bajar() {
  const total = (await pedir({ where: '1=1', returnCountOnly: true })).count;
  const max = (await pedir({ where: '1=1', outFields: 'FID', orderByFields: 'FID DESC', resultRecordCount: 1, returnGeometry: false })).features[0].attributes.FID;
  const partes = [];
  let sig = 0;
  // Cuatro a la vez, por rangos de 2.000 (el tope del servicio)
  await Promise.all([1, 2, 3, 4].map(async () => {
    while (sig < max) {
      const desde = sig; sig += 2000;
      const j = await pedir({ where: `FID>${desde} AND FID<=${desde + 2000}`, outFields: 'VIA,PLACA,CODIGO_COM', outSR: 4326, geometryPrecision: 6, orderByFields: 'FID' });
      partes[desde / 2000] = j.features.map(({ attributes: a, geometry: g }) => [a.VIA, a.PLACA, a.CODIGO_COM, g && g.y, g && g.x].map((v) => v ?? '').join('\t'));
    }
  }));
  const filas = partes.flat();
  if (filas.length !== total) throw new Error(`Se bajaron ${filas.length} de ${total}`);
  fs.writeFileSync(copia, filas.join('\n') + '\n');
}
if (!fs.existsSync(copia)) await bajar();

const dist = (a, b) => Math.hypot((a[0] - b[0]) * 110574, (a[1] - b[1]) * 110650);
const mediana = (v) => v.sort((a, b) => a - b)[v.length >> 1];
const vias = {};
let leidas = 0, fuera = 0;
for (const l of fs.readFileSync(copia, 'utf8').split(/\r?\n/)) {
  if (!l) continue;
  leidas++;
  const [via, placa, , y, x] = l.split('\t');
  // "101C-27 (0104)": el interior no cuenta. "X CR 63 LT 0001" es un lote sin placa: no sirve para buscar
  const p = /^(\d+[A-Z]*(?: (?:SUR|ESTE))?)-(\d+)/.exec(placa), v = /^(CL|CR|DG|TV|CQ) \d+[A-Z]*(?: (?:SUR|ESTE))?$/.test(via);
  if (!p || !v || !+y) { fuera++; continue; }
  const cuadra = ((vias[via] = vias[via] || {})[p[1]] = vias[via][p[1]] || {});
  (cuadra[+p[2]] = cuadra[+p[2]] || []).push([+y, +x]);
}
const grupos = {};
let placas = 0, sueltas = 0;
for (const via of Object.keys(vias).sort()) for (const cruce of Object.keys(vias[via]).sort()) {
  const cuadra = vias[via][cruce], todos = Object.values(cuadra).flat();
  const centro = [mediana(todos.map((p) => p[0])), mediana(todos.map((p) => p[1]))];
  let antes = [0, 0, 0];
  const out = [];
  for (const n of Object.keys(cuadra).map(Number).sort((a, b) => a - b)) {
    // Placa repetida (interiores, o mal digitada en otro barrio): el punto más cercano al centro de su cuadra
    const pt = cuadra[n].reduce((a, b) => (dist(b, centro) < dist(a, centro) ? b : a));
    // Sola y a más de 1 km del resto de su cuadra: está mal en la fuente
    if (todos.length > 2 && dist(pt, centro) > 1000) { sueltas++; continue; }
    const e = [n, Math.round((pt[0] - 6) * 1e5), Math.round((-75 - pt[1]) * 1e5)];
    out.push(e[0] - antes[0], e[1] - antes[1], e[2] - antes[2]);
    antes = e; placas++;
  }
  const g = grupoDe(via);
  if (out.length) ((grupos[g] = grupos[g] || {})[via] = grupos[g][via] || {})[cruce] = out.join(' ');
}
const dir = path.join(import.meta.dirname, '..', 'public', 'data', 'rapido', 'placas');
fs.mkdirSync(dir, { recursive: true });
let kb = 0;
for (const [g, d] of Object.entries(grupos)) {
  const t = '// Nomenclatura Domiciliaria · Alcaldía de Medellín, GeoMedellín (CC BY-SA 4.0), copia de julio de 2023. Generado con tools/generar_placas.mjs, no editar a mano.\n' +
    `(window.placasDatos = window.placasDatos || {})['${g}'] = ${JSON.stringify(d)};\n`;
  fs.writeFileSync(path.join(dir, g + '.js'), t);
  kb += t.length / 1024;
}
console.log(`${leidas} filas · ${placas} placas · ${fuera} sin placa · ${sueltas} descartadas por estar lejos de su cuadra · ${Object.keys(grupos).length} archivos, ${Math.round(kb)} kB`);
