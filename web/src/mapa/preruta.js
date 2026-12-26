// ➕ Pre-ruta desde el mapa (mapa_rapido.html): agrega lotes a la pre-ruta de una cuadrilla sin ir a Subsanaciones.
// La pre-ruta de cada cuadrilla se guarda completa (rpc guardar_ruta, 0019): se lee la de la base justo antes, se le suman
// los lotes nuevos con la misma regla de Subsanaciones (agregarParadas: si el lote ya está, queda la fecha de ejecución más
// reciente) y se manda todo, conservando lo que ya tenía cada parada (hora de carga, en curso, sin fotos, para después).

function txt(v) { return String(v == null ? '' : v).trim(); }
// Mismo identificador que Subsanaciones: número de lote sin ceros a la izquierda o la microrruta en mayúsculas
export function idParada(v) { var s = txt(v); return /^\d+$/.test(s) ? String(+s) : s.toUpperCase(); }
export function cuadDe(v) { return txt(v).replace(/^C\s*/i, ''); }

// filas: filas de la tabla rutas de esa cuadrilla (lote, fecha_ejecucion, orden, cargada, en_curso, sin_fotos, despues, por_llegada)
// nuevas: [{ id, fecha (aaaa-mm-dd) }] · ahora: marca ISO de la carga
// -> { paradas (para guardar_ruta, en orden), agregados: [ids], actualizados: [ids], iguales: [ids] }
export function mezclarParadas(filas, nuevas, ahora) {
    var orden = (filas || []).slice().sort(function (a, b) { return (Number(a.orden) || 1e9) - (Number(b.orden) || 1e9); });
    var llegada = orden.some(function (f) { return !!f.por_llegada; });
    var paradas = orden.map(function (f) {
        return { lote: idParada(f.lote), fecha: txt(f.fecha_ejecucion).slice(0, 10), cargada: txt(f.cargada), encurso: txt(f.en_curso),
            sinfotos: txt(f.sin_fotos), despues: !!f.despues, llegada: llegada };
    }).filter(function (p) { return p.lote; });
    var res = { agregados: [], actualizados: [], iguales: [] };
    (nuevas || []).forEach(function (n) {
        var id = idParada(n.id), fecha = txt(n.fecha).slice(0, 10);
        if (!id) return;
        var ya = paradas.filter(function (p) { return p.lote === id; })[0];
        if (!ya) {
            paradas.push({ lote: id, fecha: fecha, cargada: ahora || '', encurso: '', sinfotos: '', despues: false, llegada: llegada });
            res.agregados.push(id);
        } else if (fecha && (!ya.fecha || fecha > ya.fecha)) { ya.fecha = fecha; res.actualizados.push(id); }
        else res.iguales.push(id);
    });
    res.paradas = paradas;
    return res;
}

// ✕ Quitar de la pre-ruta: las paradas de la base sin ese lote, conservando el orden y lo demás de cada una.
// -> { paradas (para guardar_ruta), antes (todas, para ↶ Deshacer), quitado: true si estaba }
export function quitarParadas(filas, id) {
    var todas = mezclarParadas(filas, [], '').paradas, q = idParada(id);
    var paradas = todas.filter(function (p) { return p.lote !== q; });
    return { paradas: paradas, antes: todas, quitado: paradas.length !== todas.length };
}
// Cuadrillas cuya pre-ruta (copia de Subsanaciones: [{ cuadrilla, lote }]) tiene el lote -> ['2', …]
export function cuadrillasConLote(rutas, id) {
    var q = idParada(id), out = [];
    (rutas || []).forEach(function (r) { var c = cuadDe(r.cuadrilla); if (q && idParada(r.lote) === q && out.indexOf(c) === -1) out.push(c); });
    return out;
}

// Lotes elegidos agrupados por cuadrilla (en el orden en que aparecen); los que no tienen cuadrilla van en '' (falta elegirla)
export function porCuadrilla(lotes) {
    var grupos = [];
    (lotes || []).forEach(function (l) {
        var c = cuadDe(l.cuad), g = grupos.filter(function (x) { return x.cuad === c; })[0];
        if (!g) { g = { cuad: c, lotes: [] }; grupos.push(g); }
        g.lotes.push(l);
    });
    return grupos;
}

// aaaa-mm-dd -> dd/mm/aaaa; marca ISO -> «dd/mm/aaaa HH:mm:ss» en hora de Colombia (como la copia de Subsanaciones)
function fechaTexto(v) { var m = txt(v).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
export function momentoTexto(v) {
    var d = new Date(txt(v));
    if (!txt(v) || isNaN(d)) return '';
    var p = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
        .formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    return p.day + '/' + p.month + '/' + p.year + ' ' + (p.hour === '24' ? '00' : p.hour) + ':' + p.minute + ':' + p.second;
}
// Filas que devuelve guardar_ruta -> como las guarda Subsanaciones en su copia del equipo (subsanaciones_cache.rutas)
export function aCopia(filas) {
    return (filas || []).map(function (f) {
        return { cuadrilla: txt(f.cuadrilla), lote: txt(f.lote), fecha: fechaTexto(f.fecha_ejecucion), orden: f.orden == null ? '' : String(f.orden),
            cargada: momentoTexto(f.cargada), encurso: momentoTexto(f.en_curso), sinfotos: txt(f.sin_fotos), despues: !!f.despues, llegada: !!f.por_llegada, act: txt(f.actualizado) };
    });
}
