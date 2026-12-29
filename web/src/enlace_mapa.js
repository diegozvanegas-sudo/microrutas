// Enlaces al Mapa rápido con muchos lotes. El servidor (Amplify) rechaza con «403 Request blocked» lo que pase de unas 2.048
// letras después del «?». Lo que va después de «#» no llega al servidor: una lista larga viaja ahí, como «mapa_rapido.html#?lote=…».
// El mapa la lee y la escribe con MapaModos.busqueda / enlace (public/js/mapa_modos.js, mismo tope).
export var TOPE_ENLACE = 1800;

// 'mapa_rapido.html?lote=…' → igual si es corto; con «#?» si es largo
export function enlaceMapa(url) {
    var i = url.indexOf('?');
    return i === -1 || url.length - i - 1 <= TOPE_ENLACE ? url : url.slice(0, i) + '#' + url.slice(i);
}
// A dónde regresar al terminar lo que se abrió desde el mapa: &volver=… o, si era largo, #volver=…  Solo se acepta el mapa ('' si no)
export function volverDe(busqueda, hash) {
    var v = new URLSearchParams(busqueda).get('volver') || '';
    if (!v && /^#volver=/.test(hash || '')) { try { v = decodeURIComponent(hash.slice(8)); } catch (e) { v = ''; } }
    return /^mapa_rapido\.html(\?|#\?|$)/.test(v) ? v : '';
}
// Lo pedido a una página: después de «?» o, si era largo, después de «#?» (la pre-ruta con muchos lotes)
export function pedido(busqueda, hash) { return /^#\?/.test(hash || '') ? hash.slice(1) : busqueda || ''; }
// El «#» sin lo que ya se usó (queda, p. ej., #auditar)
export function hashLimpio(hash) { return /^#(volver=|\?)/.test(hash || '') ? '' : hash || ''; }
