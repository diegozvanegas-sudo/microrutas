// ✓ Marcar subsanado desde la ficha del mapa (mapa_rapido.html), en una ventana del mapa y con la evidencia (fotos → PDF →
// Drive) como en Subsanaciones. Lo que cambia es lo mismo que hace subsanarYa en src/subsanaciones/app.js: los ítems en NO
// pasan a SI (menos la afectación a árboles, que no se subsana y va para descuento) y la fecha de subsanación.
import { fijarItems, itemsSubsanables, itemsNoSubsanables } from '../subsanaciones/estado.js';

function txt(v) { return String(v == null ? '' : v).trim(); }

// r: visita (como la copia de Subsanaciones); items / itemsOp: catálogo de ítems de la copia
// -> { pasan: [ítems que pasan a SI], quedan: [ítems de árboles que siguen en NO] }
export function planSubsanar(r, items, itemsOp) {
    fijarItems(items || [], itemsOp || []);
    return { pasan: itemsSubsanables(r || {}), quedan: itemsNoSubsanables(r || {}) };
}

// Lo que se manda a enviar('actualizar'): fecha aaaa-mm-dd, observación y enlace de la evidencia (si hay)
export function cambioSubsanar(pasan, d) {
    d = d || {};
    var c = { 'FECHA SUBSANACIÓN': txt(d.fecha) };
    if (txt(d.obs)) c['OBSERVACIÓN SUBSANACIÓN'] = txt(d.obs);
    if (txt(d.evidencia)) c.EVIDENCIA = txt(d.evidencia);
    (pasan || []).forEach(function (it) { c[it] = 'SI'; });
    return c;
}

// Nombre del PDF de evidencia, igual que en Subsanaciones: Z2CC0092_Lote289_subsanacion_03-12-2026
export function nombrePdf(r, fecha) {
    r = r || {};
    var p = txt(fecha).split('-'), lote = txt(r.LOTE);
    return [txt(r.MICRORRUTA).toUpperCase(), lote && lote !== 'NA' ? 'Lote' + lote : '', 'subsanacion', p.length === 3 ? p[2] + '-' + p[1] + '-' + p[0] : '']
        .filter(Boolean).join('_');
}
