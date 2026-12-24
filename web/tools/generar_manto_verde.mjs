// 🌱 Manto Verde. Correr desde web/ cuando cambien datos/origen/manto_verde.json, mapa_rapido.html o lotes_4.js
// (siempre después de generar_mapa_rapido.mjs y detalle_sector.mjs):   node tools/generar_manto_verde.mjs
// Salidas: manto_verde.html, public/data/rapido/manto_4.js y manto_resumen.js. Los lotes sin revisar quedan idénticos a
// lotes_4.js y ningún archivo del Mapa rápido se escribe. Los dibujos se arman con tools/manto_verde/.
// Lo que pinta la interventoría va aparte, en datos/origen/manto_pintado.json, y se suma tal cual como parte nueva.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DATA, leerData } from './lotes.mjs';
import { mantoHtml } from './manto_html.mjs';

const WEB = path.join(import.meta.dirname, '..');
const KY = 111194.9, KX = KY * Math.cos(6.28 * Math.PI / 180);

export function leerLotes(texto) {
  let d;
  new Function('cargarLotes', texto)((c, datos) => { d = datos; });
  return d;
}
const codificar = (pol) => pol.map((r) => {
  let px = 0, py = 0;
  return r.flatMap(([lon, lat]) => { const x = Math.round(lon * 1e6), y = Math.round(lat * 1e6), o = [x - px, y - py]; px = x; py = y; return o; });
});
export const decodificar = (r) => { let x = 0, y = 0; const o = []; for (let i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; o.push([x / 1e6, y / 1e6]); } return o; };
const areaAnillo = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] * r[i][1] - r[i][0] * r[j][1]) * KX * KY; return Math.abs(s) / 2; };
export const areaPol = (pol) => areaAnillo(pol[0]) - pol.slice(1).reduce((a, h) => a + areaAnillo(h), 0);
const centro = (r) => r.reduce((a, p) => [a[0] + p[0] / r.length, a[1] + p[1] / r.length], [0, 0]);

// Suma lo pintado a mano a los dibujos: { <microrruta>: { nota, partes: [[[lon, lat], …], …] } }
export function conPintado(manto, pintado) {
  const microrrutas = { ...manto.microrrutas };
  for (const [mr, p] of Object.entries(pintado)) {
    const d = microrrutas[mr];
    if (!d) throw new Error('manto_pintado.json: ' + mr + ' no está en manto_verde.json');
    const partes = p.partes.map((r) => ({ nueva: 1, g: [r] }));
    microrrutas[mr] = { ...d, nota: p.nota || d.nota, fuente: d.fuente + ' + pintado por la interventoría',
      area: Math.round(d.area + partes.reduce((a, x) => a + areaPol(x.g), 0)), partes: [...d.partes, ...partes] };
  }
  return { ...manto, microrrutas };
}
export function leerManto() {
  const lee = (n) => JSON.parse(fs.readFileSync(path.join(WEB, '..', 'datos', 'origen', n), 'utf8'));
  return conPintado(lee('manto_verde.json'), lee('manto_pintado.json'));
}

export function armar(base, manto, programacion) {
  const mrs = manto.microrrutas, lotes = [], antes = [], revisadas = [], porMr = {};
  for (const l of base.lotes) (porMr[l.m] ??= []).push(l);
  for (const l of base.lotes) if (!mrs[l.m]) lotes.push(l);
  for (const [mr, d] of Object.entries(mrs)) {
    const viejos = porMr[mr];
    if (!viejos) throw new Error('manto_verde.json: ' + mr + ' no está en lotes_4.js');
    const oficiales = viejos.filter((l) => !l.u);
    const h = Math.round(oficiales.reduce((a, l) => a + l.g.reduce((b, p) => b + areaPol(p.map(decodificar)), 0), 0));
    const v = { e: d.estado, t: d.nota, f: d.fuente, a: d.area, h, d: programacion[mr]?.area };
    for (const parte of d.partes) {
      const c = centro(parte.g[0]), q = { ...viejos[0] };
      // El texto «Este sector» es el del polígono anterior más cercano; lo nuevo no tiene
      const cerca = oficiales.map((l) => { const k = centro(decodificar(l.g[0][0])); return [Math.hypot(k[0] - c[0], k[1] - c[1]), l.x]; }).sort((a, b) => a[0] - b[0])[0];
      delete q.u; delete q.x;
      if (!parte.nueva && cerca && cerca[1] !== undefined) q.x = cerca[1];
      lotes.push({ ...q, a: String(Math.round(areaPol(parte.g))), v: parte.nueva ? { ...v, n: 1 } : v, g: [codificar(parte.g)] });
    }
    viejos.forEach((l) => antes.push(l.g));
    revisadas.push({ m: mr, l: viejos[0].l && viejos[0].l !== 'NA' ? viejos[0].l : '', e: d.estado });
  }
  return { datos: { t: base.t, lotes }, antes, resumen: { cuadrilla: manto.cuadrilla, total: Object.keys(porMr).filter((m) => /^Z\d/.test(m)).length, actualizado: manto.actualizado, revisadas } };
}

export function escribirHtml() {
  const destino = path.join(WEB, 'manto_verde.html'), nuevo = mantoHtml(fs.readFileSync(path.join(WEB, 'mapa_rapido.html'), 'utf8'));
  if (!fs.existsSync(destino) || fs.readFileSync(destino, 'utf8').replace(/\r\n/g, '\n') !== nuevo) fs.writeFileSync(destino, nuevo);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = path.join(DATA, 'rapido');
  const manto = leerManto();
  const r = armar(leerLotes(fs.readFileSync(path.join(dir, 'lotes_4.js'), 'utf8')), manto, leerData('direcciones_lotes.js', 'direccionesLotes'));
  fs.writeFileSync(path.join(dir, 'manto_4.js'), 'window.mantoAntes=' + JSON.stringify(r.antes) + ';\ncargarLotes("4",' + JSON.stringify(r.datos) + ');\n');
  fs.writeFileSync(path.join(dir, 'manto_resumen.js'), '// Generado con tools/generar_manto_verde.mjs, no editar a mano.\nvar mantoResumen = ' + JSON.stringify(r.resumen) + ';\n');
  escribirHtml();
  console.log('Manto Verde:', r.resumen.revisadas.length, 'de', r.resumen.total, 'microrrutas ·', r.datos.lotes.length, 'polígonos');
}
