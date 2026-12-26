// Gráficos de 📐 Análisis de lotes, como texto HTML/SVG (sin librerías). Cada marca lleva data-tip (lo muestra main.js al
// pasar el mouse) y, si se puede tocar, data-filtro con el filtro que aplica (JSON). Los colores de estado son los de
// siempre y van con su ícono y su nombre en la leyenda: nunca el color solo.
import { ESTADOS, NOMBRE_ESTADO, ICONO } from './analisis.js';
import { esc } from '../subsanaciones/util.js';

export var COLOR = { ok: '#0aac23', duda: '#fbb315', mal: '#dc3c3d', nd: '#a3a3a3' };
var TINTA = { ok: '#fff', duda: '#0b0b0b', mal: '#fff', nd: '#0b0b0b' };
function n(v) { return Math.round(v).toLocaleString('es-CO'); }
function pct(a, b) { return b ? Math.round(a * 100 / b) + ' %' : '0 %'; }
function attr(o) { return esc(JSON.stringify(o)); }

export function leyenda(estados) {
    return '<div class="al-ley">' + (estados || ESTADOS).map(function (e) {
        return '<span><i style="background:' + COLOR[e] + '"></i>' + ICONO[e] + ' ' + NOMBRE_ESTADO[e] + '</span>';
    }).join('') + '</div>';
}

