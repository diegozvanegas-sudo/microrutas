// 🫧 La burbuja de los menús (pestañas del encabezado y Todo · Césped · Aseo del mapa): va detrás de la opción elegida y se
// desliza hasta la siguiente. Los colores y la forma están en lente.css.
import './lente.css';

var DURA = 250;
function leer(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } }
function guardar(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin espacio o bloqueado: solo no se desliza */ } }

// ¿Desde dónde se desliza? Solo al cambiar de opción; si el menú apenas cambió de forma, se acomoda sin moverse a la vista.
// antes / ahora: { clave, x, y, w } con w = ancho de la caja (si cambió, lo de antes ya no sirve)
export function desde(antes, ahora) {
    if (!antes || !ahora || antes.clave === ahora.clave || antes.w !== ahora.w) return null;
    return antes.x === ahora.x && antes.y === ahora.y ? null : { x: antes.x, y: antes.y };
}

// caja: el menú. buscar(caja): la opción elegida o null. memoria: { leer, guardar } del último lugar, para seguir desde ahí
// cuando el menú se vuelve a armar o se carga otra página. Devuelve la función que la acomoda.
export function ponerLente(caja, buscar, memoria) {
    var el = document.createElement('span'), antes = memoria.leer();
    el.className = 'lente';
    el.setAttribute('aria-hidden', 'true');
    caja.insertBefore(el, caja.firstChild);
    caja.classList.add('con-lente');
    function colocar() {
        var op = buscar(caja), a = op && op.getBoundingClientRect();
        if (!a || !a.width) { el.style.opacity = '0'; return; }
        var c = caja.getBoundingClientRect();
        var ahora = { clave: op.textContent.trim(), x: Math.round((a.left - c.left - caja.clientLeft + caja.scrollLeft) * 10) / 10, y: Math.round((a.top - c.top - caja.clientTop + caja.scrollTop) * 10) / 10, w: Math.round(c.width) };
        var de = desde(antes, ahora), fin = 'translate(' + ahora.x + 'px, ' + ahora.y + 'px)';
        el.style.transform = fin;
        el.style.width = a.width + 'px';
        el.style.height = a.height + 'px';
        el.style.opacity = '1';
        antes = ahora;
        memoria.guardar(ahora);
        if (!de || !el.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        // A mitad de camino se estira un poco, como una gota
        el.animate([{ transform: 'translate(' + de.x + 'px, ' + de.y + 'px) scale(1)' }, { transform: fin + ' scale(1.08, .92)', offset: .7 }, { transform: fin + ' scale(1)' }],
            { duration: DURA, easing: 'cubic-bezier(.3, .7, .3, 1)' });
    }
    colocar();
    if (window.ResizeObserver) {
        var ojo = new ResizeObserver(colocar);
        ojo.observe(caja);
        Array.prototype.forEach.call(caja.children, function (h) { if (h !== el) ojo.observe(h); });   // una pestaña que se esconde corre a las demás
    }
    return colocar;
}

// Pestañas del encabezado: la que está desplegada o la de esta página
export function lenteEncabezado(nav) {
    if (!nav) return;
    var colocar = ponerLente(nav, function (c) {
        return c.querySelector('.nav-menu[open] > summary') || c.querySelector('.nav-menu:has([aria-current="page"]) > summary');
    }, { leer: function () { return leer('lente_nav'); }, guardar: function (v) { guardar('lente_nav', v); } });
    nav.addEventListener('toggle', colocar, true);
}

// Todo · Césped · Aseo: la página vuelve a armar esos botones cada vez que cambia algo, así que se pone de nuevo
export function lenteModos(raiz) {
    if (!raiz || !window.MutationObserver) return;
    var ultimo = null, memoria = { leer: function () { return ultimo; }, guardar: function (v) { ultimo = v; } };
    function poner() {
        var m = raiz.querySelector('.modo-mapa:not(.con-lente)');
        if (m) ponerLente(m, function (c) { return c.querySelector('.modo-m[aria-pressed="true"]'); }, memoria);
    }
    new MutationObserver(poner).observe(raiz, { childList: true, subtree: true });
    poner();
}
