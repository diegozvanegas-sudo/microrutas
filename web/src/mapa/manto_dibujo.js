// ✏️ Dibujar parte en 🌱 Manto Verde: las cuentas, sin mapa ni base (la pantalla está en manto_dibujo_ui.js).
// Un punto es [lon, lat]. Un polígono es [borde, hueco, …]. Se prueba en tests/manto_dibujo.test.mjs.
var KY = 111194.9, KX = KY * Math.cos(6.28 * Math.PI / 180);
// Cuadrillas redibujadas en Manto Verde: sus dibujos parten de esa forma, no de la del Mapa rápido (igual que archivo() en manto_verde.js)
var REDIBUJADAS = ['4'];
export function esDeManto(cuad) { return REDIBUJADAS.indexOf(String(cuad == null ? '' : cuad)) !== -1; }
export var MAX_PUNTOS = 200, MAX_AREA = 200000;   // m²: el triple de la parte más grande dibujada hoy

function cortes(anillo, y) {
    var xs = [];
    for (var i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
        var a = anillo[j], b = anillo[i];
        if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
    }
    return xs;
}
// Tramos [desde, hasta] que ocupa un polígono en la línea y; los huecos salen por par e impar
function tramos(pol, y) {
    var xs = [].concat.apply([], pol.map(function (r) { return cortes(r, y); })).sort(function (a, b) { return a - b; }), o = [];
    for (var i = 0; i + 1 < xs.length; i += 2) o.push([xs[i], xs[i + 1]]);
    return o;
}
function unir(lista) {
    var o = [];
    lista.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (t) {
        var u = o[o.length - 1];
        if (u && t[0] <= u[1]) u[1] = Math.max(u[1], t[1]); else o.push([t[0], t[1]]);
    });
    return o;
}
function largo(lista) { return lista.reduce(function (a, t) { return a + t[1] - t[0]; }, 0); }
function comun(a, b) {
    var s = 0, i = 0, j = 0;
    while (i < a.length && j < b.length) {
        s += Math.max(0, Math.min(a[i][1], b[j][1]) - Math.max(a[i][0], b[j][0]));
        if (a[i][1] < b[j][1]) i++; else j++;
    }
    return s;
}
function metros(pol) { return pol.map(function (r) { return r.map(function (p) { return [p[0] * KX, p[1] * KY]; }); }); }

// m² del lote con lo agregado y sin lo quitado. Lo que se monta no se cuenta dos veces, y quitar fuera del lote no resta.
export function areaNeta(lote, agregar, quitar) {
    var mas = lote.concat(agregar || []).map(metros), menos = (quitar || []).map(metros), y0 = Infinity, y1 = -Infinity;
    mas.forEach(function (pol) { pol[0].forEach(function (p) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); });
    if (!(y1 > y0)) return 0;
    var n = Math.min(4000, Math.max(400, Math.ceil((y1 - y0) / 0.2))), paso = (y1 - y0) / n, s = 0;
    var en = function (pols, y) { return unir([].concat.apply([], pols.map(function (p) { return tramos(p, y); }))); };
    for (var i = 0; i < n; i++) {
        var y = y0 + (i + 0.5) * paso, a = en(mas, y);
        s += (largo(a) - (menos.length ? comun(a, en(menos, y)) : 0)) * paso;
    }
    return s;
}
export function areaForma(pts) {
    var s = 0;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) s += (pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1]) * KX * KY;
    return Math.abs(s) / 2;
}
function lado(a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
export function seCruza(pts) {
    var n = pts.length;
    for (var i = 0; i < n; i++) for (var j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        var a = pts[i], b = pts[i + 1], c = pts[j], d = pts[(j + 1) % n];
        if (lado(a, b, c) * lado(a, b, d) < 0 && lado(c, d, a) * lado(c, d, b) < 0) return true;
    }
    return false;
}
// Por qué no se puede guardar todavía ('' = se puede)
export function falta(pts) {
    if (pts.length < 3) return 'Marque al menos 3 esquinas.';
    if (pts.length > MAX_PUNTOS) return 'Son demasiadas esquinas (máximo ' + MAX_PUNTOS + ').';
    if (seCruza(pts)) return 'Las líneas se cruzan: arrastre un punto o deshaga el último.';
    if (areaForma(pts) < 1) return 'El dibujo es muy pequeño (menos de 1 m²).';
    if (areaForma(pts) > MAX_AREA) return 'El dibujo es demasiado grande para un lote (máximo 200.000 m²).';
    return '';
}
function aLinea(p, a, b) {
    var x = (p[0] - a[0]) * KX, y = (p[1] - a[1]) * KY, dx = (b[0] - a[0]) * KX, dy = (b[1] - a[1]) * KY, l = dx * dx + dy * dy;
    var t = l ? Math.max(0, Math.min(1, (x * dx + y * dy) / l)) : 0;
    return Math.hypot(x - t * dx, y - t * dy);
}
// Al corregir, una esquina nueva entra en el lado más cercano (al dibujar va al final)
export function insertar(pts, p) {
    if (pts.length < 3) return pts.concat([p]);
    var mejor = 0, dist = Infinity;
    pts.forEach(function (a, i) { var d = aLinea(p, a, pts[(i + 1) % pts.length]); if (d < dist) { dist = d; mejor = i; } });
    return pts.slice(0, mejor + 1).concat([p], pts.slice(mejor + 1));
}
export function redondear(p) { return [+Number(p[0]).toFixed(7), +Number(p[1]).toFixed(7)]; }
// Filas de la base → dibujos; una fila dañada se salta y no tumba el mapa
export function deFilas(filas) {
    return (filas || []).filter(function (f) {
        return f && f.id && f.mr && (f.tipo === 'agregar' || f.tipo === 'quitar') && Array.isArray(f.forma) && f.forma.length >= 3 &&
            f.forma.every(function (p) { return Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90; });
    }).map(function (f) { return { id: f.id, mr: String(f.mr).toUpperCase(), tipo: f.tipo, forma: f.forma, quien: f.quien || '', usuario: f.usuario || '', creado: f.creado || '' }; });
}
export function puedeCambiar(d, usuario, admin) { return !!usuario && (!!admin || d.usuario === usuario); }
