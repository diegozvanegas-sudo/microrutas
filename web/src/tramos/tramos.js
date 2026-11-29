// 🚶 Tramos a revisar (menú Aseo): lógica sin pantalla.
// Un tramo es lo que piden revisar en un recorrido de la Interventoría del Área de Servicio de Aseo: una calle «entre»,
// un cruce o los alrededores de un sitio (La Macarena, el estadio, una pista de patinaje…). Se registra pendiente, se
// ubica y se dibuja en el 🗺️ Mapa rápido y, al revisarlo, sale el mensaje listo para copiar al grupo de WhatsApp.
// Tabla tramos_revisar (0034): la página cambia los datos del tramo y la revisión; el mapa solo el dibujo (geo).
//   tramo: { id, fecha, zona, tramo, tipo, estado: 'pendiente' | 'revisado', hallazgos: [], companero, menciones,
//            admin, nota, mensaje, geo, quitado, hora (ms) }
//   geo:   { puntos: [[lat, lon]], lineas: [[[lat, lon], …]], areas: [[[lat, lon], …]], auto } (auto: ubicado solo, aproximado)

export var TIPOS = [
    ['previo', 'Recorrido previo'],
    ['recorrido', 'Recorrido de verificación'],
    ['evento', 'Posterior a un evento'],
    ['seguimiento', 'Seguimiento a lo reportado']
];
// Lo que se encuentra en el recorrido: clave, nombre en la casilla y cómo va en la frase
export var HALLAZGOS = [
    ['rcd', 'RCD', 'materiales RCD'],
    ['voluminosos', 'Voluminosos', 'voluminosos'],
    ['vegetal', 'Residuos vegetales', 'residuos vegetales'],
    ['ordinarios', 'Ordinarios', 'residuos ordinarios dispersos'],
    ['llantas', 'Llantas', 'llantas'],
    ['habitante', 'Habitante de calle', ''],
    ['sin', 'Sin novedades', '']
];
export var MAX_TEXTO = 600, MAX_NOTA = 1000, MAX_MENSAJE = 3000;

function limpio(s, max) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max || 200); }
function lista(xs) { return xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' y ' + xs[xs.length - 1]; }
export function nuevoIdTramo(ahora) { return 't:' + (ahora || Date.now()).toString(36) + Math.random().toString(36).slice(2, 6); }
export function nombreTipo(t) { var x = TIPOS.find(function (p) { return p[0] === t; }); return x ? x[1] : TIPOS[0][1]; }

