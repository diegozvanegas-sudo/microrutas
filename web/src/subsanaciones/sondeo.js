// Una sola cadena de consultas a la vez: cada turno nuevo cancela la espera anterior y deja sin efecto la consulta
// que todavía venía en camino.
export function crearSondeo(reloj) {
    var r = reloj || { poner: function (fn, ms) { return setTimeout(fn, ms); }, quitar: function (id) { clearTimeout(id); } };
    var turno = 0, espera = null;
    return {
        nuevo: function () { r.quitar(espera); return ++turno; },
        vigente: function (t) { return t === turno; },
        programar: function (t, fn, ms) { if (t !== turno) return; r.quitar(espera); espera = r.poner(fn, ms); },
        parar: function () { r.quitar(espera); turno++; },
    };
}
