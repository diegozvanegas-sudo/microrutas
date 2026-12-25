// De una visita vencida (o con afectación a árboles) a un 💸 Descuento lleno: descuentos.html?visita=SUB-00042.
// Solo pone lo que dice la visita. El área queda por dibujar: la visita no dice cuánta fue.
import { plazoVisita, itemsEnNo, itemsNoSubsanables, limpiarObs, esOp, PLAZO_D, diasPlazo } from '../subsanaciones/estado.js';
import { buscarLote, textosDeTipo } from './descuentos.js';

function iso(s) {
    var m = String(s || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : /^\d{4}-\d{2}-\d{2}/.test(String(s || '')) ? String(s).slice(0, 10) : '';
}
function lista(l) { return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' y ' + l[l.length - 1]; }
// r: la visita con las columnas de la app · lotes: direcciones_lotes.js → { descuento } o { error }
export function descuentoDeVisita(r, lotes, vacio) {
    var p = plazoVisita(r);
    if (!p) return { error: 'La visita ' + (r.ID || '') + ' ya no está pendiente: no hay qué descontar.' };
    if (!p.descuento) return { error: 'La visita ' + r.ID + ' todavía está en plazo (quedan ' + p.resta + ' días).' };
    var x = buscarLote(r.MICRORRUTA, lotes) || (String(r.MICRORRUTA || '').trim() ? null : buscarLote(r.LOTE, lotes));
    if (!x) return { error: 'El lote de la visita ' + r.ID + ' no está en los datos de lotes: agréguelo a mano.' };
    var arbol = itemsNoSubsanables(r), obs = limpiarObs(String(r['OBSERVACIONES NOVEDADES'] || '')).trim();
    var items = itemsEnNo(r).map(function (i) { return i.toLowerCase(); });
    var plazo = Math.min.apply(null, itemsEnNo(r).concat(obs || []).map(function (t) { var d = diasPlazo(t, esOp(r)); return d == null || d < 0 ? PLAZO_D : d; }));
    var d = Object.assign({}, vacio, {
        tipo: 'no_subsanado', fecha: iso(r['FECHA DE LA VISITA']),
        campos: { novedad: [lista(items), /^SIN NOVEDAD$/i.test(obs) ? '' : obs].filter(Boolean).join(': ').replace(/[.\s]+$/, ''),
            motivo: arbol.length ? 'no se puede subsanar' : plazo === 0 ? 'debía corregirse el mismo día y no fue corregida' : 'no fue corregida en el plazo de ' + plazo + ' días',
            lugar: x.dir || '' },
        filas: [{ mr: x.mr, lote: x.lote, cuad: x.cuad, dir: x.dir, areaBase: Math.round(x.areaBase), areaDescontar: 0, manual: false, dibujo: [] }]
    });
    d.textos = textosDeTipo(d.tipo, d);
    return { descuento: d };
}
