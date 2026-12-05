// 🔔 Recordatorios de lote (tabla lotes_recordatorios, 0036): «tengo que visitar este lote para…». Solo lógica, sin
// página: la usan el mapa rápido (src/mapa/rapido.js) y Subsanaciones (aviso dentro de la visita del lote).
//   fila: { id, lote_id, mr, lote, lat, lon, motivo, texto, fecha_limite ('AAAA-MM-DD' o ''), estado ('pendiente' | 'hecho'),
//           resultado, evidencia, cerrado, creado, actualizado }

// Motivos de la lista. El código va a la base; agregar uno aquí no necesita migración.
export var MOTIVOS = [
    { id: 'agrandar', texto: 'Evaluar agrandamiento' },
    { id: 'area', texto: 'Revisar el área' },
    { id: 'limites', texto: 'Verificar dirección o límites' },
    { id: 'zona', texto: 'Revisar zona dura o sin césped' },
    { id: 'otro', texto: 'Otro' }
];
export var MAX_TEXTO = 1000, MAX_RESULTADO = 2000;
export var DIAS_PRONTO = 3;

export function textoMotivo(id) {
    var m = MOTIVOS.filter(function (x) { return x.id === id; })[0];
    return m ? m.texto : String(id || 'Otro');
}

// Mismo identificador del mapa y la pre-ruta: número de lote sin ceros a la izquierda o la microrruta en mayúsculas
export function claveLote(v) {
    var t = String(v == null ? '' : v).trim();
    return /^\d+$/.test(t) ? String(+t) : t.toUpperCase();
}

function fechaValida(f) { return /^\d{4}-\d{2}-\d{2}$/.test(String(f || '')) && !isNaN(Date.parse(f + 'T00:00:00Z')); }
function dias(desde, hasta) { return Math.round((Date.parse(hasta + 'T00:00:00Z') - Date.parse(desde + 'T00:00:00Z')) / 864e5); }
function dma(f) { var m = String(f || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] : ''; }

// Plazo de un pendiente → { estado: 'sin' | 'al-dia' | 'pronto' | 'hoy' | 'vencido', dias, texto }
export function plazo(r, hoy) {
    if (!r || r.estado === 'hecho') return { estado: 'sin', dias: null, texto: '' };
    if (!fechaValida(r.fecha_limite)) return { estado: 'sin', dias: null, texto: 'sin fecha' };
    var d = dias(hoy, r.fecha_limite), f = dma(r.fecha_limite);
    if (d < 0) return { estado: 'vencido', dias: d, texto: 'venció el ' + f + ' (hace ' + -d + (d === -1 ? ' día)' : ' días)') };
    if (d === 0) return { estado: 'hoy', dias: 0, texto: 'es para hoy' };
    if (d <= DIAS_PRONTO) return { estado: 'pronto', dias: d, texto: 'para el ' + f + (d === 1 ? ' (mañana)' : ' (en ' + d + ' días)') };
    return { estado: 'al-dia', dias: d, texto: 'para el ' + f };
}

// Pendientes primero (vencidos, luego por fecha límite; sin fecha al final), después los hechos del más reciente al más viejo
export function ordenar(filas, hoy) {
    return (filas || []).slice().sort(function (a, b) {
        var ha = a.estado === 'hecho', hb = b.estado === 'hecho';
        if (ha !== hb) return ha ? 1 : -1;
        if (ha) return String(b.cerrado || '').localeCompare(String(a.cerrado || ''));
        var fa = fechaValida(a.fecha_limite), fb = fechaValida(b.fecha_limite);
        if (fa !== fb) return fa ? -1 : 1;
        if (fa && a.fecha_limite !== b.fecha_limite) return a.fecha_limite < b.fecha_limite ? -1 : 1;
        return String(a.creado || '').localeCompare(String(b.creado || ''));
    }).map(function (r) { return hoy ? Object.assign({}, r, { _plazo: plazo(r, hoy) }) : r; });
}

export function cuentas(filas, hoy) {
    var c = { pendientes: 0, vencidos: 0, hoy: 0, hechos: 0 };
    (filas || []).forEach(function (r) {
        if (r.estado === 'hecho') { c.hechos++; return; }
        c.pendientes++;
        var p = plazo(r, hoy).estado;
        if (p === 'vencido') c.vencidos++;
        else if (p === 'hoy') c.hoy++;
    });
    return c;
}

// Pendientes de un lote del mapa (por su identificador)
export function pendientesDe(filas, id) {
    var k = claveLote(id);
    return (filas || []).filter(function (r) { return r.estado !== 'hecho' && k && claveLote(r.lote_id) === k; });
}

// Pendientes que corresponden a lo escrito en la visita de Subsanaciones: por lote si lo tiene; si no, por microrruta
export function pendientesDeVisita(filas, mr, lote) {
    var l = claveLote(lote), m = claveLote(mr);
    if (!l && !m) return [];
    return (filas || []).filter(function (r) {
        if (r.estado === 'hecho') return false;
        if (l) return claveLote(r.lote) === l || (!r.lote && claveLote(r.lote_id) === l);
        return !r.lote && (claveLote(r.mr) === m || claveLote(r.lote_id) === m);
    });
}

// Lo que se manda a la base al crear o editar. d: { lote_id, mr, lote, lat, lon, motivo, texto, fecha_limite }
// → { fila } o { error } (en palabras)
export function filaNueva(d) {
    var id = String(d.lote_id || '').trim();
    if (!id) return { error: 'No se sabe de qué lote es el recordatorio.' };
    var motivo = MOTIVOS.some(function (m) { return m.id === d.motivo; }) ? d.motivo : 'otro';
    var texto = String(d.texto || '').trim().slice(0, MAX_TEXTO);
    if (motivo === 'otro' && !texto) return { error: 'Con el motivo «Otro», escriba qué hay que hacer.' };
    var f = String(d.fecha_limite || '').trim();
    if (f && !fechaValida(f)) return { error: 'La fecha límite no es válida.' };
    var fila = { lote_id: id.slice(0, 40), mr: String(d.mr || '').trim().slice(0, 40), lote: String(d.lote || '').trim().slice(0, 40),
        motivo: motivo, texto: texto, fecha_limite: f || null };
    if (isFinite(d.lat) && isFinite(d.lon) && d.lat !== null && d.lon !== null) { fila.lat = +d.lat; fila.lon = +d.lon; }
    return { fila: fila };
}

// Cerrar: resultado obligatorio (qué se encontró); evidencia opcional (enlace)
export function cambioHecho(d, ahora) {
    var resultado = String(d.resultado || '').trim().slice(0, MAX_RESULTADO);
    if (!resultado) return { error: 'Escriba qué se encontró en la visita (el resultado).' };
    var ev = String(d.evidencia || '').trim();
    if (ev && !/^https?:\/\//i.test(ev)) return { error: 'El enlace de la evidencia debe empezar por http:// o https://.' };
    return { cambio: { estado: 'hecho', resultado: resultado, evidencia: ev.slice(0, 500), cerrado: (ahora || new Date()).toISOString() } };
}
export var REABRIR = { estado: 'pendiente', resultado: '', evidencia: '', cerrado: null };

// Una línea para mostrar: «Evaluar agrandamiento · para el 10/12 · texto»
export function resumen(r, hoy) {
    var p = plazo(r, hoy);
    return [textoMotivo(r.motivo), p.texto && p.texto !== 'sin fecha' ? p.texto : '', r.texto].filter(Boolean).join(' · ');
}
