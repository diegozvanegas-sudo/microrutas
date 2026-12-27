// Zoom más rápido: en cada zoom Leaflet vuelve a calcular con senos y logaritmos dónde cae cada punto de los 7.732 lotes, y era
// la mitad de la espera. Aquí cada punto se calcula una vez (en el zoom 0) y en los demás solo se multiplica: da lo mismo.
// No se usa con el mapa girado: el complemento del giro cambia esas cuentas.
export function guardado(latlngs, map) {
    var n = latlngs.length, g = latlngs._cero;
    // Si la línea cambió (otro largo u otros extremos) se calcula de nuevo
    if (g && g.n === n && g.a === latlngs[0] && g.b === latlngs[n - 1]) return g.xy;
    var xy = new Float64Array(n * 2);
    for (var i = 0; i < n; i++) { var p = map.project(latlngs[i], 0); xy[2 * i] = p.x; xy[2 * i + 1] = p.y; }
    latlngs._cero = { n: n, a: latlngs[0], b: latlngs[n - 1], xy: xy };
    return xy;
}
export function acelerarProyeccion(L, map) {
    var P = L.Polyline.prototype, normal = P._projectLatlngs;
    P._projectLatlngs = function (latlngs, result, bounds) {
        if (this._map !== map || this.dragging && this.dragging._enabled) return normal.call(this, latlngs, result, bounds);
        if (!(latlngs[0] instanceof L.LatLng)) { for (var k = 0; k < latlngs.length; k++) this._projectLatlngs(latlngs[k], result, bounds); return; }
        var xy = guardado(latlngs, map), n = latlngs.length, e = map.getZoomScale(map.getZoom(), 0), o = map.getPixelOrigin(), anillo = new Array(n);
        var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (var i = 0; i < n; i++) {
            var x = Math.round(xy[2 * i] * e) - o.x, y = Math.round(xy[2 * i + 1] * e) - o.y;
            anillo[i] = new L.Point(x, y);
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
        if (n) { bounds.extend(new L.Point(x0, y0)); bounds.extend(new L.Point(x1, y1)); }
        result.push(anillo);
    };
}
