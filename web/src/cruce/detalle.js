// 📋 Detalle de los reportes guardados del 📊 Cruce (lógica sin pantalla; la ventana está en detalle_ui.js).
// Un reporte: { fecha, cuad, items: [{ mr, lote }], texto, pendiente }. Los que vienen de la pre-ruta de Subsanaciones
// traen el texto fijo TEXTO_PRERUTA (src/subsanaciones/app.js, aCruce); los pegados de WhatsApp, el texto del mensaje.
// Si a un reporte pegado se le suman después lotes de la pre-ruta, queda con el texto de WhatsApp (no se sabe lote por lote).
import { diaCorto } from './cruce.js';

export var TEXTO_PRERUTA = 'Lotes ejecutados cargados en la pre-ruta de Subsanaciones';
export function origenReporte(r) { return (r && r.texto || '').trim() === TEXTO_PRERUTA ? 'preruta' : 'whatsapp'; }
export function rotuloItem(it) { return it.lote && !/^N\/?A$/i.test(it.lote) ? String(it.lote) : it.mr; }

// Para buscar: sin espacios ni mayúsculas, y «043» = «43»
function normal(v) { v = String(v || '').toUpperCase().replace(/\s+/g, ''); return /^\d+$/.test(v) ? String(+v) : v; }

// filtro: { cuad: '4' | '', origen: 'preruta' | 'whatsapp' | '', buscar: 'z1cc0125, 43' }
// Más reciente primero; con «buscar» quedan solo las microrrutas que coinciden (y los reportes que tengan alguna)
export function filtrarReportes(reportes, filtro) {
    filtro = filtro || {};
    var busc = String(filtro.buscar || '').split(/[,;\s]+/).map(normal).filter(Boolean);
    var coincide = function (it) { var mr = normal(it.mr), lo = normal(it.lote); return busc.some(function (b) { return mr.indexOf(b) !== -1 || lo === b; }); };
    return (reportes || []).filter(function (r) {
        return (!filtro.cuad || String(r.cuad) === String(filtro.cuad)) && (!filtro.origen || origenReporte(r) === filtro.origen);
    }).map(function (r) {
        var items = busc.length ? (r.items || []).filter(coincide) : (r.items || []).slice();
        return Object.assign({}, r, { items: items, total: (r.items || []).length, origen: origenReporte(r) });
    }).filter(function (r) { return !busc.length || r.items.length; })
        .sort(function (a, b) { return b.fecha.localeCompare(a.fecha) || (Number(a.cuad) || 999) - (Number(b.cuad) || 999); });
}

// Agrupa por día (para pintar un encabezado por fecha)
export function porDia(lista) {
    var dias = [];
    lista.forEach(function (r) { var d = dias[dias.length - 1]; if (!d || d.fecha !== r.fecha) dias.push(d = { fecha: r.fecha, reportes: [] }); d.reportes.push(r); });
    return dias;
}

export function resumenReportes(lista) {
    var dias = {}, cuads = {}, items = 0;
    lista.forEach(function (r) { dias[r.fecha] = 1; cuads[r.cuad] = 1; items += r.items.length; });
    return { reportes: lista.length, items: items, dias: Object.keys(dias).length, cuadrillas: Object.keys(cuads).length };
}

// Para WhatsApp: un renglón por reporte
export function textoDetalle(lista) {
    return lista.map(function (r) {
        return '*' + diaCorto(r.fecha) + ' · C' + r.cuad + '* (' + r.items.length + (r.origen === 'preruta' ? ', pre-ruta' : '') + '): ' + r.items.map(rotuloItem).join(', ');
    }).join('\n');
}
