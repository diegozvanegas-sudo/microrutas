// 🗑 Puntos críticos (criticos.html): la lógica sin pantalla. Los 117 del archivo del mapa (data/rapido/capa_puntos_criticos.js,
// «fijos») más la tabla puntos_criticos (0033), con los quitados incluidos (el mapa los esconde; aquí se pueden volver a
// poner). Misma regla que el mapa (src/mapa/criticos.js): a un fijo solo se le corrige el texto, no se mueve.
import { claveFija, MAX_DESCRIPCION } from '../mapa/criticos.js';

export var ZONAS = ['Zona 1', 'Zona 2', 'Zona 3', 'Zona 4', 'Zona 5', 'Zona 6', 'Zona 7'];
// Caja de Medellín y alrededores: fuera de ella se avisa (no se impide)
var CAJA = { lat: [6.12, 6.40], lon: [-75.72, -75.46] };

export function sinTilde(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }

// «zona 04», «4», «Zona 4» → «Zona 4»; sin número → ''
export function zonaNormal(z) { var m = /(\d+)/.exec(String(z || '')); return m ? 'Zona ' + Number(m[1]) : ''; }

// Texto del archivo `cargarCapa("puntos_criticos", {"items":[{n, z, d, g:[lon×1e6, lat×1e6]}]})` → fijos
export function fijosDeArchivo(texto) {
    var t = String(texto || ''), a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a === -1 || b <= a) return [];
    var datos;
    try { datos = JSON.parse(t.slice(a, b + 1)); } catch (e) { return []; }
    return (datos.items || []).filter(function (p) { return p && p.g && p.g.length >= 2; }).map(function (p) {
        return { id: claveFija(p.g), n: p.n || '', z: p.z || '', d: p.d || '', lat: p.g[1] / 1e6, lon: p.g[0] / 1e6 };
    });
}

// fijos (de fijosDeArchivo) + base ({ id: fila de deFilaCritico }) → todos, con los quitados
export function listaCompleta(fijos, base) {
    var por = {};
    (fijos || []).forEach(function (f) {
        por[f.id] = { id: f.id, nombre: f.n, direccion: f.d, zona: f.z, descripcion: '', lat: f.lat, lon: f.lon, origen: 'fijo', quitado: false, hora: 0 };
    });
    Object.keys(base || {}).forEach(function (k) {
        var x = base[k], b = por[k];
        if (!x || !x.id) return;
        if (!b && String(x.id).indexOf('c:') !== 0) return;   // corrección de un fijo que ya no está en el archivo
        var n = Object.assign({ origen: 'campo', nombre: '', direccion: '', zona: '', descripcion: '', quitado: false, hora: 0 }, b || {}, x);
        if (b) { n.origen = 'fijo'; n.lat = b.lat; n.lon = b.lon; }
        n.quitado = !!n.quitado;
        if (isFinite(n.lat) && isFinite(n.lon)) por[k] = n;
    });
    return Object.keys(por).map(function (k) { return por[k]; }).sort(function (a, b) {
        var za = zonaNormal(a.zona), zb = zonaNormal(b.zona);
        return (za ? +za.slice(5) : 99) - (zb ? +zb.slice(5) : 99) || String(a.nombre).localeCompare(String(b.nombre), 'es', { numeric: true });
    });
}

// Lo que este equipo no ha subido manda si es más nuevo que lo de la base (misma regla de mezclarCriticos en el mapa)
export function conLocales(base, locales) {
    var r = Object.assign({}, base);
    Object.keys(locales || {}).forEach(function (k) {
        var l = locales[k];
        if (l && l.id && (!r[k] || (l.hora || 0) > (r[k].hora || 0))) r[k] = Object.assign({}, r[k], l, { pendiente: true });
    });
    return r;
}

export function contar(lista) {
    var c = { activos: 0, campo: 0, sinDesc: 0, quitados: 0, total: (lista || []).length, porZona: {} };
    (lista || []).forEach(function (p) {
        if (p.quitado) { c.quitados++; return; }
        c.activos++;
        if (p.origen === 'campo') c.campo++;
        if (!String(p.descripcion || '').trim()) c.sinDesc++;
        var z = zonaNormal(p.zona) || 'Sin zona';
        c.porZona[z] = (c.porZona[z] || 0) + 1;
    });
    return c;
}

// f = { ver: 'activos' | 'campo' | 'sindesc' | 'quitados', zonas: ['Zona 1', …] (vacío = todas), q: texto }
export function filtrar(lista, f) {
    f = f || {};
    var ver = f.ver || 'activos', zonas = f.zonas || [], q = sinTilde(f.q);
    return (lista || []).filter(function (p) {
        if (ver === 'quitados' ? !p.quitado : p.quitado) return false;
        if (ver === 'campo' && p.origen !== 'campo') return false;
        if (ver === 'sindesc' && String(p.descripcion || '').trim()) return false;
        if (zonas.length && zonas.indexOf(zonaNormal(p.zona) || 'Sin zona') === -1) return false;
        return !q || sinTilde([p.nombre, p.direccion, p.descripcion, p.zona].join(' ')).indexOf(q) !== -1;
    });
}

