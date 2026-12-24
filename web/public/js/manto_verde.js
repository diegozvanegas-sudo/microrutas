// 🌱 Manto Verde (manto_verde.html): el Mapa rápido solo con zonas verdes y con los lotes redibujados según su descripción.
// La página sale de mapa_rapido.html con tools/generar_manto_verde.mjs; aquí va solo lo propio de Manto Verde.
// Los dibujos son una propuesta: no cambian los lotes, las áreas ni los descuentos de las demás secciones.
// Script clásico (la página lo necesita al arrancar); se prueba en tests/manto_verde.test.mjs.
(function (raiz) {
    var ESTADOS = {
        clara: { icono: '🟢', nombre: 'Clara', titulo: 'La descripción y la foto coinciden', borde: '#14532d', color: '#22c55e' },
        confirmar: { icono: '🟡', nombre: 'Por confirmar', titulo: 'Dibujada, pero algo se debe confirmar en campo', borde: '#854d0e', color: '#facc15' },
        sin_dibujo: { icono: '🔴', nombre: 'Por definir', titulo: 'La descripción no alcanza para saber qué parte es del lote', borde: '#991b1b', color: '#ef4444' }
    };
    var FUERA = ['guia', 'tramos', 'rutas', 'filtro'];                // secciones del panel que no son de zonas verdes
    var CAPAS_NO = ['rutas_lv', 'rutas_ryt', 'rutas_sif'];            // capas que mapa_modos.js deja en los dos modos

    // Preferencias aparte: prender o apagar algo aquí no cambia cómo abre el Mapa rápido
    function clave(k) { return String(k).replace(/^rapido_/, 'manto_'); }
    function archivo(nombre) { return nombre === 'lotes_4' ? 'manto_4' : nombre; }

    // Siempre en 🌿 Césped, sin el selector de modo ni lo de aseo
    function soloVerdes(MM) {
        var seccion = MM.veSeccion, capa = MM.veCapa;
        MM.valido = function () { return 'cesped'; };
        MM.deEnlace = function () { return 'cesped'; };
        MM.veSeccion = function (m, id) { return FUERA.indexOf(id) === -1 && seccion('cesped', id); };
        MM.veCapa = function (m, k) { return CAPAS_NO.indexOf(k) === -1 && capa('cesped', k); };
        return MM;
    }

    // Estilo del lote: el de siempre si no se ha revisado; si ya se revisó, el color de su estado (lo nuevo, con borde blanco punteado)
    function estilo(lote, base) {
        var v = lote && lote.v, e = v && ESTADOS[v.e];
        if (!e) return base;
        return { color: v.n ? '#ffffff' : e.borde, weight: v.n ? 3 : 2, opacity: 1, dashArray: v.n ? '7 5' : null, fillColor: e.color, fillOpacity: v.e === 'sin_dibujo' ? .25 : .5 };
    }
    function num(n) { return Number(n || 0).toLocaleString('es-CO'); }
    function resumen(v) { return v ? ESTADOS[v.e].icono + ' ' + ESTADOS[v.e].nombre : 'Sin revisar'; }
    // Cuerpo de la sección de la ficha. esc: el de la página
    function ficha(lote, esc) {
        var v = lote && lote.v;
        var dib = raiz.MantoDibujo ? raiz.MantoDibujo.ficha(lote, esc) : '';   // ✏️ Dibujar parte (src/mapa/manto_dibujo_ui.js)
        if (!v) return (lote && lote.c === '4' ? '<div class="texto-f">Todavía no se ha revisado con la ortofoto: el dibujo es el del Mapa rápido.</div>' : '') + dib;
        return '<div class="mv-ficha"><div class="mv-nota mv-' + v.e + '">' + (v.n ? '<b>Parte nueva, antes no estaba pintada.</b> ' : '') + esc(v.t) + '</div>' +
            '<div class="mv-areas"><span><small>Según la descripción</small><b>' + (v.d ? num(v.d) + ' m²' : '—') + '</b></span>' +
            '<span><small>Dibujado antes</small><b>' + (v.h ? num(v.h) + ' m²' : 'Sin dibujo') + '</b></span>' +
            '<span><small>' + (v.e === 'sin_dibujo' ? 'Zona de referencia' : 'Dibujado ahora') + '</small><b>' + num(v.a) + ' m²</b></span></div>' +
            '<small class="mv-pie">Propuesta. Base: ' + esc(v.f) + '.</small>' + dib + '</div>';
    }
    function contar(lista) {
        var c = { clara: 0, confirmar: 0, sin_dibujo: 0 };
        lista.forEach(function (x) { c[x.e]++; });
        return c;
    }

    // Barra de Manto Verde. api: { map, asegurar(c, fn), prender(c), capas(mr), resaltar(mr), decodificar, L, toast }
    function iniciar(api) {
        raiz.MantoVerde.api = api;   // para ✏️ Dibujar parte (src/mapa/manto_dibujo_ui.js)
        raiz.dispatchEvent(new Event('manto-listo'));
        var barra = document.getElementById('manto-barra'), D = raiz.mantoResumen;
        if (!barra || !D) return;
        var cuenta = contar(D.revisadas), turno = {}, antes = null;
        barra.innerHTML = '<span class="mv-titulo">🌱 <b>Manto Verde</b> <span class="mv-largo">Cuadrilla ' + D.cuadrilla + ' · ' + D.revisadas.length + ' de ' + D.total + ' revisadas</span><span class="mv-corto">' + D.revisadas.length + '/' + D.total + '</span></span>' +
            Object.keys(ESTADOS).map(function (k) {
                var e = ESTADOS[k];
                return '<button type="button" class="mv-chip" data-mv="' + k + '" title="' + e.titulo + '. Toque para ir a la siguiente"' + (cuenta[k] ? '' : ' disabled') + '><i style="background:' + e.color + ';border-color:' + e.borde + '"></i>' + e.nombre + ' <b>' + cuenta[k] + '</b></button>';
            }).join('') +
            '<span class="mv-clave" title="Lo que antes no estaba pintado"><i></i>Parte nueva</span>' +
            '<button type="button" class="mv-chip" data-mv-antes aria-pressed="false" title="Muestra encima el contorno que tiene hoy el Mapa rápido">◫ Ver el dibujo anterior</button>';
        barra.addEventListener('click', function (ev) {
            var b = ev.target.closest('button');
            if (!b) return;
            if (b.hasAttribute('data-mv-antes')) {
                if (antes) { api.map.removeLayer(antes); antes = null; }
                else api.asegurar(D.cuadrilla, function () {
                    if (antes) return;
                    antes = api.L.layerGroup((raiz.mantoAntes || []).map(function (g) {
                        return api.L.polygon(g.map(function (pol) { return pol.map(api.decodificar); }), { color: '#e879f9', weight: 3, fill: false, interactive: false });
                    })).addTo(api.map);
                });
                b.setAttribute('aria-pressed', String(!!antes));
                return;
            }
            var k = b.dataset.mv, lista = D.revisadas.filter(function (x) { return x.e === k; });
            if (!lista.length) return;
            turno[k] = turno[k] == null ? 0 : (turno[k] + 1) % lista.length;
            var x = lista[turno[k]];
            api.prender(D.cuadrilla);
            api.asegurar(D.cuadrilla, function () {
                var caja = api.L.latLngBounds([]);
                api.capas(x.m).forEach(function (c) { caja.extend(c.getBounds()); });
                if (!caja.isValid()) return;
                api.map.closePopup();
                api.map.fitBounds(caja, { padding: [40, 40], maxZoom: 19 });
                api.toast(ESTADOS[k].icono + ' ' + (x.l ? 'Lote ' + x.l + ' · ' : '') + x.m + ' (' + (turno[k] + 1) + ' de ' + lista.length + '). Toque el lote para ver el motivo.');
            });
        });
    }
    raiz.MantoVerde = { ESTADOS: ESTADOS, clave: clave, archivo: archivo, soloVerdes: soloVerdes, estilo: estilo, resumen: resumen, ficha: ficha, contar: contar, iniciar: iniciar };
    if (raiz.MapaModos) soloVerdes(raiz.MapaModos);
})(typeof window !== 'undefined' ? window : this);
