// 📴 Lo que quedó en este equipo sin subir a la base, de todas las secciones, en un solo aviso bajo el menú (encabezado.js).
// Solo mira lo que cada sección ya guarda: quien sube es la sección, sola, al abrirla con señal.
// Una sección nueva con cola propia se agrega aquí.
import { CLAVE as VISITAS, leerColaDe } from './subsanaciones/cola_visitas.js';
import { CLAVE_EV, evidenciasDe } from './evidencia_cola.js';
function leer(almacen, clave) { try { return JSON.parse(almacen.getItem(clave)); } catch (e) { return null; } }
function cuantos(v) { return Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0; }
// Listas grandes: solo se abren si el texto trae algo pendiente
function pendientesDe(almacen, clave) {
    var t = '';
    try { t = almacen.getItem(clave) || ''; } catch (e) { return 0; }
    if (t.indexOf('"pendiente":true') === -1) return 0;
    try { return JSON.parse(t).filter(function (x) { return x && x.pendiente; }).length; } catch (e) { return 0; }
}
// La cuenta con sesión en este equipo ('' si no se sabe): Supabase la guarda en «sb-…-auth-token»
export function cuentaDe(almacen) {
    try {
        for (var i = 0; i < almacen.length; i++) if (/^sb-.+-auth-token$/.test(almacen.key(i))) return ((leer(almacen, almacen.key(i)) || {}).user || {}).id || '';
    } catch (e) { /* sin almacén */ }
    return '';
}
function rutasEnCola(almacen) { var v = leer(almacen, 'subsanaciones_rutas_pendientes'); return cuantos(v && v.cambios); }
function diasDespacho(almacen) {
    var n = 0;
    try { for (var i = 0; i < almacen.length; i++) if (/^despacho_.+_sin_enviar$/.test(almacen.key(i))) n++; } catch (e) { /* sin almacén */ }
    return n;
}
function pqrEnCola(almacen) {
    var t = leer(almacen, 'pqr_borradores') || {};
    return Object.keys(t).filter(function (k) { return t[k] && t[k].subir; }).length;
}
// → [{ n, texto, href }] solo con lo que falta
export function sinSubir(almacen) {
    var c = function (k) { return cuantos(leer(almacen, k)); };
    // Visitas y fotos: lo de otra cuenta se dice aparte, porque solo sube cuando esa persona entra
    var yo = cuentaDe(almacen), vis = leerColaDe(almacen, yo).length, fotos = evidenciasDe(almacen, yo).length;
    var ajenas = c(VISITAS) - vis + c(CLAVE_EV) - fotos;
    return [
        [vis, 'visita', 'visitas', 'subsanaciones.html'],
        [rutasEnCola(almacen), 'pre-ruta', 'pre-rutas', 'subsanaciones.html'],
        [fotos, 'PDF de fotos', 'PDF de fotos', 'subsanaciones.html'],
        [c('revisiones_cola'), 'revisión de LV o RyT', 'revisiones de LV o RyT', 'revision.html'],
        [diasDespacho(almacen), 'reporte de despacho', 'reportes de despacho', 'despacho.html'],
        [pqrEnCola(almacen), 'PQR', 'PQR', 'pqr.html'],
        [c('informes_sin_subir'), 'informe diario', 'informes diarios', 'informe.html'],
        [c('mapa_sn_cola'), '«Sin novedad» del mapa', '«Sin novedad» del mapa', 'mapa_rapido.html'],
        [c('tramos_locales'), 'tramo', 'tramos', 'tramos.html'],
        [c('tramos_geo_pend'), 'tramo dibujado', 'tramos dibujados', 'mapa_rapido.html?modo=aseo'],
        [c('criticos_locales'), 'punto crítico', 'puntos críticos', 'criticos.html'],
        [pendientesDe(almacen, 'descuentos_lista'), 'descuento o adición', 'descuentos o adiciones', 'descuentos.html'],
        [pendientesDe(almacen, 'req_historial'), 'requerimiento', 'requerimientos', 'requerimiento.html'],
        [pendientesDe(almacen, 'cruce_reportes'), 'reporte del Cruce', 'reportes del Cruce', 'cruce.html'],
        [ajenas, 'visita o PDF de otra cuenta: sube cuando esa persona entre', 'visitas o PDF de otra cuenta: suben cuando esa persona entre', 'subsanaciones.html']
    ].filter(function (x) { return x[0]; }).map(function (x) { return { n: x[0], texto: x[0] + ' ' + x[x[0] === 1 ? 1 : 2], href: x[3] }; });
}
export function htmlSinSubir(lista) {
    if (!lista.length) return '';
    var n = lista.reduce(function (s, x) { return s + x.n; }, 0);
    return '<summary>📴 ' + n + (n === 1 ? ' cosa' : ' cosas') + ' sin subir</summary><div class="ss-lista"><div class="ss-nota">Están guardadas en este equipo. Con señal, toque cada una y se suben solas al abrirse.</div>' +
        lista.map(function (x) { return '<a href="' + x.href + '">' + x.texto + ' <span aria-hidden="true">›</span></a>'; }).join('') + '</div>';
}
export function iniciarSinSubir(header) {
    if (!header) return;
    var caja = document.createElement('details'), antes = null;
    caja.className = 'sin-subir'; caja.hidden = true;
    header.appendChild(caja);
    function pintar() {
        if (document.visibilityState === 'hidden') return;
        var h = '';
        try { h = htmlSinSubir(sinSubir(localStorage)); } catch (e) { /* sin almacén no hay cola */ }
        if (h === antes) return;
        antes = h; caja.innerHTML = h; caja.hidden = !h;
    }
    pintar();
    setInterval(pintar, 4000);
    window.addEventListener('storage', pintar);
    document.addEventListener('visibilitychange', pintar);
}
