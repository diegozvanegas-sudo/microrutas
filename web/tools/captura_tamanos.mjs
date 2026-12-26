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
// --iphone: lo que de verdad se ve en Safari, sin sus barras (un iPhone de 844 de alto deja unos 664). Tamaños distintos, no
// uno por modelo. Fuentes: descriptores de Playwright (visible de 11 a 17, Air y 17e) y tablas públicas (iPad). «aprox» = sin
// medida publicada: el SE con barras y el Duo plegable, este calculado de sus píxeles entre 3
function dedo(nombre, ancho, alto, acostado) { return { nombre: nombre, ancho: ancho, alto: alto, movil: true, escala: 1, dedo: true, fijo: !!acostado }; }
export var IPHONES = [
    dedo('320-se-1', 320, 568), dedo('375-se-2-3-aprox', 375, 553), dedo('375-12-13-mini', 375, 629), dedo('375-x-xs-11pro', 375, 635),
    dedo('390-16e-17e', 390, 651), dedo('390-12-13-14', 390, 664), dedo('393-14pro-15-16', 393, 659), dedo('402-16pro-17-17pro-18pro', 402, 681),
    dedo('414-xr-11-11promax', 414, 715), dedo('420-air', 420, 719), dedo('428-12a14-plus-max', 428, 746), dedo('430-15-16-plus-max', 430, 739),
    dedo('440-16a18-promax', 440, 763), dedo('466-duo-cerrado-aprox', 466, 678), dedo('626-duo-abierto-aprox', 626, 890),
    dedo('568-se-1-acostado', 568, 320, true), dedo('667-se-2-3-acostado', 667, 375, true), dedo('712-mini-acostado', 712, 325, true),
    dedo('734-15-16-acostado', 734, 343, true), dedo('756-17pro-acostado', 756, 352, true), dedo('794-air-acostado', 794, 370, true), dedo('838-promax-acostado', 838, 390, true),
    dedo('744-ipad-mini', 744, 1133), dedo('768-ipad-5-6', 768, 1024), dedo('810-ipad-7a9', 810, 1080), dedo('820-ipad-10-11-air11', 820, 1180),
    dedo('834-ipad-pro11', 834, 1210), dedo('1032-ipad-pro13', 1032, 1376), dedo('1133-ipad-mini-acostado', 1133, 744), dedo('1180-ipad-acostado', 1180, 820), dedo('1376-ipad-pro13-acostado', 1376, 1032)
];
export function varios(args) { return args.includes('--todos') || args.includes('--iphone'); }
export function tamanos(args) { return varios(args) ? (args.includes('--todos') ? TODOS : []).concat(args.includes('--iphone') ? IPHONES : []) : NORMALES; }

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
