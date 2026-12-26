// 🧾 Instrumentos · «Varias de una vez» (formulario de domingos): del reporte pegado a una fila por ruta o vehículo, y cada
// foto del día a la ruta que pasa más cerca (trazos de la capa Barrido dom/fest del mapa). Sin pantalla, para npm test.
import { vacioDom, zonaDom, contratistaDe } from './comun.js';
import { emparejarArchivos, palabrasArchivo } from '../drive.js';

// Reporte de WhatsApp → filas. Entiende «Zona 3» como encabezado, «- Z3R17DOM (Parque Boston)» como ruta con nota y
// «Placa KTN355: realizando actividad C683 (recolección)» como vehículo de RyT. Una ruta repetida con otra nota es otra fila
export function leerReporte(texto) {
    var filas = [], zona = '', vistos = {};
    String(texto || '').split(/\r?\n/).forEach(function (l) {
        l = l.trim();
        var z = /^zona\s*(\d+)\b/i.exec(l.replace(/^[-*•\s]+/, ''));
        if (z && !/Z\d+R/i.test(l)) { zona = z[1]; return; }
        var v = /placa\s*([A-Z]{3}\s?\d{3}[A-Z]?)\b.*?(?:actividad|control)\s*([A-Z]?\d{2,7})/i.exec(l);
        if (v) {
            var placa = v[1].replace(/\s/g, '').toUpperCase(), act = v[2].toUpperCase();
            filas.push({ id: 'v-' + placa, tipo: 'ryt', ruta: act, nota: 'Placa ' + placa, zona: '' });
            return;
        }
        var r = /\b(Z(\d+)R\d+[A-Z]*(?:_[A-Z]+)?)\b\s*(?:\(([^)]*)\))?/i.exec(l);
        if (!r) return;
        var ruta = r[1].toUpperCase(), nota = (r[3] || '').trim(), id = ruta + (nota ? '|' + nota.toLowerCase() : '');
        if (vistos[id]) return;
        vistos[id] = 1;
        filas.push({ id: id, tipo: 'lv', ruta: ruta, nota: nota, zona: r[2] || zona });
    });
    return filas;
}

// Datos del formulario de una fila: lo común (inspector, fecha, verificación, respuestas) + lo de la fila
export function datosDeFila(f, base, pref) {
    var d = Object.assign(vacioDom(base.fecha, pref), base, { ruta: f.ruta, fotos: f.enlace || base.fotos || '' });
    d.zona = f.zona ? zonaDom(f.zona, f.turno || 'Mañana') : '';
    d.instrumento = f.tipo === 'ryt' ? 'Recolección y Transporte' : 'Limpieza vial';
    d.contratista = contratistaDe(d.zona, pref) || base.contratista || '';
    return Object.assign(d, f.cambios || {});
}

// ---------- Fotos → ruta ----------
var LAT0 = 6.25, KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KY = 110574;
function aM(lat, lon) { return [lon * KX, lat * KY]; }
// Geometría compacta de la capa (enteros ×1e6, el primero absoluto y luego diferencias) → tramos en metros
export function tramosDe(item) {
    return (item.g || []).map(function (plano) {
        var x = 0, y = 0, pts = [];
        for (var i = 0; i + 1 < plano.length; i += 2) { x += plano[i]; y += plano[i + 1]; pts.push(aM(y / 1e6, x / 1e6)); }
        return pts;
    });
}
function distTramo(p, pts) {
    var mejor = Infinity;
    for (var i = 1; i < pts.length; i++) {
        var a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
        var t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
        var d = Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
        if (d < mejor) mejor = d;
    }
    if (pts.length === 1) mejor = Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]);
    return mejor;
}
// Metros de un punto (lat, lon) a la ruta
export function distanciaRuta(lat, lon, tramos) {
    var p = aM(lat, lon), d = Infinity;
    tramos.forEach(function (t) { d = Math.min(d, distTramo(p, t)); });
    return d;
}
export var CERCA_RUTA = 120; // el GPS se corre y la foto se toma desde el andén de enfrente o la esquina

