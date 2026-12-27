// Filtro de la pre-ruta en el Mapa rápido (leyenda de arriba): qué estados y qué cuadrillas se ven.
// Script clásico (lo necesita mapa_rapido.html al arrancar); se prueba en tests/filtro_ruta.test.mjs.
(function (raiz) {
    function textos(v, def) { return Array.isArray(v) ? v.map(String) : def.slice(); }
    // Lo guardado en el equipo, siempre con forma válida. De fábrica: por revisar dentro del plazo, de C2 y C4
    function valido(f) { return { est: textos(f && f.est, ['pendiente']), cuad: textos(f && f.cuad, ['2', '4']) }; }
    // Cuadrillas de la ruta que se ven. Si la ruta no trae ninguna de las elegidas, se ven todas
    function visibles(cuad, presentes) {
        var on = presentes.filter(function (c) { return cuad.indexOf(c) !== -1; });
        return on.length ? on : presentes.slice();
    }
    function ocultas(cuad, presentes) {
        var v = visibles(cuad, presentes);
        return presentes.filter(function (c) { return v.indexOf(c) === -1; });
    }
    // Toque en una cuadrilla: si se ve, se oculta; si no, se muestra. Al ocultar la última vuelven todas.
    // Lo elegido de cuadrillas que no vienen en esta ruta se conserva. Devuelve la lista nueva.
    function alternar(cuad, presentes, c) {
        var v = visibles(cuad, presentes);
        v = v.indexOf(c) === -1 ? v.concat([c]) : v.filter(function (x) { return x !== c; });
        return cuad.filter(function (x) { return presentes.indexOf(x) === -1; }).concat(v.length ? v : presentes);
    }
    raiz.FiltroRuta = { valido: valido, visibles: visibles, ocultas: ocultas, alternar: alternar };
})(typeof window !== 'undefined' ? window : this);
