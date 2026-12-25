// 📍 PQR a menos de 100 m del que se está registrando: puede ser el mismo caso. No bloquea: solo avisa.
export var METROS = 100, DIAS = 120, TOPE = 40;
export function metros(a, b) {
    var x = (b.lng - a.lng) * Math.cos((a.lat + b.lat) * Math.PI / 360), y = b.lat - a.lat;
    return Math.sqrt(x * x + y * y) * 111320;
}
// Vías de una dirección leída (direcciones.js): { calle: n, carrera: n }. Calles: calle y diagonal; carreras: carrera y transversal
function vias(d) {
    var esCalle = /calle|diagonal|circular/i.test(d.tipo), v = d.via && d.via.n, c = d.cruce && d.cruce.n;
    return esCalle ? { calle: v, carrera: c } : { calle: c, carrera: v };
}
// Antes de ubicar nada: solo las que están a 2 números de vía o menos (100 m es una cuadra). Así no se buscan todas
export function puedeEstarCerca(a, b) {
    if (!a || !b || a.incompleta || b.incompleta) return false;
    var x = vias(a), y = vias(b);
    return Math.abs(x.calle - y.calle) <= 2 && Math.abs(x.carrera - y.carrera) <= 2;
}
// dep: { leer(dir) → dirección leída, coords(dir) → punto escrito o null, ubicar(d) → punto o null, hoy }
// → [{ p, m }] del más cercano al más lejano
export async function pqrCercanos(punto, direccion, propioId, lista, dep) {
    var aqui = dep.leer(direccion), limite = Date.parse(dep.hoy) - DIAS * 864e5, out = [], n = 0;
    for (var i = 0; i < lista.length && n < TOPE; i++) {
        var p = lista[i];
        if (p.id === propioId || !p.direccion || !(Date.parse(p.fecha_pqr || p.creado) >= limite)) continue;
        var c = dep.coords(p.direccion);
        if (!c) {
            var d = dep.leer(p.direccion);
            if (dep.coords(direccion) ? !d || d.incompleta : !puedeEstarCerca(aqui, d)) continue;
            n++;
            try { c = await dep.ubicar(d); } catch (e) { c = null; }
        }
        var m = c && metros(punto, c);
        if (c && m <= METROS) out.push({ p: p, m: Math.round(m) });
    }
    return out.sort(function (a, b) { return a.m - b.m; });
}
