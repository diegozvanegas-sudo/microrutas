// Modos del Mapa rápido: 🔀 Todo (como siempre), 🌿 Césped y 🧹 Aseo. Cada modo muestra solo sus secciones y capas.
// Lo del otro modo no se pierde: al ocultarse se apaga y queda guardado aparte (rapido_modo_guardado), y vuelve tal cual
// al regresar a un modo que lo muestra. Así lo oculto tampoco se descarga.
// Script clásico (lo necesita mapa_rapido.html al arrancar); se prueba en tests/mapa_modos.test.mjs.
(function (raiz) {
    var MODOS = [['todo', 'Todo'], ['cesped', 'Césped'], ['aseo', 'Aseo']];
    // Secciones del panel: de qué trabajo son ('ambos' = salen en los dos modos)
    var SECCIONES = { cuad: 'cesped', predios: 'cesped', especiales: 'cesped', guia: 'aseo', guiadom: 'aseo', tramos: 'aseo', modos: 'ambos', capas: 'ambos', rutas: 'ambos', filtro: 'ambos' };
    // Capas: las que no están aquí salen en los dos modos (comunas, zonas EMV, rutas SIF, LV y RyT)
    var CAPAS = {
        operativos: 'cesped', espartillos: 'cesped', servicios_adicionales: 'cesped', tentativos: 'cesped',
        puntos_criticos: 'aseo', barrido_dom: 'aseo', barrido_manana: 'aseo', barrido_tarde: 'aseo', barrido_noche: 'aseo'
    };
    // Herramientas que solo sirven con lotes (no salen en 🧹 Aseo)
    var HERR_CESPED = ['vencidos', 'sel', 'rec', 'revdesc'];

    function valido(m) { return m === 'cesped' || m === 'aseo' ? m : 'todo'; }
    function grupoCapa(k) { return CAPAS[k] || 'ambos'; }
    function ve(modo, grupo) { modo = valido(modo); return modo === 'todo' || grupo === 'ambos' || grupo === modo; }
    function veSeccion(modo, id) { return ve(modo, SECCIONES[id] || 'ambos'); }
    function veCapa(modo, k) { return ve(modo, grupoCapa(k)); }
    function veHerramienta(modo, id) { return HERR_CESPED.indexOf(id) === -1 || ve(modo, 'cesped'); }

    // Lo que en el enlace es la pre-ruta de césped. Al quitarla (🧹 Aseo o ✕ Quitar todo) sale de la dirección,
    // si no al recargar vuelve y además saca al mapa de 🧹 Aseo.
    var RUTA_CESPED = ['lote', 'mr', 'c', 'hechos', 'cerrados', 'curso', 'vencidos', 'subsanar', 'visitas', 'abrir'];
    function paramsDe(busqueda) { return new URLSearchParams(String(busqueda || '').replace(/^\?/, '')); }
    // Lo pedido en la dirección. Con muchos lotes viene después de «#» («#?lote=…») porque el servidor rechaza un «?» de más de
    // unas 2.048 letras (403). Quien arma esos enlaces en las demás páginas es src/enlace_mapa.js, con el mismo tope
    var TOPE_ENLACE = 1800;
    function busqueda(loc) { return /^#\?/.test(loc.hash || '') ? loc.hash.slice(1) : loc.search || ''; }
    function enlace(pagina, pedido) {
        var b = String(pedido || '').replace(/^\?/, '');
        return pagina + (!b ? '' : (b.length > TOPE_ENLACE ? '#?' : '?') + b);
    }
    // Enlace a Subsanaciones con el regreso al mapa; si no cabe, el regreso va después de «#»
    function conVolver(href, volver) {
        var v = 'volver=' + encodeURIComponent(volver);
        return href + (href.length + v.length > TOPE_ENLACE ? '#' : '&') + v;
    }
    function tieneRutaCesped(busqueda) { var q = paramsDe(busqueda); return RUTA_CESPED.some(function (k) { return q.has(k); }); }
    function sinRutaCesped(busqueda) {
        var q = paramsDe(busqueda);
        RUTA_CESPED.forEach(function (k) { q.delete(k); });
        return q.toString();
    }
    // El modo con que abre un enlace: ?modo= manda; un enlace de lotes (?lote=, ?mr=, ?c=, la pre-ruta) no abre en 🧹 Aseo
    // y uno de aseo (?tramo=, ?critico=, ?guia=) no abre en 🌿 Césped. get(k) -> valor del parámetro o null.
    function deEnlace(get, actual) {
        actual = valido(actual);
        var m = get('modo');
        if (m === 'todo' || m === 'cesped' || m === 'aseo') return m;
        var deCesped = ['lote', 'mr', 'c', 'hechos', 'cerrados'].some(function (k) { return get(k); });
        var deAseo = ['tramo', 'critico', 'guia'].some(function (k) { return get(k); });
        if (deCesped && deAseo) return 'todo';
        if (deCesped && actual === 'aseo') return 'cesped';
        if (deAseo && actual === 'cesped') return 'aseo';
        return actual;
    }

    // Modo al que hay que pasar para mostrar algo de un grupo. Con una pre-ruta puesta no se pasa a 🧹 Aseo (la quitaría): 🔀 Todo
    function destino(modo, grupo, hayRuta) {
        modo = valido(modo);
        if (ve(modo, grupo)) return modo;
        return valido(grupo === 'aseo' && hayRuta ? 'todo' : grupo);
    }

    function copia(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
    // Junta lo que ya estaba guardado con lo que se acaba de apagar, sin repetir
    function unir(a, b) {
        if (!a) return b;
        var lista = function (x, y) { return (x || []).concat((y || []).filter(function (v) { return (x || []).indexOf(v) === -1; })); };
        var r = { capas: lista(a.capas, b.capas) };
        if (b.predios) {
            r.cuadrillas = lista(a.cuadrillas, b.cuadrillas);
            r.predios = Object.assign({}, a.predios, b.predios);
            r.especiales = !!(a.especiales || b.especiales);
            r.vencidos = !!(a.vencidos || b.vencidos);
        } else {
            var ga = a.guia || {}, gb = b.guia || {};
            r.tramos = !!(a.tramos || b.tramos);
            r.guia = { on: lista(ga.on, gb.on), hoy: !!(ga.hoy || gb.hoy) };
        }
        return r;
    }
    function hayAlgo(g, e) {
        if (!e) return false;
        var capas = (e.capas || []).length;
        if (g === 'cesped') return !!(e.cuadrillas || []).length || capas > 0 || !!e.especiales || !!e.vencidos || Object.keys(e.predios || {}).some(function (k) { return e.predios[k]; });
        return capas > 0 || !!e.tramos || !!(e.guia && ((e.guia.on || []).length || e.guia.hoy));
    }
    // estado: { cuadrillas: [], capas: [], predios: {}, especiales, vencidos, tramos, guia: { on: [], hoy } }
    // guardado: { cesped: {…}, aseo: {…} } con lo que se apagó al ocultarse (solo sus partes).
    // Devuelve { estado, guardado } nuevos para el modo «a» (no cambia los que recibe).
    function cambiar(estado, guardado, a) {
        a = valido(a);
        var e = copia(estado) || {}, g = copia(guardado) || {};
        e.capas = e.capas || []; e.cuadrillas = e.cuadrillas || []; e.predios = e.predios || {}; e.guia = e.guia || { on: [], hoy: false };
        ['cesped', 'aseo'].forEach(function (grupo) {
            if (ve(a, grupo)) {
                var s = g[grupo];
                if (!s) return;
                if (grupo === 'cesped') {
                    (s.cuadrillas || []).forEach(function (c) { if (e.cuadrillas.indexOf(c) === -1) e.cuadrillas.push(c); });
                    Object.keys(s.predios || {}).forEach(function (k) { if (s.predios[k]) e.predios[k] = true; });
                    if (s.especiales) e.especiales = true;
                    if (s.vencidos) e.vencidos = true;
                } else {
                    if (s.tramos) e.tramos = true;
                    if (s.guia) {
                        (s.guia.on || []).forEach(function (id) { if (e.guia.on.indexOf(id) === -1) e.guia.on.push(id); });
                        if (s.guia.hoy) e.guia.hoy = true;
                    }
                }
                (s.capas || []).forEach(function (k) { if (e.capas.indexOf(k) === -1) e.capas.push(k); });
                delete g[grupo];
                return;
            }
            // Se oculta: lo prendido de este grupo se guarda aparte y se apaga
            var sale = { capas: e.capas.filter(function (k) { return grupoCapa(k) === grupo; }) };
            if (grupo === 'cesped') {
                sale.cuadrillas = e.cuadrillas.slice();
                sale.predios = {};
                Object.keys(e.predios).forEach(function (k) { if (e.predios[k]) sale.predios[k] = true; });
                sale.especiales = !!e.especiales;
                sale.vencidos = !!e.vencidos;
                e.cuadrillas = [];
                Object.keys(e.predios).forEach(function (k) { e.predios[k] = false; });
                e.especiales = false;
                e.vencidos = false;
            } else {
                sale.tramos = !!e.tramos;
                sale.guia = { on: (e.guia.on || []).slice(), hoy: !!e.guia.hoy };
                e.tramos = false;
                e.guia = { on: [], hoy: false };
            }
            e.capas = e.capas.filter(function (k) { return grupoCapa(k) !== grupo; });
            // Si no había nada prendido, se deja lo que ya estaba guardado de antes
            if (hayAlgo(grupo, sale)) g[grupo] = unir(g[grupo], sale);
        });
        return { estado: e, guardado: g };
    }

    // Al abrir la pre-ruta el barrido no se ve (tampoco en 🔀 Todo): se apaga y queda guardado con lo de aseo, para cuando
    // se abra el mapa sin pre-ruta. Devuelve { capas, guardado } nuevos.
    function sinBarrido(capas, guardado) {
        var es = function (k) { return /^barrido_/.test(k); }, sale = (capas || []).filter(es), g = copia(guardado) || {};
        if (sale.length) g.aseo = unir(g.aseo, { capas: sale, tramos: false, guia: { on: [], hoy: false } });
        return { capas: (capas || []).filter(function (k) { return !es(k); }), guardado: g };
    }
    // Capa apagada a mano: que no vuelva sola por haber quedado guardada
    function olvidarCapa(guardado, k) {
        var g = copia(guardado) || {};
        ['cesped', 'aseo'].forEach(function (grupo) { if (g[grupo] && g[grupo].capas) g[grupo].capas = g[grupo].capas.filter(function (c) { return c !== k; }); });
        return g;
    }

    raiz.MapaModos = { MODOS: MODOS, TOPE_ENLACE: TOPE_ENLACE, busqueda: busqueda, enlace: enlace, conVolver: conVolver, RUTA_CESPED: RUTA_CESPED, valido: valido, grupoCapa: grupoCapa, veSeccion: veSeccion, veCapa: veCapa, veHerramienta: veHerramienta, deEnlace: deEnlace, tieneRutaCesped: tieneRutaCesped, sinRutaCesped: sinRutaCesped, destino: destino, sinBarrido: sinBarrido, olvidarCapa: olvidarCapa, cambiar: cambiar };
})(typeof window !== 'undefined' ? window : this);
