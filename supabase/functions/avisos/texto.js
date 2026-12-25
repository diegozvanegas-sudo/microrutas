// El texto del aviso: solo cantidades. '' si no hay nada pendiente
export function textoAviso(c) {
    var p = [[c.recordatorios, 'recordatorio para hoy', 'recordatorios para hoy'], [c.visitas, 'visita por subsanar', 'visitas por subsanar'], [c.pqr, 'PQR abierto', 'PQR abiertos']]
        .filter(function (x) { return Number(x[0]) > 0; }).map(function (x) { return x[0] + ' ' + x[Number(x[0]) === 1 ? 1 : 2]; });
    return !p.length ? '' : 'Tiene ' + (p.length > 1 ? p.slice(0, -1).join(', ') + ' y ' + p[p.length - 1] : p[0]) + '.';
}
