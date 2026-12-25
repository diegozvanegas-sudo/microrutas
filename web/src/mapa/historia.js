// 🕘 Historia del lote (ficha del Mapa rápido): todo lo que ya sabe la ficha en una sola línea de tiempo, de lo último a lo
// primero. Recibe lo que arma infoLote (ficha.js); no lee nada aparte.
var TOPE = 80;
function minus(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); }
function m2(n) { return Math.round(n).toLocaleString('es-CO') + ' m²'; }
// → [{ fecha: 'aaaa-mm-dd', icono, clase: 'bien'|'mal'|'gris', texto, visita? }]
export function historiaLote(info) {
    var out = [];
    function poner(fecha, icono, clase, texto, visita) { if (/^\d{4}-\d{2}-\d{2}$/.test(fecha || '')) out.push({ fecha: fecha, icono: icono, clase: clase, texto: texto, visita: visita || '' }); }
    (info.todasVisitas || []).forEach(function (v) {
        var mal = v.estado === 'PENDIENTE';
        poner(v.fecha, '📋', mal ? 'mal' : v.estado === 'CERRADO' ? 'gris' : 'bien', 'Visita' + (v.op ? ' en operación' : '') + ' · ' + (minus(v.estado) || 'sin estado') + (v.nNo ? ' (' + v.nNo + ' en NO)' : ''), v.id);
        if (v.subsanada) poner(v.subsanada, '✓', 'bien', 'Novedad subsanada', v.id);
    });
    (info.reportes || []).forEach(function (f) { poner(f, '✂️', 'gris', 'Corte reportado por la cuadrilla'); });
    (info.descuentos || []).forEach(function (d) { poner(d.fecha, '💸', 'mal', 'Descuento · ' + d.tipo + (d.area ? ' · ' + m2(d.area) : '')); });
    (info.adiciones || []).forEach(function (d) { poner(d.fecha, '➕', 'bien', 'Adición · ' + d.tipo + (d.area ? ' · ' + m2(d.area) : '')); });
    (info.requerimientos || []).forEach(function (r) { poner(r.fecha, '📨', 'mal', 'Requerimiento ' + (r.radicado || 'sin radicado') + ' · ' + minus(r.estado)); });
    (info.pqrs || []).forEach(function (p) { poner(p.fecha, '📝', /abierto/i.test(p.estado) ? 'mal' : 'gris', 'PQR ' + (p.radicado || 'sin ID') + ' · ' + minus(p.estado)); });
    var a = info.auditoria;
    if (a) poner(String(a.actualizado).slice(0, 10), '📷', a.novedades.length ? 'mal' : 'bien', 'Auditoría de fotos' + (a.quincena ? ' ' + a.quincena : '') + ' · ' + (a.novedades.length ? a.novedades.length + (a.novedades.length === 1 ? ' novedad' : ' novedades') : 'sin novedad'));
    // El mismo día: primero lo que pasó de último (la subsanación va después de su visita)
    return out.map(function (x, i) { return [x, i]; }).sort(function (a, b) { return b[0].fecha.localeCompare(a[0].fecha) || b[1] - a[1]; }).map(function (x) { return x[0]; });
}
export function htmlHistoria(info, esc) {
    var h = historiaLote(info), anio = '';
    if (h.length < 2) return '';
    return '<details class="hist-lote"><summary>🕘 Toda la historia del lote <span class="sub-f">· ' + h.length + ' hechos</span></summary><ul class="lista-f">' + h.slice(0, TOPE).map(function (x) {
        var a = x.fecha.slice(0, 4), cab = a !== anio ? '<li class="hist-anio">' + a + '</li>' : '';
        anio = a;
        return cab + '<li><span class="punto-f ' + x.clase + '"></span>' + x.fecha.slice(8, 10) + '/' + x.fecha.slice(5, 7) + ' · <span aria-hidden="true">' + x.icono + '</span> ' + esc(x.texto) +
            (x.visita && x.icono === '📋' ? ' <a class="enlace-f" data-visita="' + esc(x.visita) + '" href="subsanaciones.html?ver=' + encodeURIComponent(x.visita) + '">ver</a>' : '') + '</li>';
    }).join('') + (h.length > TOPE ? '<li class="sub-f">y ' + (h.length - TOPE) + ' más antiguos</li>' : '') + '</ul></details>';
}
