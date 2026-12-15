// Recorrido corto de la pre-ruta: vecino más cercano (probando cada lote como inicio si no hay ubicación)
// y luego 2-opt, que deshace los cruces del recorrido.
// ps: paradas { id }; desde: [lat, lon] o id de lote, o null; distLotes(a, b): metros entre lotes o puntos.
// Todo va por posición (0…n-1) en una tabla de distancias: con 130 lotes y sin ubicación son millones de consultas,
// y buscarlas por id de lote era lo que demoraba la pantalla de Subsanaciones. El resultado es el mismo de antes.
export function recorridoCorto(ps, desde, distLotes) {
    var n = ps.length;
    if (n < 2) return ps;
    // Distancias calculadas una sola vez: entre lotes (M, n×n, iguales de ida y de vuelta) y desde su ubicación (U)
    var M = new Float64Array(n * n), U = new Float64Array(n), i, j;
    for (i = 0; i < n; i++) {
        for (j = i + 1; j < n; j++) M[i * n + j] = M[j * n + i] = distLotes(ps[i].id, ps[j].id);
        if (desde) U[i] = distLotes(desde, ps[i].id);
    }
    // a = -1: el punto de salida (su ubicación, o ninguno: 0)
    var d = function (a, b) { return a >= 0 ? M[a * n + b] : desde ? U[b] : 0; };
    var largo = function (o) { var t = 0, a = -1; for (var q = 0; q < o.length; q++) { t += d(a, o[q]); a = o[q]; } return t; };
    var mejor = null, largoMejor = 0, usado = new Uint8Array(n);
    for (var ini = desde ? -1 : 0; ini < (desde ? 0 : n); ini++) {
        usado.fill(0);
        var orden = [], actual = ini;
        if (ini >= 0) { orden.push(ini); usado[ini] = 1; }
        while (orden.length < n) {
            // El más cercano y, si empatan, el primero en el orden de la lista
            var k = -1, dk = 0;
            for (j = 0; j < n; j++) if (!usado[j]) { var dj = d(actual, j); if (k < 0 || dj < dk) { k = j; dk = dj; } }
            usado[k] = 1; orden.push(k); actual = k;
        }
        var l = largo(orden);
        if (!mejor || l < largoMejor) { mejor = orden; largoMejor = l; }
    }
    // 2-opt: dar vuelta al pedazo i..k solo cambia sus dos uniones (las distancias son iguales de ida y de vuelta), así
    // que se mide solo eso en vez de todo el recorrido: mismo resultado, sin copiar ni volver a medir la ruta entera
    for (var mejoro = true; mejoro;) {
        mejoro = false;
        for (i = 0; i < n - 1; i++) for (var k2 = i + 1; k2 < n; k2++) {
            var antes = i ? mejor[i - 1] : -1, despues = k2 < n - 1 ? mejor[k2 + 1] : -1;
            var cambio = d(antes, mejor[k2]) - d(antes, mejor[i]) + (despues >= 0 ? M[mejor[i] * n + despues] - M[mejor[k2] * n + despues] : 0);
            if (cambio < -1) {
                for (var a = i, b = k2; a < b; a++, b--) { var t = mejor[a]; mejor[a] = mejor[b]; mejor[b] = t; }
                mejoro = true;
            }
        }
    }
    return mejor.map(function (q) { return ps[q]; });
}
