// Tamaños de pantalla de captura.mjs y medición de lo que se sale. Sin Chrome, para poder probarlo.
export var NORMALES = [
    { nombre: 'pc', ancho: 1280, alto: 900, movil: false, escala: 1 },
    { nombre: 'cel', ancho: 390, alto: 844, movil: true, escala: 2 }
];
// --todos: elegidos por los cortes de los estilos (400, 480, 560, 760, 1000 px de ancho y 500 px de alto con el dedo).
// «fijo»: la captura conserva el alto de la pantalla, porque ahí lo que falla es el alto
export var TODOS = [
    { nombre: '320-cel-pequeno', ancho: 320, alto: 640, movil: true, escala: 2, dedo: true },
    { nombre: '360-android', ancho: 360, alto: 800, movil: true, escala: 2, dedo: true },
    { nombre: '390-cel-mediano', ancho: 390, alto: 844, movil: true, escala: 2, dedo: true },
    { nombre: '430-cel-grande', ancho: 430, alto: 932, movil: true, escala: 2, dedo: true },
    { nombre: '844-cel-acostado', ancho: 844, alto: 390, movil: true, escala: 2, dedo: true, fijo: true },
    { nombre: '768-tablet', ancho: 768, alto: 1024, movil: true, escala: 1, dedo: true },
    { nombre: '1024-tablet-acostada', ancho: 1024, alto: 768, movil: true, escala: 1, dedo: true },
    { nombre: '1280-pc', ancho: 1280, alto: 900, movil: false, escala: 1 }
];
export function tamanos(args) { return args.includes('--todos') ? TODOS : NORMALES; }

// Corre dentro de la página (se manda como texto: no puede usar nada de afuera). Lo visible que pasa el borde izquierdo o
// derecho, aunque no haya barra horizontal. No cuenta lo que está en una fila que se desliza, ni lo recortado por su caja.
// Solo da el elemento de más afuera: sus hijos salen por la misma causa.
export function medirSalidas() {
    var vw = document.documentElement.clientWidth, lista = [], hallados = [];
    document.querySelectorAll('body *').forEach(function (e) {
        var r = e.getBoundingClientRect();
        if (r.width < 1 || r.height < 1 || (r.right <= vw + 1 && r.left >= -1)) return;
        if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return;
        if (hallados.some(function (h) { return h.contains(e); })) return;
        var fijo = getComputedStyle(e).position === 'fixed';
        for (var p = e.parentElement; p && p !== document.body && !fijo; p = p.parentElement) {
            var s = getComputedStyle(p), c = p.getBoundingClientRect();
            if (s.overflowX !== 'visible' && c.right <= vw + 1 && c.left >= -1) return;
            if (s.position === 'fixed') fijo = true;
        }
        // Del todo por fuera a la izquierda: escondido a propósito (textos para lector de pantalla, menús guardados)
        if (r.right <= 0) return;
        hallados.push(e);
        var clase = typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).join('.') : '';
        lista.push(e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + clase + ' (' + Math.round(r.left) + ' a ' + Math.round(r.right) + ')');
    });
    return { vw: vw, pagina: document.documentElement.scrollWidth, total: lista.length, salen: lista.slice(0, 10) };
}

export function resumen(filas) {
    var malas = filas.filter(function (f) { return f.total || f.pagina > f.vw; });
    return malas.length ? '⚠ Se sale algo en ' + malas.length + ' de ' + filas.length + ' tamaños: ' + malas.map(function (f) { return f.nombre; }).join(', ')
        : '✓ Nada se sale en los ' + filas.length + ' tamaños';
}