function tarjeta(id, titulo, ayuda, cuerpo, tabla) {
    return '<figure class="al-graf" id="' + id + '"><figcaption><b>' + titulo + '</b>' + (ayuda ? '<span class="sub">' + ayuda + '</span>' : '') + '</figcaption>' +
        cuerpo + (tabla ? '<details class="al-tabla-graf"><summary>Ver los números</summary>' + tabla + '</details>' : '') + '</figure>';
}
function tablaHtml(cab, filas) {
    return '<div class="al-tabla-scroll"><table><thead><tr>' + cab.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        filas.map(function (f) { return '<tr>' + f.map(function (c, i) { return i ? '<td class="num">' + esc(c) + '</td>' : '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') +
        '</tbody></table></div>';
}

// Barras apiladas horizontales (una fila por grupo, segmentos por estado). filtro(g, e) → el filtro al tocar un segmento
export function barrasApiladas(id, titulo, ayuda, grupos, filtro, estados) {
    estados = estados || ESTADOS;
    if (!grupos.length) return tarjeta(id, titulo, ayuda, '<p class="al-vacio">Sin datos con este filtro.</p>');
    var max = Math.max.apply(null, grupos.map(function (g) { return g.total; })) || 1;
    var filas = grupos.map(function (g) {
        var ancho = g.total / max; // parte del ancho total que ocupa la barra
        var segs = estados.filter(function (e) { return g[e] > 0; }).map(function (e) {
            var w = g[e] * 100 / g.total, tip = g.nombre + ' · ' + ICONO[e] + ' ' + NOMBRE_ESTADO[e] + ': ' + n(g[e]) + ' (' + pct(g[e], g.total) + ')';
            // La cifra va adentro solo si cabe; si no, queda en el tooltip y en «Ver los números»
            return '<button type="button" class="al-seg" style="flex:' + w.toFixed(3) + ' 1 0;background:' + COLOR[e] + ';color:' + TINTA[e] + '" data-tip="' + esc(tip) + '"' +
                (filtro ? ' data-filtro="' + attr(filtro(g, e)) + '"' : '') + ' aria-label="' + esc(tip) + '"><span>' + (w * ancho >= 9 ? n(g[e]) : '') + '</span></button>';
        }).join('');
        return '<div class="al-fila"><span class="al-fila-nom" title="' + esc(g.nombre) + '">' + esc(g.nombre) + '</span>' +
            '<div class="al-barra" style="width:' + Math.max(6, g.total * 100 / max).toFixed(2) + '%">' + segs + '</div>' +
            '<span class="al-fila-tot">' + n(g.total) + '</span></div>';
    }).join('');
    var tabla = tablaHtml(['Grupo'].concat(estados.map(function (e) { return NOMBRE_ESTADO[e]; }), ['Total']),
        grupos.map(function (g) { return [g.nombre].concat(estados.map(function (e) { return n(g[e]); }), [n(g.total)]); }));
    return tarjeta(id, titulo, ayuda, leyenda(estados) + '<div class="al-filas">' + filas + '</div>', tabla);
}

// Barras simples de una sola serie (motivos): [{ clave, nombre, n, e }] — e da el color de estado de ese motivo
export function barrasMotivos(id, titulo, ayuda, items, filtro) {
    if (!items.length) return tarjeta(id, titulo, ayuda, '<p class="al-vacio">Ningún polígono para revisar con este filtro. 🎉</p>');
    var max = Math.max.apply(null, items.map(function (i) { return i.n; })) || 1;
    var filas = items.map(function (it) {
        var tip = it.nombre + ': ' + n(it.n) + ' polígonos';
        return '<div class="al-fila"><span class="al-fila-nom al-fila-larga" title="' + esc(it.nombre) + '">' + ICONO[it.e] + ' ' + esc(it.nombre) + '</span>' +
            '<div class="al-barra" style="width:' + Math.max(2, it.n * 100 / max).toFixed(2) + '%"><button type="button" class="al-seg" style="flex:1 1 0;background:' + COLOR[it.e] + '" data-tip="' + esc(tip) + '"' +
            (filtro ? ' data-filtro="' + attr(filtro(it)) + '"' : '') + ' aria-label="' + esc(tip) + '"><span></span></button></div>' +
            '<span class="al-fila-tot">' + n(it.n) + '</span></div>';
    }).join('');
    return tarjeta(id, titulo, ayuda, leyenda(['mal', 'duda', 'nd']) + '<div class="al-filas">' + filas + '</div>',
        tablaHtml(['Motivo', 'Polígonos'], items.map(function (i) { return [i.nombre, n(i.n)]; })));
}

// Columnas de la distancia a la calle: cada columna con el color del estado que le da el límite actual
export function histogramaDistancia(id, titulo, ayuda, bins, u, filtro) {
    var W = 640, H = 230, ml = 44, mr = 8, mt = 14, mb = 46, iw = W - ml - mr, ih = H - mt - mb;
    var max = Math.max.apply(null, bins.map(function (b) { return b.n; })) || 1, paso = niceStep(max / 4), tope = Math.ceil(max / paso) * paso;
    var bw = iw / bins.length, svg = '';
    for (var v = 0; v <= tope; v += paso) {
        var y = mt + ih - v / tope * ih;
        svg += '<line x1="' + ml + '" x2="' + (W - mr) + '" y1="' + y + '" y2="' + y + '" class="' + (v ? 'al-grid' : 'al-base') + '"/>' +
            '<text x="' + (ml - 6) + '" y="' + (y + 4) + '" text-anchor="end" class="al-eje">' + n(v) + '</text>';
    }
    bins.forEach(function (b, i) {
        var e = b.hasta != null && b.hasta <= u.calle ? 'ok' : b.hasta != null && b.hasta <= u.calleDuda ? 'duda' : b.desde >= u.calleDuda ? 'mal' : 'duda';
        var h = b.n / tope * ih, x = ml + i * bw + 1, w = Math.max(1, bw - 2), y = mt + ih - h;
        var rango = b.hasta == null ? 'más de ' + n(b.desde) + ' m' : n(b.desde) + '–' + n(b.hasta) + ' m';
        var tip = rango + ': ' + n(b.n) + ' polígonos (' + NOMBRE_ESTADO[e].toLowerCase() + ')';
        svg += '<g class="al-marca" data-tip="' + esc(tip) + '"' + (filtro ? ' data-filtro="' + attr(filtro(b)) + '"' : '') + ' tabindex="0" role="button" aria-label="' + esc(tip) + '">' +
            '<rect x="' + (ml + i * bw) + '" y="' + mt + '" width="' + bw + '" height="' + ih + '" fill="transparent"/>' +
            (h > 0 ? '<path d="' + columna(x, y, w, h) + '" fill="' + COLOR[e] + '"/>' : '') + '</g>';
        svg += '<text x="' + (ml + i * bw + bw / 2) + '" y="' + (H - mb + 16) + '" text-anchor="middle" class="al-eje">' + (b.hasta == null ? '+' + corto(b.desde) : corto(b.desde)) + '</text>';
    });
    svg += '<text x="' + (ml + iw / 2) + '" y="' + (H - 8) + '" text-anchor="middle" class="al-eje">metros de la calle más cercana que nombra el texto</text>';
    var tabla = tablaHtml(['Distancia', 'Polígonos'], bins.map(function (b) { return [b.hasta == null ? 'más de ' + n(b.desde) + ' m' : n(b.desde) + '–' + n(b.hasta) + ' m', n(b.n)]; }));
    return tarjeta(id, titulo, ayuda, leyenda(['ok', 'duda', 'mal']) + '<div class="al-svg-caja"><svg class="al-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(titulo) + '">' + svg + '</svg></div>', tabla);
}
function corto(v) { return v >= 1000 ? (v / 1000).toLocaleString('es-CO') + ' km' : String(v); }
function columna(x, y, w, h) { var r = Math.min(4, w / 2, h); return 'M' + x + ',' + (y + h) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + 'V' + (y + h) + 'Z'; }
function niceStep(v) { var p = Math.pow(10, Math.floor(Math.log10(Math.max(v, 1)))), f = v / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }

// Área de campo contra área dibujada (escala logarítmica): sobre la diagonal coinciden; la franja es el límite de «cumple»
export function dispersionArea(id, titulo, ayuda, puntos, u) {
    var W = 640, H = 400, ml = 54, mr = 12, mt = 12, mb = 44, iw = W - ml - mr, ih = H - mt - mb;
    var lo = 1, hi = 100000, L = function (v) { return Math.log10(Math.max(lo, Math.min(hi, v))); };
    var X = function (v) { return ml + (L(v) - 0) / 5 * iw; }, Y = function (v) { return mt + ih - (L(v) - 0) / 5 * ih; };
    var svg = '';
    [1, 10, 100, 1000, 10000, 100000].forEach(function (t) {
        svg += '<line x1="' + X(t) + '" x2="' + X(t) + '" y1="' + mt + '" y2="' + (mt + ih) + '" class="al-grid"/><line x1="' + ml + '" x2="' + (W - mr) + '" y1="' + Y(t) + '" y2="' + Y(t) + '" class="al-grid"/>' +
            '<text x="' + X(t) + '" y="' + (mt + ih + 16) + '" text-anchor="middle" class="al-eje">' + n(t) + '</text>' +
            '<text x="' + (ml - 6) + '" y="' + (Y(t) + 4) + '" text-anchor="end" class="al-eje">' + n(t) + '</text>';
    });
    // Franja de «cumple»: entre campo / u.area y campo × u.area
    svg += '<path d="M' + X(lo) + ',' + Y(lo * u.area) + 'L' + X(hi / u.area) + ',' + Y(hi) + 'L' + X(hi) + ',' + Y(hi) + 'L' + X(hi) + ',' + Y(hi / u.area) + 'L' + X(lo * u.area) + ',' + Y(lo) + 'L' + X(lo) + ',' + Y(lo) + 'Z" class="al-franja"/>' +
        '<line x1="' + X(lo) + '" y1="' + Y(lo) + '" x2="' + X(hi) + '" y2="' + Y(hi) + '" class="al-diag"/>';
    // Primero los que cumplen (quedan debajo), encima los que hay que revisar
    var orden = { ok: 0, nd: 0, duda: 1, mal: 2 };
    // Un solo trazo por color (cada punto es una raya de largo 0 con punta redonda): con un círculo por polígono, casi 8.000,
    // la página se trababa. Los que caen en el mismo sitio se dibujan una vez; el toque busca el más cercano (main.js)
    var trazos = {}, vistos = {};
    puntos.forEach(function (p) {
        var m = 'M' + X(p.ac).toFixed(1) + ' ' + Y(p.a).toFixed(1) + 'h0';
        if (vistos[p.e + m]) return;
        vistos[p.e + m] = 1;
        trazos[p.e] = (trazos[p.e] || '') + m;
    });
    Object.keys(trazos).sort(function (a, b) { return orden[a] - orden[b]; }).forEach(function (e) {
        svg += '<path d="' + trazos[e] + '" fill="none" stroke="' + COLOR[e] + '" stroke-width="6.4" stroke-linecap="round" class="al-puntos"/>';
    });
    svg += '<text x="' + (ml + iw / 2) + '" y="' + (H - 6) + '" text-anchor="middle" class="al-eje">área de campo (m²)</text>' +
        '<text transform="translate(14 ' + (mt + ih / 2) + ') rotate(-90)" text-anchor="middle" class="al-eje">área dibujada (m²)</text>';
    return tarjeta(id, titulo, ayuda, leyenda(['ok', 'duda', 'mal']) + '<div class="al-svg-caja"><svg class="al-svg al-svg-alto" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(titulo) + '" data-dispersion="1">' + svg + '</svg></div>');
}
// Para el tooltip de la dispersión: el punto más cercano al mouse (en coordenadas del viewBox)
export function escalaDispersion() {
    var W = 640, H = 400, ml = 54, mr = 12, mt = 12, mb = 44, iw = W - ml - mr, ih = H - mt - mb;
    var L = function (v) { return Math.log10(Math.max(1, Math.min(100000, v))); };
    return { x: function (v) { return ml + L(v) / 5 * iw; }, y: function (v) { return mt + ih - L(v) / 5 * ih; }, W: W, H: H };
}

// Ancho medio del dibujo por tipo de zona: caja de p25–p75, raya en la mediana, bigotes p10–p90 y la raya del límite
export function cajasAncho(id, titulo, ayuda, tipos, u, filtro) {
    if (!tipos.length) return tarjeta(id, titulo, ayuda, '<p class="al-vacio">Ningún polígono dice su tipo con este filtro.</p>');
    var W = 640, fila = 34, ml = 118, mr = 14, mt = 10, mb = 40, H = mt + mb + fila * tipos.length, iw = W - ml - mr;
    var max = 30, X = function (v) { return ml + Math.min(v, max) / max * iw; }, svg = '';
    [0, 5, 10, 15, 20, 25, 30].forEach(function (t) {
        svg += '<line x1="' + X(t) + '" x2="' + X(t) + '" y1="' + mt + '" y2="' + (H - mb) + '" class="al-grid"/><text x="' + X(t) + '" y="' + (H - mb + 16) + '" text-anchor="middle" class="al-eje">' + (t === max ? t + '+' : t) + '</text>';
    });
    tipos.forEach(function (t, i) {
        var y = mt + i * fila + fila / 2, p = t.p, lim = t.forma === 'angosto' ? u.ancho : u.anchoMin;
        var tip = t.tipo + ' (' + n(t.n) + '): la mitad mide entre ' + p[1].toFixed(1) + ' y ' + p[3].toFixed(1) + ' m de ancho, mediana ' + p[2].toFixed(1) + ' m · ' + n(t.fuera) + ' fuera del límite';
        svg += '<g class="al-marca" data-tip="' + esc(tip) + '"' + (filtro ? ' data-filtro="' + attr(filtro(t)) + '"' : '') + ' tabindex="0" role="button" aria-label="' + esc(tip) + '">' +
            '<rect x="0" y="' + (y - fila / 2) + '" width="' + W + '" height="' + fila + '" fill="transparent"/>' +
            '<text x="' + (ml - 8) + '" y="' + (y + 4) + '" text-anchor="end" class="al-nom">' + esc(t.tipo) + ' <tspan class="al-eje">' + n(t.n) + '</tspan></text>' +
            '<line x1="' + X(p[0]) + '" x2="' + X(p[4]) + '" y1="' + y + '" y2="' + y + '" class="al-bigote"/>' +
            '<rect x="' + X(p[1]) + '" y="' + (y - 8) + '" width="' + Math.max(2, X(p[3]) - X(p[1])) + '" height="16" rx="4" class="al-caja ' + t.forma + '"/>' +
            '<line x1="' + X(p[2]) + '" x2="' + X(p[2]) + '" y1="' + (y - 8) + '" y2="' + (y + 8) + '" class="al-mediana"/>' +
            '<line x1="' + X(lim) + '" x2="' + X(lim) + '" y1="' + (y - 13) + '" y2="' + (y + 13) + '" class="al-limite"/></g>';
    });
    svg += '<text x="' + (ml + iw / 2) + '" y="' + (H - 6) + '" text-anchor="middle" class="al-eje">ancho medio del dibujo (m) · la raya roja es el límite</text>';
    var tabla = tablaHtml(['Tipo', 'Polígonos', 'p10', 'p25', 'Mediana', 'p75', 'p90', 'Fuera del límite'],
        tipos.map(function (t) { return [t.tipo, n(t.n)].concat(t.p.map(function (v) { return v.toFixed(1) + ' m'; }), [n(t.fuera)]); }));
    return tarjeta(id, titulo, ayuda, '<div class="al-ley"><span><i class="al-ley-caja angosto"></i>Se espera angosto</span><span><i class="al-ley-caja amplio"></i>Se espera amplio</span><span><i class="al-ley-limite"></i>Límite</span></div>' +
        '<div class="al-svg-caja"><svg class="al-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(titulo) + '">' + svg + '</svg></div>', tabla);
}