// La fila de la ruta más cercana a la foto (solo entre las filas del reporte). geo: { RUTA: tramos }.
// Si dos filas tienen la misma ruta (Z3R17DOM y Z3R17DOM (Parque Boston)) va a la primera: se mueve a mano si es de la otra
export function filaDeFoto(gps, filas, geo) {
    if (!gps) return { fila: null, motivo: 'sin GPS' };
    var mejor = null, d = Infinity;
    filas.forEach(function (f) {
        var t = geo[f.ruta];
        if (!t) return;
        var x = distanciaRuta(gps.lat, gps.lon, t);
        if (x < d) { d = x; mejor = f; }
    });
    if (!mejor) return { fila: null, motivo: 'ninguna ruta del reporte está en el mapa' };
    if (d > CERCA_RUTA) return { fila: null, motivo: 'a ' + Math.round(d) + ' m de la ruta más cercana (' + mejor.ruta + ')', cerca: mejor.id };
    return { fila: mejor.id, dist: Math.round(d) };
}

// Nombre del PDF de una fila: Z3R17DOM_Parque-Boston_22-11-2026.pdf
export function nombrePdf(f, fecha) {
    var p = String(fecha || '').split('-');
    var limpio = function (s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, ''); };
    return [f.ruta, f.nota ? limpio(f.nota) : '', p.length === 3 ? p[2] + '-' + p[1] + '-' + p[0] : ''].filter(Boolean).join('_') + '.pdf';
}

// Enlaces pegados de una vez (Drive → seleccionar varios → Copiar enlaces): uno por línea, en el orden de la lista
export function repartirEnlaces(texto, filas) {
    var enlaces = String(texto || '').split(/[\s,]+/).filter(function (u) { return /^https?:\/\/\S+$/i.test(u); });
    var out = {};
    filas.forEach(function (f, i) { if (enlaces[i]) out[f.id] = enlaces[i]; });
    return { enlaces: out, sobran: Math.max(0, enlaces.length - filas.length), faltan: Math.max(0, filas.length - enlaces.length) };
}

// Archivos de una carpeta de Drive → enlace de cada fila, por el nombre del archivo (emparejarArchivos de drive.js):
// «Z1R19DOM_22-11-2026.pdf» → Z1R19DOM; «KTN355-c683_22-11-2026.pdf» → el vehículo C683 (placa KTN355);
// «Z3R17DOM_Parque-Boston_….pdf» → la fila Z3R17DOM (Parque Boston) y el otro Z3R17DOM → la fila sin nota.
export function elementosDeFilas(filas) {
    var notas = {};
    filas.forEach(function (f) { if (f.nota && f.tipo !== 'ryt') (notas[f.ruta] = notas[f.ruta] || []).push(palabrasArchivo(f.nota)); });
    return filas.map(function (f) {
        var np = f.nota ? palabrasArchivo(f.nota.replace(/^placa\s*/i, '')) : [];
        if (f.tipo === 'ryt') return { id: f.id, claves: [f.ruta].concat(np), prioridad: 1 };   // vehículo: la actividad o la placa
        return { id: f.id, claves: [f.ruta], requiere: np, evita: np.length ? [] : notas[f.ruta] || [], prioridad: np.length ? 2 : 0 };
    });
}
export function enlacesDeArchivos(archivos, filas) {
    var r = emparejarArchivos(archivos, elementosDeFilas(filas)), nombre = function (id) { var f = filas.filter(function (x) { return x.id === id; })[0]; return f.ruta + (f.nota ? ' (' + f.nota + ')' : ''); };
    return { enlaces: r.enlaces, archivos: r.archivos, sinArchivo: r.sinArchivo.map(nombre), sobran: r.sobran };
}

// Lo que se pierde con «Vaciar lista», para preguntar antes. '' = no hay nada que perder
export function avisoVaciar(estado, fotos) {
    var filas = (estado.filas || []).length, n = (fotos || []).length;
    var enlaces = (estado.filas || []).filter(function (f) { return f.enlace; }).length + (estado.carpeta ? 1 : 0);
    if (!filas && !enlaces && !n) return '';
    var cuantos = function (k, uno, varios) { return k + ' ' + (k === 1 ? uno : varios); };
    return 'Se pierden ' + cuantos(filas, 'fila', 'filas') + ', ' + cuantos(enlaces, 'enlace', 'enlaces') + ' y ' + cuantos(n, 'foto', 'fotos') + '.';
}

