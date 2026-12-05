// «Lotes a revisar» con varios días en un mismo texto (o pantallazo): cada lote queda con la fecha del día en que se reportó.
// La pre-ruta guarda cada lote una sola vez; si sale ejecutado en dos o más días, el usuario elige con cuál se queda
// (en el 📊 Cruce cuenta en todos). Lo que un día quedó «en ejecución» y otro día sale ejecutado se queda con el día en
// que se terminó, sin preguntar. Solo lo «en ejecución» del último día queda en ejecución ahora.
//
// dias: [{ fecha, p }] en orden de fecha (p = parsearMensaje del bloque de ese día)
// quitados: lotes quitados con ×; agregados: los que se suman a mano (van al último día)
// elegidas: { lote: fecha } elegidas para los repetidos; cursoUltimo: lotes del último día que quedan en ejecución
// -> { lista, fechaDe, pendientes: [{ id, fechas }], cruceExtra: [{ id, fecha }], porDia: [{ fecha, ids, curso }],
//      sinFotos, cursoIds, cuads }

export function juntarDias(dias, quitados, agregados, elegidas, cursoUltimo) {
    quitados = quitados || []; agregados = agregados || []; elegidas = elegidas || {}; cursoUltimo = cursoUltimo || [];
    var ultimo = dias.length - 1, ocurre = {}, lista = [], sinFotos = {}, cuads = [];
    var porDia = dias.map(function (d, i) {
        var ids = d.p.lotes.concat(i === ultimo ? agregados : [])
            .filter(function (v, k, a) { return a.indexOf(v) === k && quitados.indexOf(v) === -1; });
        var curso = (i === ultimo ? cursoUltimo : d.p.enCurso).filter(function (v) { return ids.indexOf(v) !== -1; });
        ids.forEach(function (id) {
            if (lista.indexOf(id) === -1) lista.push(id);
            (ocurre[id] = ocurre[id] || []).push({ fecha: d.fecha, curso: curso.indexOf(id) !== -1 });
            if (d.p.sinFotos[id]) sinFotos[id] = d.p.sinFotos[id];
        });
        if (d.p.cuad && cuads.indexOf(d.p.cuad) === -1) cuads.push(d.p.cuad);
        return { fecha: d.fecha, ids: ids, curso: curso };
    });
    var fechaDe = {}, pendientes = [], cruceExtra = [];
    lista.forEach(function (id) {
        var occ = ocurre[id], hechas = occ.filter(function (o) { return !o.curso; }).map(function (o) { return o.fecha; });
        if (hechas.length > 1) {
            if (hechas.indexOf(elegidas[id]) === -1) { pendientes.push({ id: id, fechas: hechas }); return; }
            fechaDe[id] = elegidas[id];
        } else fechaDe[id] = hechas.length ? hechas[0] : occ[occ.length - 1].fecha;
        hechas.forEach(function (f) { if (f !== fechaDe[id]) cruceExtra.push({ id: id, fecha: f }); });
    });
    var ult = porDia[ultimo] || { curso: [] };
    // En ejecución ahora: solo los del último día que no salen ejecutados ese mismo día en otra parte del texto
    var cursoIds = ult.curso.filter(function (id) { return fechaDe[id] === (dias[ultimo] || {}).fecha; });
    return { lista: lista, fechaDe: fechaDe, pendientes: pendientes, cruceExtra: cruceExtra, porDia: porDia, sinFotos: sinFotos, cursoIds: cursoIds, cuads: cuads };
}
