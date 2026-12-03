// «✅ Revisado sin novedad» guardado desde la ficha del mapa (mapa_rapido.html), sin ir a Subsanaciones.
// Arma la visita de lote ejecutado con todos los ítems en SI. Si falta algo que la visita necesita (interventor, fecha
// de ejecución, ítems), dice qué falta y la ficha abre Subsanaciones como antes para llenarlo a mano.
import { ejecucionDelMapa, cuadrillaDelMapa } from '../subsanaciones/sinnovedad.js';

function txt(v) { return String(v == null ? '' : v).trim(); }

// Fecha escrita a mano en el mapa: aaaa-mm-dd válida y no futura (puede ser vieja: la persona la eligió). Si no, ''
export function fechaEscrita(f, hoy) {
    var s = txt(f);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || !/^\d{4}-\d{2}-\d{2}$/.test(String(hoy || ''))) return '';
    var d = new Date(s + 'T00:00:00Z');
    return !isNaN(d) && d.toISOString().slice(0, 10) === s && s <= hoy ? s : '';
}

// d: { mr, lote, cuad, area, ejec (aaaa-mm-dd del último reporte), ejecLibre (la escribió la persona), interventor, usuario,
// items: [nombres activos], hoy } -> { registro } o { falta: ['el interventor', ...] }
export function registroSinNovedad(d) {
    d = d || {};
    var mr = txt(d.mr).toUpperCase(), lote = txt(d.lote), interventor = txt(d.interventor);
    var ejec = d.ejecLibre ? fechaEscrita(d.ejec, d.hoy) : ejecucionDelMapa(d.ejec, d.hoy), items = (d.items || []).map(txt).filter(Boolean);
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

// ☑ Varios lotes sin novedad a la vez: cómo queda cada lote elegido antes de guardar.
// lotes: [{ id, mr, lote, nombre, ejec (último reporte), pendiente (tiene visita PENDIENTE) }]
// -> misma lista con { fecha (la que se puede poner sola o ''), estado, hoyId, marcado }
//   estado: 'pendiente' (tiene novedades sin subsanar: no se marca sin novedad), 'hoy' (ya tiene visita de hoy),
//           'sinfecha' (falta la fecha de ejecución) o 'listo'. Solo los 'listo' y 'sinfecha' salen marcados.
export function clasificarVarios(lotes, registros, hoy) {
    return (lotes || []).map(function (l) {
        var fecha = ejecucionDelMapa(l.ejec, hoy), hoyId = visitaDeHoy(registros, l.mr, l.lote, hoy);
        var estado = l.pendiente ? 'pendiente' : hoyId ? 'hoy' : fecha ? 'listo' : 'sinfecha';
        return Object.assign({}, l, { fecha: fecha, estado: estado, hoyId: hoyId, marcado: estado === 'listo' || estado === 'sinfecha' });
    });
}

// Contadores de la ventana de varios: { total, listos, sinFecha, hoy, pendientes, marcados }
export function cuentaVarios(filas) {
    var c = { total: 0, listos: 0, sinFecha: 0, hoy: 0, pendientes: 0, marcados: 0 };
    (filas || []).forEach(function (f) {
        c.total++;
        if (f.estado === 'listo') c.listos++; else if (f.estado === 'sinfecha') c.sinFecha++; else if (f.estado === 'hoy') c.hoy++; else if (f.estado === 'pendiente') c.pendientes++;
        if (f.marcado) c.marcados++;
    });
    return c;
}
