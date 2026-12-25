// PQR guardados sin señal: son borradores marcados con «subir» (borrador.js). Aquí, qué se hace con cada uno al volver la señal.
// La base manda: si el radicado ya existe, o el PQR cambió después de abrirlo, NO se sube; queda de borrador con su aviso.
function numero(r) { return String(r == null ? '' : r).replace(/\D/g, ''); }
// b: borrador · base: PQR leídos de la base → 'crear' | 'actualizar' | 'ya' (una subida anterior sí llegó) | { aviso }
export function queHacer(b, base) {
    var suyo = (base || []).find(function (p) { return p.id === b.id; });
    if (b.nuevo) {
        if (suyo) return 'ya';
        var id = numero(b.fila.radicado);
        if (id && (base || []).some(function (p) { return numero(p.radicado) === id; })) return { aviso: 'El ID ' + b.fila.radicado + ' ya existe en la base: no se subió. Revíselo.' };
        return 'crear';
    }
    if (!suyo) return { aviso: 'Este PQR ya no está en la base: no se subió.' };
    if (suyo.actualizado === b.fila.actualizado) return 'ya';
    if (suyo.actualizado !== b.desde) return { aviso: 'Este PQR cambió en la base después de que usted lo abrió: no se subió. Revíselo.' };
    return 'actualizar';
}
// Sube uno por uno. dep: { base, crear(fila), actualizar(id, fila), esRed(e) } → { subidos: n, avisos: n, red: se cortó la señal }
export async function subirCola(borradores, dep) {
    var r = { subidos: 0, avisos: 0, red: false };
    var lista = borradores.lista().filter(function (b) { return b.subir; }).reverse();
    for (var i = 0; i < lista.length; i++) {
        var b = lista[i], que = queHacer(b, dep.base);
        try {
            if (que === 'crear') dep.base.push(await dep.crear(Object.assign({ id: b.id }, b.fila)));
            else if (que === 'actualizar') await dep.actualizar(b.id, b.fila);
            else if (que !== 'ya') { borradores.avisar(b, que.aviso); r.avisos++; continue; }
            borradores.quitarSi(b);
            r.subidos++;
        } catch (e) {
            if (dep.esRed(e)) { r.red = true; break; }
            borradores.avisar(b, 'No se subió: ' + (dep.texto ? dep.texto(e) : e.message) + '.'); r.avisos++;
        }
    }
    return r;
}