// Formulario → { datos, aviso } o { error }. original: el punto que se corrige (null = nuevo). ll: { lat, lon } o null.
export function validar(form, original, ll) {
    var datos = {
        nombre: String(form.nombre || '').trim().slice(0, 200), direccion: String(form.direccion || '').trim().slice(0, 300),
        zona: zonaNormal(form.zona) || String(form.zona || '').trim().slice(0, 40), descripcion: String(form.descripcion || '').trim()
    };
    if (!datos.nombre && !datos.direccion) return { error: 'Escriba el nombre o la dirección del punto (por ejemplo «Calle 67 con carrera 49»).' };
    if (datos.descripcion.length > MAX_DESCRIPCION) return { error: 'La descripción es muy larga: máximo ' + MAX_DESCRIPCION + ' caracteres.' };
    if (original && original.origen === 'fijo') { datos.lat = original.lat; datos.lon = original.lon; return { datos: datos }; }
    if (!ll || !isFinite(ll.lat) || !isFinite(ll.lon)) return { error: 'Falta la ubicación: pegue las coordenadas o el enlace de Google Maps, o toque «📍 Usar mi ubicación».' };
    if (Math.abs(ll.lat) > 90 || Math.abs(ll.lon) > 180) return { error: 'Esas coordenadas no son válidas. Revíselas (latitud primero, como 6.2751, -75.5737).' };
    datos.lat = +(+ll.lat).toFixed(6); datos.lon = +(+ll.lon).toFixed(6);
    var fuera = datos.lat < CAJA.lat[0] || datos.lat > CAJA.lat[1] || datos.lon < CAJA.lon[0] || datos.lon > CAJA.lon[1];
    return { datos: datos, aviso: fuera ? 'Ojo: esa ubicación queda fuera de Medellín. Revise que no estén al revés la latitud y la longitud.' : '' };
}

export function recorte(t, n) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trim() + '…' : t; }

// ---------- Filtro por un tramo (🚶 Tramos a revisar, tabla tramos_revisar 0034) ----------
// Un punto es del tramo si coincide con uno de sus puntos dibujados (≤ IGUAL_M) o queda junto a su línea (≤ CERCA_M, lo
// mismo que usa tools/recorridos_zonas.py). Salen en el orden en que se pasa por ellos: por la línea o, sin línea,
// en el orden de sus puntos.
var IGUAL_M = 15, CERCA_M = 70;
function xy(lat, lon, lat0) { var r = Math.PI / 180; return [lon * r * Math.cos(lat0 * r) * 6371000, lat * r * 6371000]; }

// tramo = { geo: { lineas: [[[lat, lon], …]], puntos: [[lat, lon], …] } } → [{ p, n (1, 2, …), m (metros a la línea), propio }]
// propio: es uno de los puntos del tramo (los de su nota); si no, solo queda junto a la vía (otra zona o un trayecto de paso)
export function deTramo(lista, tramo) {
    var g = (tramo && tramo.geo) || {}, lineas = g.lineas || [], puntos = g.puntos || [];
    if (!lineas.length && !puntos.length) return [];
    var lat0 = (lineas[0] && lineas[0][0] ? lineas[0][0][0] : puntos[0][0]);
    var segs = [], largo = 0;
    lineas.forEach(function (l) {
        for (var i = 1; i < l.length; i++) {
            var a = xy(l[i - 1][0], l[i - 1][1], lat0), b = xy(l[i][0], l[i][1], lat0), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
            segs.push({ a: a, b: b, L: L, ini: largo }); largo += L;
        }
    });
    var pts = puntos.map(function (q) { return xy(q[0], q[1], lat0); });
    var out = [];
    (lista || []).forEach(function (p) {
        if (!isFinite(p.lat) || !isFinite(p.lon)) return;
        var c = xy(p.lat, p.lon, lat0), mejor = null;
        segs.forEach(function (s) {
            var dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], t = s.L ? ((c[0] - s.a[0]) * dx + (c[1] - s.a[1]) * dy) / (s.L * s.L) : 0;
            t = Math.max(0, Math.min(1, t));
            var d = Math.hypot(c[0] - s.a[0] - t * dx, c[1] - s.a[1] - t * dy);
            if (!mejor || d < mejor.m) mejor = { m: d, pos: s.ini + t * s.L };
        });
        var k = -1, dk = Infinity;
        pts.forEach(function (q, i) { var d = Math.hypot(c[0] - q[0], c[1] - q[1]); if (d < dk) { dk = d; k = i; } });
        if (dk <= IGUAL_M || (mejor && mejor.m <= CERCA_M)) out.push({ p: p, m: mejor ? mejor.m : dk, pos: mejor ? mejor.pos : k, propio: dk <= IGUAL_M });
    });
    return out.sort(function (a, b) { return a.pos - b.pos; }).map(function (x, i) { return { p: x.p, n: i + 1, m: Math.round(x.m), propio: x.propio }; });
}

// Nombre corto del tramo para la lista: «Recorrido Zona 1 (1 de 11) · 13.9 km» (lo de antes de «: »)
export function nombreTramo(t) {
    var s = String((t && t.tramo) || '').trim(), i = s.indexOf(': ');
    s = i > 0 && i <= 70 ? s.slice(0, i) : s;
    return recorte(s || 'Tramo sin texto', 70);
}
