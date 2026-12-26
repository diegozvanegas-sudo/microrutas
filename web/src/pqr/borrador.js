// Borradores de PQR en este equipo: lo escrito que todavía no se guardó en la base. Uno por PQR («nuevo» el que no tiene id).
//   var b = crearBorradores(almacen)
//   b.poner(id, fila, desde, mas) -> true si cupo (mas: { nuevo, subir, estado }; subir = se guardó sin señal, lo sube cola.js) · b.de(id) · b.quitar(id) · b.lista() del más reciente al más viejo
// desde: «actualizado» del PQR cuando se abrió, para avisar si después cambió en la base.
var CLAVE = 'pqr_borradores';
export function hayAlgo(f) { return !!(f && [f.radicado, f.nombre, f.telefono, f.direccion, f.barrio, f.queja, f.respuesta].some(function (x) { return String(x || '').trim(); })); }
// ¿Cambió algo que escribió la persona? La zona (sale sola de la dirección) y la hora no cuentan
export function cambio(antes, ahora) {
    var limpia = function (f) { var c = JSON.parse(JSON.stringify(f || {})); delete c.actualizado; if (c.visita) delete c.visita.zona; return JSON.stringify(c); };
    return limpia(antes) !== limpia(ahora);
}
// Qué hacer con lo que está en pantalla al salir del PQR (o mientras se escribe) -> 'nada' | 'quitar' | { fila, desde, mas }
// ya: el borrador guardado ahora · enCola: el que se abrió estando pendiente de subir, con forma = cómo quedó el
// formulario al abrirlo · alAbrir: el formulario sin borrador · ahora: el formulario · desde, nuevo, estado: los del PQR
export function queBorrador(o) {
    var cola = o.enCola, ya = o.ya;
    if (ya && ya.subir && !cambio(ya.fila, o.ahora)) return 'nada';
    // Sin tocar (o se deshizo lo escrito): sigue pendiente de subir, con lo que se guardó sin señal
    if (cola && !cambio(cola.forma, o.ahora)) return ya && ya.subir ? 'nada' : { fila: cola.fila, desde: cola.desde, mas: { nuevo: cola.nuevo, subir: true, estado: o.estado } };
    // Uno que estaba pendiente nunca se quita solo
    if ((cola || cambio(o.alAbrir, o.ahora)) && hayAlgo(o.ahora)) return { fila: o.ahora, desde: o.desde, mas: { nuevo: o.nuevo, estado: o.estado } };
    return 'quitar';
}
export function crearBorradores(almacen) {
    function leer() { try { return JSON.parse(almacen.getItem(CLAVE)) || {}; } catch (e) { return {}; } }
    function escribir(t) {
        try { if (Object.keys(t).length) almacen.setItem(CLAVE, JSON.stringify(t)); else almacen.removeItem(CLAVE); return true; } catch (e) { return false; }
    }
    return {
        poner: function (id, fila, desde, mas) { var t = leer(); t[id || 'nuevo'] = Object.assign({ id: id || '', fila: fila, desde: desde || '', t: Date.now() }, mas); return escribir(t); },
        // Mientras subía, en otra pestaña se pudo cambiar: solo se toca si sigue siendo el mismo (t)
        quitarSi: function (b) { var t = leer(), k = b.id || 'nuevo'; if (t[k] && t[k].t === b.t) { delete t[k]; escribir(t); } },
        avisar: function (b, aviso) { var t = leer(), k = b.id || 'nuevo'; if (t[k] && t[k].t === b.t) { t[k].subir = false; t[k].aviso = aviso; escribir(t); } },
        de: function (id) { return leer()[id || 'nuevo'] || null; },
        quitar: function (id) { var t = leer(); delete t[id || 'nuevo']; escribir(t); },
        lista: function () { var t = leer(); return Object.keys(t).map(function (k) { return t[k]; }).sort(function (a, b) { return b.t - a.t; }); },
        borrarTodo: function () { try { almacen.removeItem(CLAVE); } catch (e) { /* nada que borrar */ } }
    };
}
