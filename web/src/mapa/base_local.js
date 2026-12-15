// Copia en el equipo de las auditorías (auditorias_zv) para la ficha del Mapa rápido: después de la primera vez se baja
// solo lo que cambió (columna «actualizado», que se pone al guardar en src/subsanaciones/auditoria.js) y una vez al día
// todo completo, para enterarse de lo que se borró. Si cambia la cuenta del equipo, se baja todo (cada uno ve las suyas).
//
//   pideCompleto(marca, usuario, hoy) -> true si toca bajar todo
//   marcaDe(filas)                    -> el «actualizado» más nuevo (texto tal cual llega de la base) o null
//   mezclar(viejas, nuevas, tope)     -> las de la copia con las nuevas encima (por id), de la más nueva a la más vieja

export var TOPE = 5000;

export function pideCompleto(marca, usuario, hoy) {
    return !marca || !marca.desde || marca.usuario !== usuario || marca.completo !== hoy;
}

function tiempo(f) { var t = Date.parse(f && f.actualizado); return isNaN(t) ? 0 : t; }

export function marcaDe(filas) {
    var mejor = null;
    (filas || []).forEach(function (f) { if (f && f.actualizado && (!mejor || tiempo(f) > tiempo(mejor))) mejor = f; });
    return mejor ? mejor.actualizado : null;
}

export function mezclar(viejas, nuevas, tope) {
    var porId = {}, sinId = [];
    (viejas || []).concat(nuevas || []).forEach(function (f) {
        if (!f) return;
        if (f.id == null) sinId.push(f); else porId[f.id] = f;   // la nueva (va después) reemplaza a la vieja
    });
    var todas = Object.keys(porId).map(function (k) { return porId[k]; }).concat(sinId);
    todas.sort(function (a, b) { return tiempo(b) - tiempo(a); });
    return todas.slice(0, tope || TOPE);
}
