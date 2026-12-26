// Cambios de la pre-ruta que la base todavía no tiene: quedan en este equipo para que no se pierdan al cerrar la página.
// Son de la cuenta que los hizo: con otra cuenta no se leen, y al salir se borran.
export var CLAVE = 'subsanaciones_rutas_pendientes';

function todo(almacen) {
    try { var v = JSON.parse(almacen.getItem(CLAVE)); return v && v.cambios ? v : null; } catch (e) { return null; }
}
function escribir(almacen, v) {
    if (Object.keys(v.cambios).length) almacen.setItem(CLAVE, JSON.stringify(v)); else almacen.removeItem(CLAVE);
}
// → { cuad: { t, filas, paradas, pendiente: true } }, la forma de cambiosRuta
export function leerRutasPendientes(almacen, usuario) {
    var v = todo(almacen), out = {};
    if (!v || !usuario || v.usuario !== usuario) return out;
    Object.keys(v.cambios).forEach(function (c) { out[c] = Object.assign({}, v.cambios[c], { pendiente: true }); });
    return out;
}
export function anotarRuta(almacen, usuario, cuad, cambio) {
    if (!usuario) return;
    var v = todo(almacen);
    if (!v || v.usuario !== usuario) v = { usuario: usuario, cambios: {} };
    v.cambios[cuad] = { t: cambio.t, filas: cambio.filas, paradas: cambio.paradas, vista: cambio.vista };
    escribir(almacen, v);
}
// La base aceptó el cambio hecho a la hora t: se quita, salvo que después haya otro más nuevo de esa cuadrilla
export function rutaSubida(almacen, cuad, t) {
    var v = todo(almacen);
    if (!v || !v.cambios[cuad] || v.cambios[cuad].t !== t) return;
    delete v.cambios[cuad];
    escribir(almacen, v);
}
