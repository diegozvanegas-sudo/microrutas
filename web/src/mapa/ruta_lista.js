// La pre-ruta que se está viendo en el Mapa rápido: qué falta, en qué orden y la lista de la hoja «Ruta». Sin nada de la página.
// Parada: { v (lote), cuad, est ('' si la ruta no trae estados), visto (se dibuja con los filtros puestos), lat, lng, n }

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
export function porRevisar(est) { return est === 'pendiente' || est === 'vencido'; }

// Cuántas faltan. Las visitadas (revisadas, por subsanar, cerradas o en ejecución) ya no cuentan como faltantes
export function resumen(paradas) {
    var faltan = paradas.filter(function (p) { return porRevisar(p.est); }).length;
    return { total: paradas.length, faltan: faltan, van: paradas.length - faltan, conEstado: paradas.some(function (p) { return !!p.est; }) };
}

// La que sigue: la más cercana de las que faltan. Primero las que se ven en el mapa; si no hay, las que el filtro esconde
// pasadas: { lote: true } las que ya se miraron con «Siguiente»; se saltan para no rebotar entre dos, hasta que no quede otra
export function siguiente(paradas, desde, distancia, pasadas) {
    var otras = paradas.filter(function (p) { return porRevisar(p.est) && p.v !== desde.v && p.lat != null; });
    var nuevas = otras.filter(function (p) { return !(pasadas || {})[p.v]; });
    if (nuevas.length) otras = nuevas;
    var vistas = otras.filter(function (p) { return p.visto; });
    return (vistas.length ? vistas : otras).reduce(function (m, p) {
        return !m || distancia(desde, p) < distancia(desde, m) ? p : m;
    }, null);
}

// Hoja «Ruta». d: { paradas, cuads: [{ c, nombre, color, n, on }], textos: { estado: texto } }
export function htmlRuta(d) {
    var r = resumen(d.paradas);
    var chips = d.cuads.length > 1 ? '<div class="hm-chips" role="group" aria-label="Cuadrillas de la pre-ruta">' + d.cuads.map(function (c) {
        return '<button type="button" class="chip" data-ley-cuad="' + esc(c.c) + '" aria-pressed="' + !!c.on + '" title="Mostrar u ocultar los lotes de esta cuadrilla">' +
            '<span class="punto" style="background:' + esc(c.color) + '"></span>' + esc(c.nombre) + ' · ' + c.n + '</button>';
    }).join('') + '</div>' : '';
    // Con estados: lo que falta, primero lo que se ve en el mapa. Sin estados (varios lotes buscados): todos, en su orden
    var lista = r.conEstado ? d.paradas.filter(function (p) { return porRevisar(p.est); }) : d.paradas;
    var fila = function (p) {
        return '<button type="button" class="hm-fila" data-parada="' + esc(p.v) + '"><span class="hm-n ' + esc(p.visto ? p.est || 'suelta' : 'oculta') + '">' + (p.visto ? p.n : '') + '</span>' +
            '<span class="hm-nom">' + (p.esMr ? '' : p.esEsp ? 'Espartillo ' : 'Lote ') + esc(p.v) + '</span><span class="hm-det">' + esc(p.est ? d.textos[p.est] : '') + '</span></button>';
    };
    var vistas = lista.filter(function (p) { return p.visto; }), ocultas = lista.filter(function (p) { return !p.visto; });
    return chips + (r.conEstado && !lista.length ? '<p class="hm-nota">No falta ninguno por revisar.</p>' : '') + vistas.map(fila).join('') +
        (ocultas.length ? '<p class="hm-sub">No se ven por el filtro (' + ocultas.length + ')</p>' + ocultas.map(fila).join('') : '');
}
export function htmlSinRuta(puedeArmar) {
    return '<p class="hm-nota">No hay una pre-ruta en el mapa. Ábrala desde Subsanaciones' + (puedeArmar ? ' o ármela tocando los lotes.' : '.') + '</p>' +
        (puedeArmar ? '<button type="button" class="primario hm-ancho" data-armar>Armar pre-ruta</button>' : '');
}
