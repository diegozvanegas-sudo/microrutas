// Avisos del Mapa rápido: visitas que la base no aceptó, cuadrilla que no cargó y «Sin señal».
// La pantalla solo pinta lo que devuelven estas funciones.

var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function motivoDe(error) {
    if (error == null || error === false) return '';
    var m = typeof error === 'string' ? error : (error.message || error.msg || '');
    m = String(m).replace(/\s+/g, ' ').trim();
    return m.length > 180 ? m.slice(0, 179) + '…' : m;
}

// subidas: lo que devolvió la cola ({ ok, red, error }). cola: lo que sigue en el equipo.
// n es lo que aún no está en la base. null si no hay nada pendiente.
export function resumenSubida(subidas, cola) {
    var mal = (subidas || []).filter(function (s) { return s && s.ok === false; });
    var pendientes = (cola || []).filter(function (op) { return op && op.pendiente; }).length;
    var n = Math.max(mal.length, pendientes);
    if (!n) return null;
    var motivos = [];
    mal.forEach(function (s) {
        var m = s.red ? 'Sin conexión.' : (motivoDe(s.error) || 'La base no la aceptó.');
        if (motivos.indexOf(m) === -1) motivos.push(m);
    });
    if (!motivos.length) motivos.push('Siguen en este equipo.');
    return {
        n: n,
        red: mal.some(function (s) { return !!s.red; }),
        texto: (n === 1 ? '1 sin subir' : n + ' sin subir') + '. ' + motivos.join(' ')
    };
}

export function textoCuadrillasFallidas(codigos) {
    var noms = (codigos || []).filter(function (c) { return c != null && c !== ''; }).map(function (c) {
        return c === 'sin' ? 'sin cuadrilla' : String(c);
    });
    if (!noms.length) return '';
    var quien = noms.length === 1 ? 'la cuadrilla ' + noms[0]
        : 'las cuadrillas ' + noms.slice(0, -1).join(', ') + ' y ' + noms[noms.length - 1];
    var verbo = noms.length === 1 ? 'No se pudo cargar ' : 'No se pudieron cargar ';
    return verbo + quien + '. Se reintenta al volver la señal.';
}

// La más nueva de varias marcas (texto de la base o día YYYY-MM-DD). Ignora lo que no sea fecha.
export function fechaMasNueva(fechas) {
    var mejor = null, tMejor = NaN;
    (fechas || []).forEach(function (f) {
        if (!f) return;
        var t = Date.parse(f);
        if (isNaN(t)) return;
        if (mejor == null || t > tMejor) { mejor = String(f); tMejor = t; }
    });
    return mejor;
}

// Día civil en Colombia (UTC−5, sin horario de verano). Un día suelto (YYYY-MM-DD) no se corre.
export function fechaLegible(iso) {
    var s = String(iso || '').trim();
    var dia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (dia) return Number(dia[3]) + ' ' + MESES[Number(dia[2]) - 1] + ' ' + dia[1];
    var t = Date.parse(s);
    if (isNaN(t)) return '';
    var col = new Date(t - 5 * 3600000);
    return col.getUTCDate() + ' ' + MESES[col.getUTCMonth()] + ' ' + col.getUTCFullYear();
}

export function textoSinSenal(fechaTexto) {
    if (!fechaTexto) return 'Sin señal. Los datos son los de este equipo.';
    return 'Sin señal. Datos guardados el ' + fechaTexto + '.';
}
