// Datos de 📐 Análisis de lotes (analisis.html). Correr desde web/ cuando cambie la capa de lotes o la programación:
//   node tools/generar_analisis_lotes.mjs
// Para cada polígono de la capa (con lotes_correcciones.js, igual que el mapa rápido) mide qué tan lejos queda de las calles
// que nombra su descripción, según los nombres de OpenStreetMap guardados en tools/.cache_osm_calles_nombre.json (si
// falta, lo baja ajustar_a_calles.py). La clasificación (cumple / dudoso / no cumple) la hace la página con src/analisis/
// analisis.js, para que los límites se puedan mover sin volver a correr esto.
// Salida en public/data/analisis/: lotes.json (datos de cada polígono, sin la forma) y geom_<cuadrilla>.json (la forma,
// que la página baja solo al abrir la ficha de un lote de esa cuadrilla).
import fs from 'node:fs';
import path from 'node:path';
import { DATA, leerData, leerZonas } from './lotes.mjs';
import { arreglarTildes, extraerCalles, alternas, tipoZona, loteEnTexto } from '../src/analisis/calles.js';

const OSM = path.join(import.meta.dirname, '.cache_osm_calles_nombre.json');
const SALIDA = path.join(DATA, 'analisis');
const RADIO = 3000; // una calle con ese nombre a más de 3 km es otra (San Antonio de Prado repite la numeración)

// Plano local en metros (equirectangular en Medellín: el error en 20 km es de centímetros)
const R = 6371008.8, RAD = Math.PI / 180, LAT0 = 6.25, KX = R * RAD * Math.cos(LAT0 * RAD), KY = R * RAD;
const aXY = (lon, lat) => [lon * KX, lat * KY];
const aLL = (p) => [Math.round(p[1] / KY * 1e6) / 1e6, Math.round(p[0] / KX * 1e6) / 1e6];

function cercano(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return [a[0] + t * dx, a[1] + t * dy];
}
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

// ---------- Calles de OpenStreetMap por clave ('cl 10', 'cr 43a') ----------
const ETIQUETAS = ['name', 'alt_name', 'official_name', 'old_name', 'short_name', 'name:es', 'loc_name'];
const osm = JSON.parse(fs.readFileSync(OSM, 'utf8'));
const calles = new Map();
for (const e of osm.elements) {
  if (e.type !== 'way' || !e.geometry || !e.tags) continue;
  const claves = new Set();
  for (const k of ETIQUETAS) if (e.tags[k]) for (const c of extraerCalles(e.tags[k])) claves.add(c.clave);
  if (!claves.size) continue;
  const pts = e.geometry.map((g) => aXY(g.lon, g.lat));
  const caja = pts.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
  for (const c of claves) { if (!calles.has(c)) calles.set(c, []); calles.get(c).push({ pts, caja }); }
}
console.log('Calles con número en OpenStreetMap:', calles.size, '(' + osm.elements.length + ' vías en la caché)');

// Distancia del polígono (sus vértices y bordes) a la vía más cercana con esa clave, y el punto de la vía más cercano
function aCalle(clave, poli, caja) {
  let mejor = null;
  for (const k of alternas(clave)) {
    for (const v of calles.get(k) || []) {
      const fuera = Math.max(v.caja[0] - caja[2], caja[0] - v.caja[2], v.caja[1] - caja[3], caja[1] - v.caja[3], 0);
      if (fuera > RADIO || (mejor && fuera > mejor.d)) continue;
      for (let i = 1; i < v.pts.length; i++) {
        const a = v.pts[i - 1], b = v.pts[i];
        for (const p of poli) { const q = cercano(p, a, b), d = dist(p, q); if (!mejor || d < mejor.d) mejor = { d, q }; }
      }
      // Los bordes del polígono contra los vértices de la vía (una vía que pasa por la mitad de un borde largo)
      for (const q of v.pts) for (let i = 1; i < poli.length; i++) { const d = dist(q, cercano(q, poli[i - 1], poli[i])); if (!mejor || d < mejor.d) mejor = { d, q }; }
    }
  }
  return mejor && mejor.d <= RADIO ? mejor : null;
}

// ---------- Forma ----------
function medir(geom) {
  let area = 0, perim = 0, sx = 0, sy = 0;
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates, todos = [];
  for (const pol of polys) pol.forEach((anillo, i) => {
    const xy = anillo.map((c) => aXY(c[0], c[1]));
    let a = 0, cx = 0, cy = 0;
    for (let j = 1; j < xy.length; j++) {
      const cr = xy[j - 1][0] * xy[j][1] - xy[j][0] * xy[j - 1][1];
      a += cr; cx += (xy[j - 1][0] + xy[j][0]) * cr; cy += (xy[j - 1][1] + xy[j][1]) * cr;
      perim += dist(xy[j - 1], xy[j]);
    }
    // Los huecos restan; el centro de cada anillo sale igual en cualquier sentido de giro
    const w = (i ? -1 : 1) * Math.abs(a) / 2;
    area += w; sx += w * (a ? cx / (3 * a) : xy[0][0]); sy += w * (a ? cy / (3 * a) : xy[0][1]);
    if (!i) todos.push(...xy);
  });
  const centro = area > 0 ? [sx / area, sy / area] : todos[0];
  return { area, perim, centro, pts: todos };
}

