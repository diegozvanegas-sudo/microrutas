// 📐 Análisis de lotes: leer del texto de un lote las calles que nombra y el tipo de zona. Sin pantalla: lo usan
// tools/generar_analisis_lotes.mjs (con los nombres de OpenStreetMap) y las pruebas (tests/analisis.test.mjs).
//
//   normal(texto)          -> minúsculas sin tildes
//   arreglarTildes(texto)  -> «urbanizaciÃ³n» → «urbanización»; lo que no se puede leer («ï¿½») queda como «?»
//   extraerCalles(texto)   -> [{ clave: 'cl 10', texto: 'calle 10' }, …] en el orden en que aparecen, sin repetir
//   alternas(clave)        -> claves con que también puede estar en OpenStreetMap ('av 80' → 'cr 80', 'cl 80')
//   tipoZona(texto)        -> { tipo: 'sardinel', forma: 'angosto' | 'amplio' } o null
//   loteEnTexto(texto)     -> '827' si el texto dice «se anexa al lote 827», o ''

export function normal(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }

export function arreglarTildes(s) {
    s = String(s == null ? '' : s);
    try { if (/Ã|Â/.test(s)) s = decodeURIComponent(escape(s)); } catch (e) { /* queda como venía */ }
    return s.replace(/ï¿½|�/g, '?').replace(/\s+/g, ' ').trim();
}

var TIPOS = {
    calle: 'cl', calles: 'cl', cl: 'cl', cll: 'cl', clle: 'cl',
    carrera: 'cr', carreras: 'cr', cra: 'cr', cr: 'cr', kr: 'cr', kra: 'cr', crr: 'cr',
    diagonal: 'dg', diagonales: 'dg', dg: 'dg', diag: 'dg',
    transversal: 'tv', transversales: 'tv', tv: 'tv', trans: 'tv',
    circular: 'cq', circulares: 'cq', cq: 'cq', cir: 'cq',
    avenida: 'av', avenidas: 'av', av: 'av', avda: 'av'
};
var NOMBRE = { cl: 'calle', cr: 'carrera', dg: 'diagonal', tv: 'transversal', cq: 'circular', av: 'avenida' };
var PALABRA_TIPO = new RegExp('(^|[^a-z0-9])(' + Object.keys(TIPOS).sort(function (a, b) { return b.length - a.length; }).join('|') + ')\\.?(?=[\\s\\d])', 'g');
// Un número de vía: «10», «65c», «63 A» (la letra suelta solo en mayúscula: «10 a la altura» no es la 10A), «4 sur», «80 bis»
var NUMERO = /^\s*(?:[Nn](?:[Oo]|°|º)\.?\s*)?(\d{1,3})(?:([a-fA-F]{1,2})(?![a-zA-Z])|\s([A-F])(?![A-Za-z]))?(\s?(?:bis|BIS|Bis)(?![a-zA-Z]))?(\s(?:sur|este|Sur|Este|SUR|ESTE)(?![a-zA-Z]))?/;
// Entre números de la misma vía: «carreras 65 y 63A», «calles 10, 11 y 12», «desde la carrera 43 hasta la 45»
var SEPARADOR = /^\s*(?:,|y|e|hasta|al|a|o)\s+(?:la\s+|el\s+)?/i;

function leerNumero(original, desde) {
    var m = NUMERO.exec(original.slice(desde));
    if (!m) return null;
    // No es una vía si sigue una unidad («200 m», «30 metros»)
    var resto = original.slice(desde + m[0].length);
    if (/^\s*(m2|m²|mts?\b|metros?\b|m\b|%)/i.test(resto)) return null;
    var letra = (m[2] || m[3] || '').toLowerCase();
    var clave = m[1].replace(/^0+(?=\d)/, '') + letra + (m[4] ? 'bis' : '') + (m[5] ? m[5].trim().toLowerCase() : '');
    return { clave: clave, fin: desde + m[0].length };
}

export function extraerCalles(texto) {
    var original = String(texto == null ? '' : texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    var bajo = original.toLowerCase(), out = [], vistas = {}, m;
    PALABRA_TIPO.lastIndex = 0;
    while ((m = PALABRA_TIPO.exec(bajo))) {
        var tipo = TIPOS[m[2]], pos = m.index + m[0].length, n = leerNumero(original, pos);
        while (n) {
            var clave = tipo + ' ' + n.clave;
            if (!vistas[clave]) { vistas[clave] = true; out.push({ clave: clave, texto: NOMBRE[tipo] + ' ' + n.clave.replace(/(bis|sur|este)$/, ' $1') }); }
            var sep = SEPARADOR.exec(original.slice(n.fin));
            if (!sep) break;
            // «la calle 10 y la carrera 43»: lo que sigue es otra vía, la lee la siguiente vuelta
            n = leerNumero(original, n.fin + sep[0].length);
        }
        PALABRA_TIPO.lastIndex = Math.max(PALABRA_TIPO.lastIndex, pos);
    }
    return out;
}

// En Medellín las avenidas numeradas son calles o carreras («Avenida 80» = Carrera 80, «Avenida 33» = Calle 33)
export function alternas(clave) {
    var p = String(clave).split(' ');
    if (p[0] === 'av') return [clave, 'cr ' + p[1], 'cl ' + p[1]];
    if (p[0] === 'cr' || p[0] === 'cl') return [clave, 'av ' + p[1]];
    return [clave];
}

// Lo que se espera de la forma del dibujo: angosto (una franja) o amplio. La primera palabra que aparece manda
// («Sardinel en el parque…» es un sardinel)
var ZONAS = [
    ['sardinel', 'angosto', /sardinel/], ['separador', 'angosto', /separador/], ['anden', 'angosto', /\banden/], ['franja', 'angosto', /\bfranja/],
    ['parque', 'amplio', /\bparque/], ['glorieta', 'amplio', /glorieta/], ['cancha', 'amplio', /\bcancha/], ['plazoleta', 'amplio', /plazoleta/]
];
export function tipoZona(texto) {
    var t = normal(texto), mejor = null;
    ZONAS.forEach(function (z) {
        var i = t.search(z[2]);
        if (i !== -1 && (!mejor || i < mejor.i)) mejor = { i: i, tipo: z[0], forma: z[1] };
    });
    return mejor ? { tipo: mejor.tipo, forma: mejor.forma } : null;
}

export function loteEnTexto(texto) {
    var m = /\blote\s+(?:n(?:o|°|º)\.?\s*)?(\d{1,5})(?!\d|\s*-)/.exec(normal(texto)); // «lote 4-7» y «lote 4 - 6» son códigos, no el número
    return m ? m[1].replace(/^0+(?=\d)/, '') : '';
}
