// 💾 Resúmenes de horas extras guardados en este equipo: solo totales por fechas. Sin nombres, cédulas, rutas ni controles.
var CLAVE = 'horas_resumenes', TOPE = 60;
// filas: las del resultado · r: resumen(filas) · suma: { od, on, fd, fn, total } · conductores: cuántos
export function resumenGuardable(filas, r, suma, conductores, ahora) {
    var fechas = filas.map(function (f) { return f.fecha; }).filter(function (f) { return /^\d{4}-\d{2}-\d{2}$/.test(f || ''); }).sort();
    return { desde: fechas[0] || '', hasta: fechas[fechas.length - 1] || '', total: r.total, conductores: conductores, tripulantes: r.total - conductores,
        ok: r.ok, mas: r.mas, menos: r.menos, sinhora: r.sinhora, nada: r.nada, minReportados: r.minReportados, minReales: r.minReales,
        od: suma.od, on: suma.on, fd: suma.fd, fn: suma.fn, horas: suma.total, guardado: ahora };
}
export function leerResumenes(almacen) { try { var v = JSON.parse(almacen.getItem(CLAVE)); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function igual(a, b) { return a.desde === b.desde && a.hasta === b.hasta; }
// Las mismas fechas se reemplazan. → la lista, o null si no hay espacio
export function guardarResumen(almacen, x) {
    var l = [x].concat(leerResumenes(almacen).filter(function (y) { return !igual(x, y); })).sort(function (a, b) { return b.hasta.localeCompare(a.hasta) || b.desde.localeCompare(a.desde); }).slice(0, TOPE);
    try { almacen.setItem(CLAVE, JSON.stringify(l)); return l; } catch (e) { return null; }
}
export function quitarResumen(almacen, desde, hasta) {
    var l = leerResumenes(almacen).filter(function (y) { return !igual({ desde: desde, hasta: hasta }, y); });
    try { almacen.setItem(CLAVE, JSON.stringify(l)); } catch (e) { /* queda como estaba */ }
    return l;
}