// Forma compacta para la ficha (la misma codificación del mapa rápido: enteros ×1e6 y diferencias, [lon, lat])
function codificar(geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  return polys.map((pol) => pol.map((anillo) => {
    const out = []; let px = 0, py = 0, ant = null;
    for (const c of anillo) {
      const x = Math.round(c[0] * 1e6), y = Math.round(c[1] * 1e6);
      if (ant && ant[0] === x && ant[1] === y) continue;
      out.push(x - px, y - py); px = x; py = y; ant = [x, y];
    }
    return out;
  }));
}

const limpio = (v) => { const s = String(v ?? '').trim(); return s === '' || s === 'null' ? undefined : s; };
const numero = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) && n > 0 ? n : undefined; };

// ---------- Polígonos ----------
const prog = leerData('direcciones_lotes.js', 'direccionesLotes');
const extras = leerData('direcciones_fid.js', 'extrasLotes');
const lotes = [], geoms = {}, mrs = {};
let conCalles = 0, medidas = 0, sinGeom = 0;
const t0 = Date.now();
for (const f of leerZonas()) {
  const p = f.properties || {};
  if (!f.geometry || (f.geometry.type !== 'Polygon' && f.geometry.type !== 'MultiPolygon')) { sinGeom++; continue; }
  const mr = limpio(p.Microruta), cuad = limpio(p.CUADRILLA), pr = (mr && prog[mr]) || {}, ex = extras[p.fid] || {};
  const texto = arreglarTildes(p.Descripcio || '');
  const fm = medir(f.geometry);
  if (fm.area <= 0 || !fm.pts.length) { sinGeom++; continue; }
  const caja = fm.pts.reduce((b, q) => [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])], [Infinity, Infinity, -Infinity, -Infinity]);
  // Las calles salen del texto del polígono; si no nombra ninguna, de su dirección (la propia o la de la programación)
  let fu = 'texto', nombradas = extraerCalles(texto);
  if (!nombradas.length) { nombradas = extraerCalles([limpio(p.DIRECCION), limpio(pr.d), limpio(ex.d)].filter(Boolean).join(' · ')); fu = 'direccion'; }
  const ca = nombradas.slice(0, 6).map((c) => {
    const r = aCalle(c.clave, fm.pts, caja);
    if (r) medidas++;
    return r ? [c.texto, Math.round(r.d * 10) / 10, ...aLL(r.q)] : [c.texto, null];
  });
  if (ca.length) conCalles++;
  const tz = tipoZona(texto);
  const x = {
    f: p.fid, l: limpio(p.No_Lote), m: mr, c: cuad, z: mr && /^Z(\d+)/i.test(mr) ? Number(/^Z(\d+)/i.exec(mr)[1]) : undefined, k: limpio(ex.c),
    t: texto || undefined, fu: ca.length ? fu : undefined, ti: tz ? tz.tipo : undefined, fo: tz ? tz.forma : undefined,
    a: Math.round(fm.area * 10) / 10, ac: numero(p.Area_campo), an: Math.round(2 * fm.area / fm.perim * 10) / 10,
    p: aLL(fm.centro), ca: ca.length ? ca : undefined,
    pl: limpio(pr.lote), pc: limpio(pr.cuad), lt: loteEnTexto(texto) || undefined, u: limpio(p.APROX) ? 1 : undefined,
  };
  lotes.push(x);
  (geoms[cuad || 'sin'] ??= {})[p.fid] = codificar(f.geometry);
  if (mr && pr.area && !mrs[mr]) mrs[mr] = { ap: Number(pr.area) || 0 };
}

// A veces el «Área de campo» es la del lote completo, repetida en cada uno de sus polígonos: los del mismo lote y microrruta
// con la misma área de campo guardan la suma de lo dibujado (ag) y cuántos son (ng), para comparar contra el lote entero
const porArea = new Map();
for (const x of lotes) {
  if (!x.ac) continue;
  const k = (x.l || '') + '|' + (x.m || '') + '|' + x.ac;
  if (!porArea.has(k)) porArea.set(k, []);
  porArea.get(k).push(x);
}
for (const xs of porArea.values()) {
  if (xs.length < 2) continue;
  const suma = Math.round(xs.reduce((s, x) => s + x.a, 0) * 10) / 10;
  for (const x of xs) { x.ag = suma; x.ng = xs.length; }
}

fs.mkdirSync(SALIDA, { recursive: true });
const fechaOsm = fs.statSync(OSM).mtime.toISOString().slice(0, 10);
const datos = { generado: new Date().toISOString(), osm: fechaOsm, lotes, mrs };
fs.writeFileSync(path.join(SALIDA, 'lotes.json'), JSON.stringify(datos));
for (const c of Object.keys(geoms)) fs.writeFileSync(path.join(SALIDA, 'geom_' + c + '.json'), JSON.stringify(geoms[c]));
const kb = (f) => Math.round(fs.statSync(path.join(SALIDA, f)).size / 1024) + ' KB';
console.log('Polígonos:', lotes.length, '· sin forma:', sinGeom, '· con calles en el texto o la dirección:', conCalles, '· calles medidas:', medidas);
console.log('lotes.json', kb('lotes.json'), '·', Object.keys(geoms).length, 'archivos de forma ·', Math.round((Date.now() - t0) / 1000) + ' s');