// Saludo según la hora del día (0-23)
export function saludo(hora) { return hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches'; }

// «zona 4», «Zona 4», «4» → «zona 4»; vacío si no hay
export function textoZona(z) {
    z = limpio(z, 40);
    if (!z) return '';
    return /^\d+$/.test(z) ? 'zona ' + z : z.replace(/^zona\b/i, 'zona');
}

// El mensaje para el grupo, con el mismo tono de los que manda la interventoría. hora: 0-23 (para el saludo)
export function mensajeTramo(t, hora) {
    t = t || {};
    var h = (t.hallazgos || []).filter(function (k) { return HALLAZGOS.some(function (x) { return x[0] === k; }); });
    var tramo = limpio(t.tramo, MAX_TEXTO).replace(/^["«“]+|["»”]+$/g, ''), zona = textoZona(t.zona);
    var comp = limpio(t.companero, 80);
    if (comp && !/^@/.test(comp)) comp = '@' + comp;
    var hace = { previo: 'recorrido previo', recorrido: 'recorrido de verificación', evento: 'recorrido posterior al evento',
        seguimiento: 'recorrido de seguimiento' }[t.tipo] || 'recorrido previo';
    var por = zona ? 'por los tramos correspondientes a ' + zona + ': "' + tramo + '"' : 'por ' + (tramo || 'el sector asignado');
    var p1 = saludo(hora == null ? 12 : hora) + ', la Interventoría del Área de Servicio de Aseo realiza ' + hace +
        (comp ? ' con el compañero ' + comp : '') + ' ' + por + '.';

    var residuos = HALLAZGOS.filter(function (x) { return x[2] && h.indexOf(x[0]) !== -1; }).map(function (x) { return x[2]; });
    var habitante = h.indexOf('habitante') !== -1, p2;
    var atencion = (t.admin ? 'fueron reportados a los grupos correspondientes y se notificó al administrador por interno' : 'fueron dirigidos a los grupos correspondientes') +
        ' para ser atendidos a la mayor brevedad posible.';
    // Sin nada marcado no se afirma nada: falta decir qué se encontró (o «Sin novedades»)
    if (!h.length) p2 = '';
    else if (t.tipo === 'seguimiento' && !residuos.length && !habitante) p2 = 'Se verifica que los puntos reportados fueron atendidos y no se identificaron novedades nuevas durante el recorrido.';
    else if (!residuos.length && !habitante) p2 = 'El sector se encuentra en buen estado de limpieza y no se identificaron novedades durante el recorrido.';
    else if (!residuos.length) p2 = 'Durante el recorrido se evidencia presencia de habitante de calle en el sector, lo cual ' + atencion.replace('fueron reportados', 'fue reportado').replace('fueron dirigidos', 'fue dirigido');
    else p2 = 'Durante el recorrido se evidencian puntos con ' + lista(residuos) + (habitante ? ', además de presencia de habitante de calle' : '') + ', los cuales ' + atencion;

    var nota = String(t.nota || '').trim().slice(0, MAX_NOTA);
    var menciones = String(t.menciones || '').slice(0, 300).split(/\s*[,;\n]\s*|\s+(?=@)/).map(function (m) { return m.trim(); }).filter(Boolean)
        .map(function (m) { return /^@/.test(m) ? m : '@' + m; }).join(' ');
    return [p1, p2, nota, menciones].filter(Boolean).join('\n');
}

// ---------- Ubicar el tramo desde el texto ----------
// Saca los cruces que dice el texto, para ubicarlos con los cruces guardados del mapa (js/direcciones.js, leerDireccion):
//   «calle 50 entre carreras 65 y 63A»   → una línea: Calle 50 con Carrera 65 → Calle 50 con Carrera 63A
//   «carrera 65 con calle 55-50»         → un punto: Carrera 65 con Calle 55
//   «Carrera 117H, Calles 64, 63 y 62D»  → una línea por la carrera 117H en esos cruces
// → [{ forma: 'punto' | 'linea', dirs: ['Calle 50 con Carrera 65', …] }]
var TIPO_VIA = {
    calle: 'calle', calles: 'calle', cl: 'calle', cll: 'calle', clle: 'calle',
    carrera: 'carrera', carreras: 'carrera', cr: 'carrera', cra: 'carrera', kr: 'carrera', kra: 'carrera', carr: 'carrera',
    diagonal: 'diagonal', diagonales: 'diagonal', dg: 'diagonal', diag: 'diagonal',
    transversal: 'transversal', transversales: 'transversal', tv: 'transversal', tr: 'transversal',
    circular: 'circular', circulares: 'circular', cq: 'circular', cir: 'circular'
};
var PLURAL = { calles: 1, carreras: 1, diagonales: 1, transversales: 1, circulares: 1 };
function mayus(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
export function crucesDelTexto(texto) {
    var t = String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
        .replace(/(\d)\s*-\s*\d+/g, '$1')                 // 55-50 → 55 (la placa no sirve para el cruce)
        .replace(/[#.,;:()"«»“”/]/g, ' ').replace(/\b(\d{1,3})\s+([a-h]{1,2})\b(?!\s+(?:la|el|los|las|lo|un|una)\b)/g, '$1$2')   // 63 A → 63a (no «65 a la calle»)
        .split(/\s+/).filter(Boolean);
    function num(i) { var m = /^(\d{1,3}[a-h]{0,2})$/.exec(t[i] || ''); if (!m) return null; var s = m[1].toUpperCase(); if (t[i + 1] === 'sur') s += ' Sur'; return s; }
    function via(tipo, n) { return mayus(tipo) + ' ' + n; }
    // Números seguidos de una vía de otro tipo: «carreras 65 y 63A», «calles 64, 63 y 62D». Devuelve [nums, siguiente i]
    function serie(i) {
        var ns = [];
        while (i < t.length) {
            var n = num(i);
            if (n) { ns.push(n); i += /sur$/i.test(n) ? 2 : 1; continue; }
            if (t[i] === 'y' || t[i] === 'e' || t[i] === 'bis') { i++; continue; }
            break;
        }
        return [ns, i];
    }
    var grupos = [], ppal = null, i = 0;
    while (i < t.length) {
        var w = t[i], tipo = TIPO_VIA[w];
        if (tipo && num(i + 1)) {
            if (ppal && PLURAL[w] && ppal.tipo !== tipo && ppal.recien) {
                // «Carrera 117H, Calles 64, 63 y 62D»: los cruces de la principal
                var s0 = serie(i + 1);
                if (s0[0].length) grupos.push({ forma: s0[0].length > 1 ? 'linea' : 'punto', dirs: s0[0].map(function (n) { return via(ppal.tipo, ppal.n) + ' con ' + via(tipo, n); }) });
                ppal = null; i = s0[1]; continue;
            }
            ppal = { tipo: tipo, n: num(i + 1), recien: true };
            i += /sur$/i.test(ppal.n) ? 3 : 2;
            continue;
        }
        if ((w === 'entre' || w === 'con' || w === 'desde' || w === 'hasta' || w === 'x') && ppal) {
            var j = i + 1;
            while (/^(la|el|los|las|a|al)$/.test(t[j] || '')) j++;
            var otro = TIPO_VIA[t[j]];
            if (otro) j++;
            otro = otro || (ppal.tipo === 'calle' || ppal.tipo === 'diagonal' ? 'carrera' : 'calle');
            var s = serie(j);
            if (s[0].length && otro !== ppal.tipo) {
                var dirs = s[0].map(function (n) { return via(ppal.tipo, ppal.n) + ' con ' + via(otro, n); });
                // «desde … hasta …»: se juntan en la misma línea
                var ult = grupos[grupos.length - 1];
                if (w === 'hasta' && ult && ult.desde) { ult.dirs = ult.dirs.concat(dirs); ult.forma = 'linea'; delete ult.desde; }
                else grupos.push({ forma: dirs.length > 1 ? 'linea' : 'punto', dirs: dirs, desde: w === 'desde' || undefined });
                ppal.recien = false;
                i = s[1]; continue;
            }
        }
        if (ppal && w !== 'y') ppal.recien = false;
        i++;
    }
    return grupos.map(function (g) { return { forma: g.forma, dirs: g.dirs }; });
}

// El nombre del sitio para buscarlo cuando el texto no trae cruces: «revisar los alrededores de La Macarena» → «La Macarena»
export function lugarDelTexto(texto) {
    var s = limpio(texto, MAX_TEXTO).replace(/["«»“”]/g, '');
    s = s.replace(/^(revisar|recorrer|recorrido( previo)?|verificar)\s+(por\s+)?/i, '')
        .replace(/^(los\s+|el\s+)?(alrededores|entorno|perímetro|perimetro|periferia|sector|zona)\s+(de(l)?|a)\s+/i, '')
        .replace(/^(el|la|los|las)\s+(?=(estadio|pista|parque|unidad|plaza|centro|coliseo|cancha|placa|teatro|cementerio|hospital|universidad|iglesia|glorieta|puente|estación|estacion)\b)/i, '');
    return s.split(/\s*[(,;]\s*/)[0].trim();
}

// Los cruces ubicados de un tramo tienen que quedar cerca unos de otros: el mismo cruce existe en Bello o Itagüí y el
// buscador a veces cae allá. puntos: [{ p: [lat, lon], dir, grupo }] · dentro(p): true si cae en la zona de los lotes.
// Se queda el grupo más grande de puntos a menos de maxM entre sí (primero los de la zona de los lotes).
// → { puntos (los que quedan), quitados: [dir] }
export function quitarLejanos(puntos, maxM, dentro) {
    maxM = maxM || 3000;
    var todos = (puntos || []).filter(function (x) { return x && x.p && isFinite(x.p[0]) && isFinite(x.p[1]); });
    if (todos.length < 2 && !dentro) return { puntos: todos, quitados: [] };
    var cand = dentro && todos.some(function (x) { return dentro(x.p); }) ? todos.filter(function (x) { return dentro(x.p); }) : todos;
    function m(a, b) {
        var k = 111320, dy = (a[0] - b[0]) * k, dx = (a[1] - b[1]) * k * Math.cos((a[0] + b[0]) / 2 * Math.PI / 180);
        return Math.hypot(dx, dy);
    }
    var ancla = null, mejor = -1;
    cand.forEach(function (x) {
        var n = cand.filter(function (y) { return m(x.p, y.p) <= maxM; }).length;
        if (n > mejor) { mejor = n; ancla = x; }
    });
    var quedan = ancla ? todos.filter(function (x) { return m(x.p, ancla.p) <= maxM; }) : [];
    return { puntos: quedan, quitados: todos.filter(function (x) { return quedan.indexOf(x) === -1; }).map(function (x) { return x.dir; }) };
}

// ---------- Dibujo ----------
export function geoVacia(g) { return !g || !((g.puntos || []).length || (g.lineas || []).length || (g.areas || []).length); }
// Deja solo coordenadas válidas (lo que viene de la base o del equipo)
export function geoLimpia(g) {
    if (!g || typeof g !== 'object') return null;
    function par(p) { return Array.isArray(p) && isFinite(p[0]) && isFinite(p[1]) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180 ? [+(+p[0]).toFixed(6), +(+p[1]).toFixed(6)] : null; }
    function serieDe(xs, min) { return (Array.isArray(xs) ? xs : []).map(function (l) { return (Array.isArray(l) ? l : []).map(par).filter(Boolean); }).filter(function (l) { return l.length >= min; }).slice(0, 30); }
    var o = { puntos: (Array.isArray(g.puntos) ? g.puntos : []).map(par).filter(Boolean).slice(0, 50), lineas: serieDe(g.lineas, 2), areas: serieDe(g.areas, 3) };
    if (g.auto) o.auto = true;
    return geoVacia(o) ? null : o;
}
// Esquinas de una zona en orden, dándole la vuelta (por el ángulo desde su centro): así el borde no se cruza aunque
// se hayan tocado en desorden. [[lat, lon], …] → la misma lista ordenada (no cambia la original)
export function ordenarEsquinas(pts) {
    if (!Array.isArray(pts) || pts.length < 4) return (pts || []).slice();
    var la = 0, lo = 0;
    pts.forEach(function (p) { la += p[0]; lo += p[1]; });
    la /= pts.length; lo /= pts.length;
    var k = Math.cos(la * Math.PI / 180);
    return pts.slice().sort(function (a, b) {
        return Math.atan2(a[0] - la, (a[1] - lo) * k) - Math.atan2(b[0] - la, (b[1] - lo) * k);
    });
}

// Punto medio de todo lo dibujado (para 🧭 Cómo llegar y para centrar): [lat, lon] o null
export function centroGeo(g) {
    var ps = [];
    if (!g) return null;
    (g.puntos || []).forEach(function (p) { ps.push(p); });
    (g.lineas || []).concat(g.areas || []).forEach(function (l) { l.forEach(function (p) { ps.push(p); }); });
    if (!ps.length) return null;
    var la = 0, lo = 0;
    ps.forEach(function (p) { la += p[0]; lo += p[1]; });
    return [la / ps.length, lo / ps.length];
}

// ---------- Base (tramos_revisar, 0034) ----------
function fecha(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? String(s) : ''; }
export function normalTramo(x) {
    x = x || {};
    return {
        id: String(x.id || ''), fecha: fecha(x.fecha), zona: limpio(x.zona, 40), tramo: limpio(x.tramo, MAX_TEXTO),
        tipo: TIPOS.some(function (p) { return p[0] === x.tipo; }) ? x.tipo : 'previo', estado: x.estado === 'revisado' ? 'revisado' : 'pendiente',
        hallazgos: (Array.isArray(x.hallazgos) ? x.hallazgos : []).filter(function (k) { return HALLAZGOS.some(function (h) { return h[0] === k; }); }),
        companero: limpio(x.companero, 80), menciones: limpio(x.menciones, 300), admin: !!x.admin,
        nota: String(x.nota || '').trim().slice(0, MAX_NOTA), mensaje: String(x.mensaje || '').trim().slice(0, MAX_MENSAJE),
        geo: geoLimpia(x.geo), quitado: !!x.quitado, hora: +x.hora || 0
    };
}
export function deFilaTramo(r) { return normalTramo(Object.assign({}, r, { hora: Date.parse(r.actualizado) || 0 })); }
// Lo que guarda la página (sin el dibujo: ese lo cambia el mapa, así no se pisan)
export function aFilaTramo(t) {
    var n = normalTramo(t);
    return { id: n.id, fecha: n.fecha || null, zona: n.zona, tramo: n.tramo, tipo: n.tipo, estado: n.estado, hallazgos: n.hallazgos,
        companero: n.companero, menciones: n.menciones, admin: n.admin, nota: n.nota, mensaje: n.mensaje, quitado: n.quitado,
        actualizado: new Date(n.hora || Date.now()).toISOString() };
}

// base: { id: tramo } · locales: { id: tramo con cambios sin subir } → lista (sin los quitados), pendientes primero y luego por fecha
export function mezclarTramos(base, locales) {
    var por = {};
    base = base || {}; locales = locales || {};
    Object.keys(base).forEach(function (k) { por[k] = normalTramo(base[k]); });
    Object.keys(locales).forEach(function (k) {
        var l = locales[k], b = base[k];
        if (!b || (l.hora || 0) > (b.hora || 0)) por[k] = Object.assign(normalTramo(Object.assign({}, l, { geo: (b && b.geo) || l.geo })), { pendienteSubir: true });
    });
    return Object.keys(por).map(function (k) { return por[k]; }).filter(function (t) { return t.id && !t.quitado; })
        .sort(function (a, b) { return (a.estado === 'revisado') - (b.estado === 'revisado') || (b.fecha || '').localeCompare(a.fecha || '') || b.hora - a.hora; });
}

// Contadores de arriba
export function cuentaTramos(lista, hoyIso) {
    var c = { total: lista.length, pendientes: 0, revisadosHoy: 0, sinUbicar: 0 };
    lista.forEach(function (t) {
        if (t.estado === 'pendiente') { c.pendientes++; if (geoVacia(t.geo)) c.sinUbicar++; }
        else if (t.fecha === hoyIso) c.revisadosHoy++;
    });
    return c;
}