// ---------- Filas y borradores de otra fecha ----------
export function fechaCorta(f) { var m = /^\d{4}-(\d{2})-(\d{2})$/.exec(f || ''); return m ? m[2] + '/' + m[1] : 'otro día'; }
// Las filas del reporte: lo ya hecho (abierto, enlace, cambios) se conserva solo si la fila es de la misma fecha
export function conservarFilas(nuevas, actuales, fecha) {
    var antes = {};
    (actuales || []).forEach(function (f) { if (f.fecha === fecha) antes[f.id] = f; });
    return nuevas.map(function (f) { return antes[f.id] || Object.assign({}, f, { fecha: fecha }); });
}
// Las de otra fecha que no se han abierto: antes de reemplazarlas se pregunta
export function sinTerminarDeOtraFecha(filas, fecha) { return (filas || []).filter(function (f) { return f.fecha !== fecha && !f.abierto; }); }
// Lo que la persona repite de un día a otro; todo lo demás del borrador vale solo para su fecha
var PREFERENCIAS = ['inspector', 'zona', 'comuna', 'aliado', 'instrumento', 'contratista'];
function propioDelDia(borrador, limpio) {
    return Object.keys(limpio).some(function (k) {
        return k !== 'fecha' && PREFERENCIAS.indexOf(k) === -1 && borrador[k] !== undefined && JSON.stringify(borrador[k]) !== JSON.stringify(limpio[k]);
    });
}
// limpio: el formulario vacío de hoy. -> { datos, limpio, fecha: la del borrador si hay que preguntar; '' si no }
// El de otra fecha con algo de ese día se carga completo, con su fecha; sin nada propio, pasa a hoy
export function cargarBorrador(borrador, limpio) {
    var b = borrador || {}, datos = Object.assign({}, limpio, b), otro = !!b.fecha && b.fecha !== limpio.fecha;
    if (otro && !propioDelDia(b, limpio)) datos.fecha = limpio.fecha;
    return { datos: datos, limpio: limpio, fecha: otro && propioDelDia(b, limpio) ? b.fecha : '' };
}
// El de hoy, a partir de uno anterior: solo se conservan las preferencias
export function empezarHoy(anterior, limpio) {
    var d = Object.assign({}, limpio);
    PREFERENCIAS.forEach(function (k) { if (k in limpio && anterior[k]) d[k] = anterior[k]; });
    return d;
}
// Una sola pregunta para los borradores de otra fecha (plan de choque y domingos). Seguir o cerrar sin elegir no
// cambia nada. -> true si se empezó el de hoy
export async function preguntarBorradores(cargados, confirmar) {
    var viejos = cargados.filter(function (c) { return c.fecha; });
    if (!viejos.length) return false;
    var fechas = Array.from(new Set(viejos.map(function (c) { return fechaCorta(c.fecha); }))).join(' y del ');
    var hoy = await confirmar('Hay un formulario del ' + fechas,
        'Quedó a medio llenar. Puede seguirlo con su fecha, o empezar uno de hoy: se borran la fecha, el enlace de fotos y lo anotado ese día (se conservan inspector y zona).',
        'Empezar uno de hoy', 'Seguir el del ' + fechas);
    if (hoy !== true) return false;
    viejos.forEach(function (c) { c.datos = empezarHoy(c.datos, c.limpio); c.fecha = ''; });
    return true;
}
// Lo de una revisión sobre el formulario: sus campos llenos. Si es de otra fecha, lo anotado ese otro día (fotos, bolsas y
// novedades) no sirve y se quita. -> la fecha de la que se quitó algo, o ''
export function aplicarRevision(x, v) {
    var de = '';
    if (v.fecha && x.fecha && v.fecha !== x.fecha) ['fotos', 'bolsas', 'novedades', 'otra'].forEach(function (k) {
        if (!x[k] || !x[k].length) return;
        de = x.fecha; x[k] = Array.isArray(x[k]) ? [] : '';
    });
    Object.keys(v).forEach(function (k) { if (v[k] && (!Array.isArray(v[k]) || v[k].length)) x[k] = v[k]; });
    return de;
}
