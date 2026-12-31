// 🌱 Manto Verde. Correr desde web/ cuando cambien datos/origen/manto_verde.json, mapa_rapido.html o los lotes_*.js
// (siempre después de generar_mapa_rapido.mjs y detalle_sector.mjs):   node tools/generar_manto_verde.mjs
// Salidas: manto_verde.html, public/data/rapido/manto_<cuadrilla>.js (todas) y manto_resumen.js. Ningún archivo del Mapa
// rápido se escribe. Los polígonos salen organizados por sección (src/mapa/manto_lote.js): lo del mismo texto va junto, lo que
// se toca se une y lo montado se cuenta una vez. La cuadrilla 4 parte de los dibujos de tools/manto_verde/; las demás, de la
// capa de siempre. Lo que edita el equipo no está aquí: vive en la tabla manto_lotes (0056) y va encima.
// Lo que pinta la interventoría va aparte, en datos/origen/manto_pintado.json, y se suma tal cual como parte nueva.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { DATA, leerData } from './lotes.mjs';
import { mantoHtml } from './manto_html.mjs';
import { abrir, cerrar, organizar, area } from '../src/mapa/manto_lote.js';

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

// Tildes que llegaron dañadas en el texto de algunos polígonos
const PALABRAS = { 'antig?a': 'antigua', 'tri?ngular': 'triangular', 'l?mita': 'limita', 'al eda?o': 'aledaño', 'pel?cano': 'pelícano', 'aleda?': 'aledaña', 'verdep?blica': 'verde pública',
  'p?blcia': 'pública', 'lo?z': 'López', '?blica': 'pública', 'p?blicaen': 'pública en', 'amoblam?iento': 'amoblamiento', 'holg?in': 'Holguín', 'b?lgica': 'Bélgica', 'arv?': 'Arví',
  '?mano de dios?': '«Mano de Dios»', 'visit?': 'visitó', 'ten?a': 'tenía', 'perif?rci': 'periférico', 'rocer?': 'rocería', 'tomar?': 'tomará', 'v?al': 'vial', 'zanj?n': 'Zanjón', 'luc?a': 'Lucía',
  'mir?': 'Miró', 'oftalmol?gica': 'Oftalmológica', 'almac?n': 'almacén', 'chusqu?n': 'chusquín', 'cruzar?': 'cruzará', 'castell?n': 'Castellón', 'urbanizac?on': 'urbanización',
  'intersecc?on': 'intersección', 'semic?rculo': 'semicírculo', 'j?se': 'José', 'edifici?s': 'edificios', 'veh?cular': 'vehicular' };
export function arreglarTexto(t) {
  let s = String(t);
  s = s.replace(/â€“|â\u0080\u0093/g, '–').replace(/Ã[\u0080-\u00ff]|Â[\u0080-\u00ff]/g, (x) => { const r = Buffer.from(x, 'latin1').toString('utf8'); return /\uFFFD/.test(r) ? x : r; });
  s = s.replace(/Ri\?ï¿½n/g, 'Riñón').replace(/(\d)â-/g, '$1-').replace(/([nN]o?|\d)â(?=\s?\d|\s(?:el|aprox))/g, '$1°').replace(/(^|\s)â(?=\s)/g, '$1–');
  for (const [mal, bien] of Object.entries(PALABRAS)) {
    s = s.replace(new RegExp(mal.replace(/\?/g, '\\?') + (/\?$/.test(mal) ? '' : '(?![a-zñáéíóú])'), 'gi'), (x) => (/^[A-ZÁÉÍÓÚ]/.test(x) ? bien[0].toUpperCase() + bien.slice(1) : bien));
  }
  return s;
}

// Un polígono por sección, en orden de recorrido (o: el número). Los de punto aproximado (u) no se tocan
export function porSecciones(datos, programacion) {
  const t = datos.t.map(arreglarTexto), porMr = {}, sin = [];
  datos.lotes.forEach((l) => { if (l.m) (porMr[l.m] ??= []).push(l); else sin.push(l); });
  const lotes = sin.slice();
  for (const [mr, ls] of Object.entries(porMr)) {
    const firmes = ls.filter((l) => !l.u);
    if (!firmes.length) { lotes.push(...ls.map((l) => ({ ...l, v: l.v || { e: 'revisar', a: 0, h: 0, d: programacion[mr]?.area } }))); continue; }
    const claves = {};
    const partes = firmes.map((l) => {
      const clave = (l.v?.n ? 'n:' : 'x:') + (typeof l.x === 'number' ? t[l.x] : l.x ?? '');
      claves[clave] ??= l;
      return { clave, g: abrir(l.g) };
    });
    const secs = organizar(partes), total = Math.round(secs.reduce((a, s) => a + area(s.m), 0));
    secs.forEach((s, i) => {
      const l = claves[s.clave], v = l.v ? { ...l.v, a: total } : { e: 'revisar', a: total, h: Math.round(firmes.reduce((a, x) => a + area(abrir(x.g)), 0)), d: programacion[mr]?.area };
      lotes.push({ ...l, a: String(Math.round(area(s.m))), v, o: i + 1, g: cerrar(s.m) });
    });
  }
  return { t, lotes };
}

