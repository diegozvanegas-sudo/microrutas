// 🗑 Puntos críticos de basura del mapa rápido: los 117 del archivo (data/rapido/capa_puntos_criticos.js, «fijos») más los
// que se agregan en los recorridos, y la descripción y la dirección que se le ponen a cualquiera. Lo agregado y corregido
// va a la tabla puntos_criticos (0033) y lo ven todos los equipos; sin sesión o sin señal queda en este equipo como
// pendiente (criticos_locales) y se sube después.
//   fila: { id, nombre, direccion, zona, descripcion, lat, lon, origen: 'fijo' | 'campo', quitado, hora (ms) }
//   id de un fijo: 'f:' + sus coordenadas del archivo; de uno nuevo: 'c:' + marca

var CAMPOS = ['nombre', 'direccion', 'zona', 'descripcion', 'lat', 'lon', 'origen', 'quitado', 'hora'];
export var MAX_DESCRIPCION = 1000;

// g del archivo ([lon×1e6, lat×1e6], sin decodificar) → id estable del punto fijo
export function claveFija(g) { return 'f:' + (g || []).slice(0, 2).join(','); }
export function nuevoIdCritico(ahora) { return 'c:' + (ahora || Date.now()).toString(36) + Math.random().toString(36).slice(2, 6); }

function limpio(x) {
    var o = {};
    CAMPOS.forEach(function (c) { if (x[c] !== undefined && x[c] !== null) o[c] = x[c]; });
    ['nombre', 'direccion', 'zona', 'descripcion'].forEach(function (c) { if (o[c] != null) o[c] = String(o[c]).trim(); });
    if (o.descripcion) o.descripcion = o.descripcion.slice(0, MAX_DESCRIPCION);
    return o;
}

// fijos: [{ id, n, z, d, lat, lon }] · base: { id: fila } · locales: { id: fila con pendiente } → puntos para pintar.
// Lo del equipo manda si es más nuevo que lo de la base. A un fijo solo se le cambia el texto (no se mueve). Los quitados
// («ya no es punto crítico») no salen.
export function mezclarCriticos(fijos, base, locales) {
    var por = {};
    (fijos || []).forEach(function (f) {
        por[f.id] = { id: f.id, nombre: f.n || '', direccion: f.d || '', zona: f.z || '', descripcion: '', lat: f.lat, lon: f.lon, origen: 'fijo', hora: 0 };
    });
    function aplicar(x, pendiente) {
        if (!x || !x.id) return;
        var b = por[x.id];
        if (!b && String(x.id).indexOf('c:') !== 0) return;   // corrección de un fijo que ya no está en el archivo
        var n = Object.assign({ id: x.id, origen: 'campo', nombre: '', direccion: '', zona: '', descripcion: '' }, b || {}, limpio(x), { pendiente: !!pendiente });
        if (b && b.origen === 'fijo') { n.origen = 'fijo'; n.lat = b.lat; n.lon = b.lon; }
        por[x.id] = n;
    }
    base = base || {}; locales = locales || {};
    Object.keys(base).forEach(function (k) { aplicar(base[k], false); });
    Object.keys(locales).forEach(function (k) { var l = locales[k], b = base[k]; if (!b || (l.hora || 0) > (b.hora || 0)) aplicar(l, true); });
    return Object.keys(por).map(function (k) { return por[k]; }).filter(function (p) { return !p.quitado && isFinite(p.lat) && isFinite(p.lon); });
}

// Fila de la base (tabla puntos_criticos) → fila del mapa. Lleva su id: sin él mezclarCriticos la descarta y los puntos de
// otros equipos no salían en el mapa.
export function deFilaCritico(r) {
    return Object.assign({ id: String(r.id) }, limpio({ id: r.id, nombre: r.nombre, direccion: r.direccion, zona: r.zona, descripcion: r.descripcion, lat: r.lat, lon: r.lon,
        origen: r.origen, quitado: !!r.quitado, hora: Date.parse(r.actualizado) || 0 }));
}
export function aFilaCritico(p) {
    return { id: p.id, nombre: String(p.nombre || '').trim().slice(0, 200), direccion: String(p.direccion || '').trim().slice(0, 300), zona: String(p.zona || '').trim().slice(0, 40),
        descripcion: String(p.descripcion || '').trim().slice(0, MAX_DESCRIPCION), lat: +p.lat, lon: +p.lon, origen: p.origen === 'fijo' ? 'fijo' : 'campo',
        quitado: !!p.quitado, actualizado: new Date(p.hora || Date.now()).toISOString() };
}

// Guarda un punto sin pisar uno más nuevo. p.hora: cuándo se cambió aquí · p.vista: hora de la versión que se estaba
// corrigiendo; si la base sigue en esa, nadie más lo tocó y se guarda aunque el reloj del equipo esté atrasado.
// Se cambia solo si la fila sigue como se leyó: si otro la cambia en ese instante, se vuelve a comparar.
// → { ok, masNuevo: el de la base si ganó ese, error }
var COLUMNAS_CRITICO = 'id, nombre, direccion, zona, descripcion, lat, lon, origen, quitado, actualizado';
export async function guardarCriticoNuevo(supabase, p, usuario) {
    var fila = Object.assign(aFilaCritico(p), { usuario: usuario }), tabla = function () { return supabase.from('puntos_criticos'); };
    function falla(r) { if (r.status && !r.error.status) r.error.status = r.status; return { ok: false, error: r.error }; }
    for (var i = 0; i < 3; i++) {
        var r = await tabla().select(COLUMNAS_CRITICO).eq('id', p.id).maybeSingle();
        if (r.error) return falla(r);
        if (!r.data) {
            r = await tabla().insert(fila);
            if (!r.error) return { ok: true };
            if (r.error.code !== '23505') return falla(r);
            continue;
        }
        var hay = deFilaCritico(r.data);
        if (hay.hora > (p.hora || 0) && hay.hora !== p.vista) return { ok: true, masNuevo: hay };
        r = await tabla().update(fila).eq('id', p.id).eq('actualizado', r.data.actualizado).select('id');
        if (r.error) return falla(r);
        if ((r.data || []).length) return { ok: true };
    }
    return { ok: false, error: { message: 'Otra persona lo está cambiando al mismo tiempo. Intente de nuevo' } };
}
// La versión que se está corrigiendo: si ya había un cambio sin subir, la de antes de ese
export function vistaCritico(local, base) { return local ? local.vista || 0 : (base && base.hora) || 0; }

// Texto para copiar o mandar por WhatsApp
export function textoCritico(p, enlace) {
    return ['🗑 Punto crítico: ' + (p.nombre || 'sin nombre'), p.direccion && p.direccion !== p.nombre ? '📍 ' + p.direccion : '', p.zona ? p.zona : '',
        p.descripcion ? '📝 ' + p.descripcion : '', (+p.lat).toFixed(6) + ', ' + (+p.lon).toFixed(6), enlace || ''].filter(Boolean).join('\n');
}
