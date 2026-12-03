// «✅ Revisado sin novedad» guardado desde la ficha del mapa (mapa_rapido.html), sin ir a Subsanaciones.
// Arma la visita de lote ejecutado con todos los ítems en SI. Si falta algo que la visita necesita (interventor, fecha
// de ejecución, ítems), dice qué falta y la ficha abre Subsanaciones como antes para llenarlo a mano.
import { ejecucionDelMapa, cuadrillaDelMapa } from '../subsanaciones/sinnovedad.js';

function txt(v) { return String(v == null ? '' : v).trim(); }

// d: { mr, lote, cuad, area, ejec (aaaa-mm-dd del último reporte), interventor, usuario, items: [nombres activos], hoy }
// -> { registro } o { falta: ['el interventor', ...] }
export function registroSinNovedad(d) {
    d = d || {};
    var mr = txt(d.mr).toUpperCase(), lote = txt(d.lote), interventor = txt(d.interventor);
    var ejec = ejecucionDelMapa(d.ejec, d.hoy), items = (d.items || []).map(txt).filter(Boolean);
    var falta = [!mr && !lote && 'el lote', !interventor && 'el interventor', !ejec && 'la fecha de ejecución',
        !items.length && 'los ítems de la visita'].filter(Boolean);
    if (falta.length) return { falta: falta };
    var z = mr.match(/^Z(\d+)/i);
    var r = {
        MICRORRUTA: mr, LOTE: lote && lote !== 'NA' ? lote : '', ZONA: z ? String(+z[1]) : '', CUADRILLA: cuadrillaDelMapa(d.cuad),
        'ÁREA M2': txt(d.area), 'FECHA DE EJECUCIÓN': ejec, 'FECHA DE LA VISITA': d.hoy, INTERVENTOR: interventor,
        'OBSERVACIONES NOVEDADES': '', TIPO: 'EJECUCIÓN'
    };
    if (txt(d.usuario)) r['REGISTRADO POR'] = txt(d.usuario);
    items.forEach(function (it) { r[it] = 'SI'; });
    return { registro: r };
}

// Visita ya registrada hoy para el lote (para no duplicarla con un toque de más): su ID o ''
export function visitaDeHoy(registros, mr, lote, hoy) {
    mr = txt(mr).toUpperCase(); lote = txt(lote);
    var f = String(hoy || '').split('-').reverse().join('/');
    var r = (registros || []).filter(function (x) {
        if (/^OPE-/.test(x.ID) || txt(x['FECHA DE LA VISITA']) !== f) return false;
        return lote && lote !== 'NA' ? txt(x.LOTE) === lote : mr && txt(x.MICRORRUTA).toUpperCase() === mr;
    })[0];
    return r ? r.ID : '';
}
