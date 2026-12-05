// Lote de corte de césped que corresponde a unas coordenadas (las de la marca de agua de una foto).
// Uso (en web/): node tools/lote_por_foto.mjs 6.27290 -75.58922  (también acepta «6.27290N 75.58922W»)
// Dice si el punto cae dentro de un lote y, si no, los más cercanos (hasta 300 m).
// Lee los polígonos del Mapa rápido (public/data/rapido/lotes_*.js); solo lee, no cambia nada.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data', 'rapido');

// «6.27290N 75.58922W», «6.27290 -75.58922» o «6.27290, -75.58922» → [lat, lon]; W y S dan negativo
export function leerCoordenadas(texto) {
  const t = String(texto || '').toUpperCase().replace(/,(?=\s)/g, ' ');
  const nums = [...t.matchAll(/(-?\d+(?:[.,]\d+)?)\s*([NSEW])?/g)].map((m) => {
    let v = Number(m[1].replace(',', '.'));
    if (m[2] === 'S' || m[2] === 'W') v = -Math.abs(v);
    return v;
  });
  if (nums.length < 2 || !Number.isFinite(nums[0]) || !Number.isFinite(nums[1])) return null;
  let [lat, lon] = nums;
  // En Medellín la longitud es oeste: si llegó sin signo ni W, se corrige
  if (lon > 0 && lon > 60) lon = -lon;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return [lat, lon];
}

// Mismo formato que decodificar() de mapa_rapido.html: deltas de lon,lat ×1e6
function decodificar(plano) {
  const out = []; let x = 0, y = 0;
  for (let i = 0; i < plano.length; i += 2) { x += plano[i]; y += plano[i + 1]; out.push([y / 1e6, x / 1e6]); }
  return out;
}

export function cargarLotes(dir = RAIZ) {
  const lotes = [];
  for (const f of fs.readdirSync(dir).filter((n) => /^lotes_.+\.js$/.test(n))) {
    const txt = fs.readFileSync(path.join(dir, f), 'utf8');
    const datos = JSON.parse(txt.slice(txt.indexOf(',') + 1, txt.lastIndexOf(')')));
    for (const p of datos.lotes) {
      const v = (k) => (typeof p[k] === 'number' ? datos.t[p[k]] : p[k]);
      lotes.push({ lote: p.l, mr: p.m, cuadrilla: p.c, area: p.a, direccion: v('d'), descripcion: v('s'), frecuencia: v('f'), comuna: v('k'),
        aprox: !!p.u, poligonos: p.g.map((pol) => pol.map(decodificar)) });
    }
  }
  return lotes;
}

function dentroAnillo([lat, lon], anillo) {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [yi, xi] = anillo[i], [yj, xj] = anillo[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}
function dentroPoligono(p, pol) { return pol.length > 0 && dentroAnillo(p, pol[0]) && !pol.slice(1).some((h) => dentroAnillo(p, h)); }

// Distancia en metros del punto al borde más cercano (plano local, suficiente a esta escala)
function distanciaBorde([lat, lon], anillo) {
  const kx = 111320 * Math.cos((lat * Math.PI) / 180), ky = 110540;
  let min = Infinity;
  for (let i = 1; i < anillo.length; i++) {
    const ax = (anillo[i - 1][1] - lon) * kx, ay = (anillo[i - 1][0] - lat) * ky;
    const bx = (anillo[i][1] - lon) * kx, by = (anillo[i][0] - lat) * ky;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    min = Math.min(min, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return min;
}

export function buscarLote(punto, lotes, radio = 300) {
  const dentro = [], cerca = [];
  for (const l of lotes) {
    if (l.poligonos.some((pol) => dentroPoligono(punto, pol))) { dentro.push({ ...l, metros: 0 }); continue; }
    const d = Math.min(...l.poligonos.flat().map((a) => distanciaBorde(punto, a)));
    if (d <= radio) cerca.push({ ...l, metros: Math.round(d) });
  }
  // Un lote tiene varios polígonos: se deja el más cercano de cada uno
  const unico = (lista) => {
    const vistos = new Set();
    return lista.sort((a, b) => a.metros - b.metros).filter((l) => {
      const k = (l.lote || '') + '|' + (l.mr || '');
      if (vistos.has(k)) return false;
      vistos.add(k); return true;
    });
  };
  return { dentro: unico(dentro), cerca: unico(cerca).filter((l) => !dentro.some((d) => d.lote === l.lote && d.mr === l.mr)).slice(0, 3) };
}

// Textos que llegaron con las tildes dañadas («nÂº», «Ã³»)
export function tildes(s) {
  if (typeof s !== 'string') return s;
  try { return /Ã|Â/.test(s) ? decodeURIComponent(escape(s)) : s; } catch { return s; }
}
function mostrar(l) {
  const r = {};
  for (const [k, v] of Object.entries(l)) if (k !== 'poligonos') r[k] = tildes(v);
  return r;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const punto = leerCoordenadas(process.argv.slice(2).join(' '));
  if (!punto) { console.error('Coordenadas no válidas. Ejemplo: node tools/lote_por_foto.mjs 6.27290 -75.58922'); process.exit(1); }
  const r = buscarLote(punto, cargarLotes());
  console.log(JSON.stringify({ punto, dentro: r.dentro.map(mostrar), cerca: r.cerca.map(mostrar) }, null, 2));
}
