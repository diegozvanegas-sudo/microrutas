import { esOp } from './estado.js';
import { semanaDia, quincenaDe } from './programacion.js';

// Pre-rutas guardadas en la base (tabla rutas, una por usuario): la base manda en todos los equipos del mismo usuario.
// Solo se conserva lo de este equipo para las cuadrillas que se cambiaron aquí y que la lectura aún no puede traer.

// filasBase: filas leídas de la base. cambios: { cuadrilla: { t, filas, pendiente } } hechos en este equipo.
// desde: hora (ms) en que salió la lectura. Una cuadrilla cambiada aquí después de esa hora, o que todavía no se
// pudo subir (pendiente), queda como está en este equipo; el resto sale tal cual de la base.
// Marca ya confirmada de esta cuenta, o undefined si hay que bajar la pre-ruta.
// La versión es la hora de rutas_version (la pone la base): la misma en el celular y en el PC.
// null es válido: esa cuenta todavía no tiene hora porque no ha guardado pre-ruta.
export function versionRutas(marca, usuario, hayCopia) {
    if (!hayCopia || !marca || marca.usuario !== usuario || !Object.prototype.hasOwnProperty.call(marca, 'version')) return undefined;
    return marca.version;
}

// La hora de la base (la pone ella) de las paradas de una cuadrilla; '' si no hay o no se conoce
export function vistaDe(filas) {
    return (filas || []).reduce(function (m, f) { return f.act && (!m || Date.parse(f.act) > Date.parse(m)) ? f.act : m; }, '');
}
// ¿La base tiene algo más nuevo que un cambio que se quedó en este equipo? cambio: { t (ms), vista }.
// Si la base sigue en la hora que este equipo ya conocía, nadie más la tocó: así un celular con el reloj atrasado no pierde
// su cambio. Una cuadrilla que en la base quedó vacía no trae hora: se sube lo del equipo.
export function rutaSuperada(filas, cambio) {
    var act = vistaDe(filas);
    return !!act && act !== cambio.vista && Date.parse(act) > cambio.t;
}
// Mismos lotes y fechas en el mismo orden (el cambio sí había entrado y se perdió la respuesta)
export function mismaRuta(filas, paradas) {
    var clave = function (p) { return String(p.lote) + '|' + String(p.fecha || ''); };
    return (filas || []).map(clave).join() === (paradas || []).map(clave).join();
}

export function mezclarRutas(filasBase, cambios, desde) {
    cambios = cambios || {};
    var propias = Object.keys(cambios).filter(function (c) { return cambios[c].pendiente || cambios[c].t >= desde; });
    var base = (filasBase || []).filter(function (f) { return propias.indexOf(String(f.cuadrilla || '')) === -1; });
    return base.concat.apply(base, propias.map(function (c) { return cambios[c].filas || []; }));
}

// ¿Hace falta volver a leer la base al volver a la página? Solo si pasó un rato desde la última lectura,
// no se está leyendo y no hay una ventana abierta (no se le cambia la lista a alguien que está llenando un formulario).
export function tocaReleer(ahora, ultimaLectura, leyendo, hayVentana, espera) {
    return !leyendo && !hayVentana && ahora - (ultimaLectura || 0) >= (espera || 30000);
}

// Lotes ya revisados de una pre-ruta (para pintarlos en verde en "Ver todos en el mapa"). Al revisarse, el lote sale de
// la pre-ruta, así que se buscan en las visitas: de lote ejecutado (no de operación), de la misma cuadrilla y con la
// misma fecha de ejecución que algún lote de la pre-ruta o hechas desde que se cargó (el criterio de visitaDe).
// paradas: [{ id, fecha, creada }] con fechas AAAA-MM-DD. registros: visitas, la más reciente primero.
// fecha(r, campo) → AAAA-MM-DD. quitar: ids que ya van en la lista del mapa (los pendientes).
// vale(r, ejecución, visita): filtro extra (p. ej. solo la quincena actual: las revisiones son quincenales).
// Devuelve [{ lote, mr, visita }], uno por lote (su visita más reciente).
export function revisadosDeRuta(cuad, paradas, registros, fecha, quitar, vale) {
    var c = String(cuad || '').trim().replace(/^C\s*/i, '');
    if (!c || !paradas || !paradas.length) return [];
    var fechas = {}, desde = '';
    paradas.forEach(function (p) {
        if (p.fecha) fechas[p.fecha] = 1;
        if (p.creada && (!desde || p.creada < desde)) desde = p.creada;
    });
    var fuera = {}, vistos = {}, out = [];
    (quitar || []).forEach(function (id) { fuera[String(id).toUpperCase()] = 1; });
    (registros || []).forEach(function (r) {
        if (esOp(r)) return;
        if (String(r.CUADRILLA || '').trim().replace(/^C\s*/i, '') !== c) return;
        var ej = fecha(r, 'FECHA DE EJECUCIÓN'), vis = fecha(r, 'FECHA DE LA VISITA');
        if (!((ej && fechas[ej]) || (desde && vis && vis >= desde))) return;
        if (vale && !vale(r, ej, vis)) return;
        var lote = String(r.LOTE || '').trim(), mr = String(r.MICRORRUTA || '').trim().toUpperCase();
        if (lote.toUpperCase() === 'NA') lote = '';
        if (/^\d+$/.test(lote)) lote = String(+lote);
        var id = lote || mr;
        if (!id || vistos[id.toUpperCase()] || fuera[id.toUpperCase()] || (lote && mr && fuera[mr])) return;
        vistos[id.toUpperCase()] = 1;
        out.push({ lote: lote, mr: mr, visita: r });
    });
    return out;
}

// Quincena de una fecha (aaaa-mm-dd) como en la programación: 'aaaa-mm|1' (semanas 1 y 2) o 'aaaa-mm|2' (de la 3 en adelante)
export function claveQuincena(f) {
    var mes = String(f || '').slice(0, 7), sd = /^\d{4}-\d{2}$/.test(mes) && semanaDia(mes, f);
    return sd ? mes + '|' + quincenaDe(sd.semana) : '';
}
