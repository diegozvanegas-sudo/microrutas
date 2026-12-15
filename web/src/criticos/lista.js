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
