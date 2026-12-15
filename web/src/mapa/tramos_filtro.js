// 🚶 Filtro de los tramos a revisar en el Mapa rápido: por zona (varias a la vez) y tramo por tramo.
// pref = { zonas: ['Zona 1', …] (vacío = todas), ocultos: [id, …] }; se guarda en el equipo (rapido_tramos_filtro).
// Funciones puras: devuelven un pref nuevo, no cambian el que reciben.

var MAX_RESTO = 110;

// «Zona 4», «zona 4», «4», «Recorridos Zona 04» → «Zona 4»; sin número → «Sin zona»
export function zonaDe(t) {
    var m = /(\d+)/.exec(String((t && t.zona) || ''));
    return m ? 'Zona ' + Number(m[1]) : 'Sin zona';
}

function numZona(z) { var m = /(\d+)/.exec(z); return m ? Number(m[1]) : 1e9; }

// Zonas que hay en la lista, en orden (Zona 1, Zona 2 … y al final «Sin zona»), con cuántos tramos tiene cada una
export function zonas(lista) {
    var n = {};
    (lista || []).forEach(function (t) { var z = zonaDe(t); n[z] = (n[z] || 0) + 1; });
    return Object.keys(n).sort(function (a, b) { return numZona(a) - numZona(b); }).map(function (z) { return { zona: z, n: n[z] }; });
}

function limpio(pref) {
    return { zonas: Array.isArray(pref && pref.zonas) ? pref.zonas.slice() : [], ocultos: Array.isArray(pref && pref.ocultos) ? pref.ocultos.slice() : [] };
}

function enZona(t, p) { return !p.zonas.length || p.zonas.indexOf(zonaDe(t)) !== -1; }

// forzado: el id que se abrió por enlace (?tramo=) se ve aunque el filtro lo esconda
export function visible(t, pref, forzado) {
    if (forzado && t.id === forzado) return true;
    var p = limpio(pref);
    return enZona(t, p) && p.ocultos.indexOf(t.id) === -1;
}

// Los tramos de las zonas elegidas (prendidos o no): los que salen en la lista para elegir, por zona y en su orden
export function deLasZonas(lista, pref) {
    var p = limpio(pref);
    return (lista || []).filter(function (t) { return enZona(t, p); }).sort(function (a, b) {
        return numZona(zonaDe(a)) - numZona(zonaDe(b)) || String(a.id).localeCompare(String(b.id), 'es', { numeric: true });
    });
}

export function alternarZona(pref, zona) {
    var p = limpio(pref), i = p.zonas.indexOf(zona);
    if (i === -1) p.zonas.push(zona); else p.zonas.splice(i, 1);
    return p;
}

export function alternarTramo(pref, id) {
    var p = limpio(pref), i = p.ocultos.indexOf(id);
    if (i === -1) p.ocultos.push(id); else p.ocultos.splice(i, 1);
    return p;
}

// Solo ese tramo: se esconden los demás y, si había zonas elegidas, se suma la suya
export function soloEste(pref, lista, id) {
    var p = limpio(pref), t = (lista || []).find(function (x) { return x.id === id; });
    if (!t) return p;
    if (p.zonas.length && p.zonas.indexOf(zonaDe(t)) === -1) p.zonas.push(zonaDe(t));
    p.ocultos = (lista || []).filter(function (x) { return x.id !== id; }).map(function (x) { return x.id; });
    return p;
}

// Prender (si) o apagar todos los de las zonas elegidas; los de otras zonas quedan como estaban
export function todos(pref, lista, si) {
    var p = limpio(pref), ids = deLasZonas(lista, p).map(function (t) { return t.id; });
    p.ocultos = p.ocultos.filter(function (id) { return ids.indexOf(id) === -1; });
    if (!si) p.ocultos = p.ocultos.concat(ids);
    return p;
}

// Quita de «ocultos» los tramos que ya no están (revisados o quitados). Con la lista vacía no toca nada (sin señal).
export function sinViejos(pref, lista) {
    var p = limpio(pref);
    if (!(lista || []).length) return p;
    var ids = lista.map(function (t) { return t.id; });
    p.ocultos = p.ocultos.filter(function (id) { return ids.indexOf(id) !== -1; });
    return p;
}

// «Recorrido Zona 1 (1 de 11) · 13.9 km: Calle 94 → …» → { titulo: 'Recorrido Zona 1 (1 de 11) · 13.9 km', resto: 'Calle 94 → …' }
export function etiqueta(t) {
    var s = String((t && t.tramo) || '(sin texto)').trim(), i = s.indexOf(': ');
    var titulo = i > 0 && i <= 70 ? s.slice(0, i) : s.slice(0, 70), resto = i > 0 && i <= 70 ? s.slice(i + 2) : s.slice(70);
    if (resto.length > MAX_RESTO) resto = resto.slice(0, MAX_RESTO - 1).trim() + '…';
    return { titulo: titulo, resto: resto };
}

// Color de cada zona en el mapa (líneas, puntos y el punto del chip). Ninguno es el azul ni el naranja de los puntos críticos.
var COLORES = { 'Zona 1': '#7c3aed', 'Zona 2': '#db2777', 'Zona 3': '#16a34a', 'Zona 4': '#4338ca', 'Zona 5': '#b45309', 'Zona 6': '#0e7490', 'Zona 7': '#be123c' };
export function colorZona(zona) { return COLORES[zona] || '#64748b'; }