// Cambia solo cuando cambia el resumen (con los saltos de línea iguales en Windows y en el servidor)
export const versionResumen = () => createHash('sha1').update(fs.readFileSync(path.join(DATA, 'rapido', 'manto_resumen.js'), 'utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 8);
export function escribirHtml() {
  const destino = path.join(WEB, 'manto_verde.html'), nuevo = mantoHtml(fs.readFileSync(path.join(WEB, 'mapa_rapido.html'), 'utf8'), versionResumen());
  if (!fs.existsSync(destino) || fs.readFileSync(destino, 'utf8').replace(/\r\n/g, '\n') !== nuevo) fs.writeFileSync(destino, nuevo);
}

// Todas las cuadrillas: { archivos: { 4: { antes, datos } }, resumen }
export function armarTodo(dir) {
  const programacion = leerData('direcciones_lotes.js', 'direccionesLotes'), manto = leerManto(), archivos = {}, lista = {};
  for (const [mr, p] of Object.entries(programacion)) lista[mr] = { m: mr, l: p.lote && p.lote !== 'NA' ? String(p.lote) : '', c: String(p.cuad), e: 'revisar', p: 0 };
  for (const f of fs.readdirSync(dir).filter((n) => /^lotes_\d+\.js$/.test(n)).sort((a, b) => parseInt(a.slice(6)) - parseInt(b.slice(6)))) {
    const c = f.match(/\d+/)[0], base = leerLotes(fs.readFileSync(path.join(dir, f), 'utf8'));
    const r = c === manto.cuadrilla ? armar(base, manto, programacion) : { datos: base, antes: base.lotes.filter((l) => !l.u).map((l) => l.g) };
    const datos = porSecciones(r.datos, programacion);
    archivos[c] = { antes: r.antes, datos };
    for (const l of datos.lotes) {
      if (!l.m) continue;
      const x = (lista[l.m] ??= { m: l.m, l: l.l && l.l !== 'NA' ? l.l : '', c, e: 'revisar', p: 0 });
      x.c = c; x.e = l.v?.e || 'revisar';
      if (!l.u) x.p++;
    }
  }
  return { archivos, resumen: { actualizado: manto.actualizado, lotes: Object.values(lista).sort((a, b) => a.c - b.c || (a.m < b.m ? -1 : 1)) } };
}
export const textoArchivo = (c, x) => '(window.mantoAntes=window.mantoAntes||{})["' + c + '"]=' + JSON.stringify(x.antes) + ';\ncargarLotes("' + c + '",' + JSON.stringify(x.datos) + ');\n';
export const textoResumen = (r) => '// Generado con tools/generar_manto_verde.mjs, no editar a mano.\nvar mantoResumen = ' + JSON.stringify(r) + ';\n';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = path.join(DATA, 'rapido'), r = armarTodo(dir);
  for (const [c, x] of Object.entries(r.archivos)) {
    fs.writeFileSync(path.join(dir, 'manto_' + c + '.js'), textoArchivo(c, x));
    const antes = x.antes.length, a = (g) => area(abrir(g)), viejo = x.antes.reduce((s, g) => s + a(g), 0), nuevo = x.datos.lotes.filter((l) => !l.u).reduce((s, l) => s + a(l.g), 0);
    console.log('Cuadrilla ' + c + ': ' + antes + ' polígonos antes · ' + x.datos.lotes.length + ' secciones · ' + Math.round(viejo) + ' → ' + Math.round(nuevo) + ' m²');
  }
  fs.writeFileSync(path.join(dir, 'manto_resumen.js'), textoResumen(r.resumen));
  escribirHtml();
  console.log('Manto Verde:', r.resumen.lotes.length, 'microrrutas ·', r.resumen.lotes.filter((l) => !l.p).length, 'sin polígono oficial');
}
