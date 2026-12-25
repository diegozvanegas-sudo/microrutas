// La copia de las visitas en este equipo («subsanaciones_cache»): la escriben Subsanaciones y el mapa, y la leen varias
// páginas. Con 3.000 visitas pasaba de 3 MB de los 5 que da el navegador, casi todo nombres de columna repetidos. Ahora los
// nombres van una sola vez (cols) y cada visita es una lista de valores (filas). Las copias de antes se siguen leyendo.
// mapa_rapido.html lleva la misma lectura escrita adentro (pinta antes de que cargue este módulo): tests/visitas_copia.test.mjs
export var CLAVE = 'subsanaciones_cache';
export function empacar(c) {
    if (!c || !Array.isArray(c.registros)) return c;
    var cols = [], pos = new Map();
    // null = la visita no trae esa columna; un null de verdad va como [0]
    var filas = c.registros.map(function (r) {
        var f = [];
        Object.keys(r).forEach(function (k) {
            if (r[k] === undefined) return;
            if (!pos.has(k)) { pos.set(k, cols.length); cols.push(k); }
            f[pos.get(k)] = r[k] === null ? [0] : r[k];
        });
        for (var i = 0; i < f.length; i++) if (f[i] === undefined) f[i] = null;
        return f;
    });
    var out = Object.assign({}, c, { cols: cols, filas: filas });
    delete out.registros;
    return out;
}
export function desempacar(c) {
    if (!c || !c.cols) return c;
    c.registros = c.filas.map(function (f) {
        var r = {};
        f.forEach(function (v, i) { if (v !== null) r[c.cols[i]] = Array.isArray(v) && v[0] === 0 && v.length === 1 ? null : v; });
        return r;
    });
    delete c.cols; delete c.filas;
    return c;
}
// → la copia o null
export function leerCopia() { try { return desempacar(JSON.parse(localStorage.getItem(CLAVE))) || null; } catch (e) { return null; } }
// → true si cupo
export function guardarCopia(c) { try { localStorage.setItem(CLAVE, JSON.stringify(empacar(c))); return true; } catch (e) { return false; } }
