// 🌱 Manto Verde (manto_verde.html): el Mapa rápido solo con zonas verdes y con los lotes redibujados según su descripción.
// La página sale de mapa_rapido.html con tools/generar_manto_verde.mjs; aquí va solo lo propio de Manto Verde.
// Los dibujos y textos son una propuesta (los edita src/mapa/manto_editor_ui.js): no cambian los lotes, las áreas ni los descuentos de las demás secciones.
// Va compilado con la página y antes que main.js. Suelto en public/js, el equipo guardaba el viejo y la página nueva se
// quedaba en «Cargando…». Se prueba en tests/manto_verde.test.mjs.
(function (raiz) {
    var ESTADOS = {
        revisar: { icono: '⚪', nombre: 'Sin revisar', titulo: 'Con el dibujo del Mapa rápido, organizado por secciones', borde: '#475569', color: '#cbd5e1' },
        clara: { icono: '🟢', nombre: 'Clara', titulo: 'La descripción y la foto coinciden', borde: '#14532d', color: '#22c55e' },
        confirmar: { icono: '🟡', nombre: 'Por confirmar', titulo: 'Dibujada, pero algo se debe confirmar en campo', borde: '#854d0e', color: '#facc15' },
        sin_dibujo: { icono: '🔴', nombre: 'Por definir', titulo: 'La descripción no alcanza para saber qué parte es del lote', borde: '#991b1b', color: '#ef4444' }
    };
    // Aquí solo se verifican polígonos y descripciones (31/12/2026): del panel quedan las cuadrillas, las capas de límites y el catastro
    var SECCIONES = ['cuad', 'capas', 'predios', 'ajustes'], CAPAS = ['comunas', 'zonas', 'tentativos'];
    // Lo que pudo quedar prendido en este equipo cuando la página lo tenía
    var APAGADAS = ['manto_vencidos', 'manto_especiales', 'manto_tramos', 'manto_guia', 'manto_modo_guardado'];
    function apagada(k) { return APAGADAS.indexOf(k) !== -1; }

    // Preferencias aparte: prender o apagar algo aquí no cambia cómo abre el Mapa rápido
    function clave(k) { return String(k).replace(/^rapido_/, 'manto_'); }
    function archivo(nombre) { return String(nombre).replace(/^lotes_(\d+)$/, 'manto_$1'); }

    // Siempre en 🌿 Césped, sin el selector de modo ni lo de aseo
    function soloVerdes(MM) {
        MM.valido = function () { return 'cesped'; };
        MM.deEnlace = function () { return 'cesped'; };
        MM.veSeccion = function (m, id) { return SECCIONES.indexOf(id) !== -1; };
        MM.veCapa = function (m, k) { return CAPAS.indexOf(k) !== -1; };
        MM.veHerramienta = function () { return false; };
        return MM;
    }

    // Estilo del lote: el de su cuadrilla si no se ha revisado; si ya se revisó, el color de su estado (lo nuevo, con borde blanco punteado)
    function estilo(lote, base) {
        var v = lote && lote.v, e = v && v.e !== 'revisar' && ESTADOS[v.e];
        if (!e) return base;
        return { color: v.n ? '#ffffff' : e.borde, weight: v.n ? 3 : 2, opacity: 1, dashArray: v.n ? '7 5' : null, fillColor: e.color, fillOpacity: v.e === 'sin_dibujo' ? .25 : .5 };
    }
    function num(n) { return Number(n || 0).toLocaleString('es-CO'); }
    function resumen(v) { return v && ESTADOS[v.e] ? ESTADOS[v.e].icono + ' ' + ESTADOS[v.e].nombre : 'Sin revisar'; }

    // ---------- Los lotes: los del archivo (base) y, encima, los que editó el equipo (docs: filas de manto_lotes) ----------
    var base = {}, docs = {}, archivos = {}, porMr = null;
    function lista() { return (raiz.mantoResumen && raiz.mantoResumen.lotes) || []; }
    function resumenDe(mr) {
        if (!porMr) { porMr = {}; lista().forEach(function (x) { porMr[x.m] = x; }); }
        return porMr[mr] || null;
    }
    function cuadrillas() { var o = {}; lista().forEach(function (x) { if (/^\d+$/.test(x.c)) o[x.c] = 1; }); return Object.keys(o).sort(function (a, b) { return a - b; }); }
    function cuadrillaDe(mr) { var b = base[mr], r = resumenDe(mr); return b && b.lotes.length ? b.c : r ? r.c : ''; }
    function copia(p) { var o = {}; Object.keys(p).forEach(function (k) { o[k] = p[k]; }); return o; }
    // La página llama aquí al cargar cada cuadrilla. Las secciones sin dibujo no van al mapa
    function recibir(c, datos) {
        if (datos.listo) return datos;
        var t = datos.t, sueltos = [], mrs = {};
        datos.lotes.forEach(function (p) {
            ['d', 's', 'f', 'k', 'x'].forEach(function (k) { if (typeof p[k] === 'number') p[k] = t[p[k]]; });
            var mr = String(p.m || '').toUpperCase();
            if (!mr || !/^\d+$/.test(c)) return sueltos.push(p);
            if (!mrs[mr]) { mrs[mr] = 1; base[mr] = { c: c, lotes: [] }; }
            base[mr].lotes.push(p);
        });
        archivos[c] = 1;
        if (raiz.MantoEditor) raiz.MantoEditor.cargada(c);
        return { t: [], lotes: Object.keys(mrs).reduce(function (a, mr) { return a.concat(lotesDe(mr)); }, sueltos) };
    }
    function contrato(mr) { var b = base[mr], p = b && b.lotes[0]; return (p && p.v && p.v.d) || (b && b.d) || 0; }
    function areaPlana(g) {
        var KY = 0.1111949, KX = KY * Math.cos(6.28 * Math.PI / 180), s = 0;
        g.forEach(function (pol) { pol.forEach(function (r, i) {
            var x = 0, y = 0, a = 0;
            for (var k = 2; k < r.length; k += 2) { var nx = x + r[k], ny = y + r[k + 1]; a += x * ny - nx * y; x = nx; y = ny; }
            s += (i ? -1 : 1) * Math.abs(a) / 2 * KX * KY;
        }); });
        return s;
    }
    // Los polígonos de una microrruta como los pinta la página (uno por sección con dibujo)
    function lotesDe(mr) {
        var b = base[mr] || { lotes: [] }, d = docs[mr];
        if (!d) return b.lotes.filter(function (p) { return p.g.length; }).map(copia);
        var r = resumenDe(mr) || {}, p0 = b.lotes[0] || { l: r.l || 'NA', m: mr, c: d.cuadrilla }, v0 = p0.v || {}, total = Math.round(d.secciones.reduce(function (a, s) { return a + areaPlana(s.g); }, 0));
        // Sin ninguna sección dibujada se conserva el punto aproximado: si no, el lote desaparecería del mapa
        if (!total) return b.lotes.filter(function (p) { return p.u && p.g.length; }).map(function (p) {
            var q = copia(p);
            q.s = d.descripcion; q.d = d.direccion; q.v = { e: d.estado, t: d.nota, f: '', a: 0, h: v0.h, d: contrato(mr), q: d.quien || 'el equipo', z: d.actualizado, k: d.secciones.length };
            return q;
        });
        return d.secciones.map(function (s, i) {
            var q = copia(p0);
            delete q.u; delete q.x;
            q.s = d.descripcion; q.d = d.direccion; q.g = s.g; q.o = i + 1; q.i = s.id; q.a = String(Math.round(areaPlana(s.g)));
            if (s.nombre) q.r = s.nombre;
            if (s.texto) q.x = s.texto;
            q.v = { e: d.estado, t: d.nota, f: '', a: total, h: v0.h, d: contrato(mr), q: d.quien || 'el equipo', z: d.actualizado, k: d.secciones.length };
            return q;
        }).filter(function (q) { return q.g.length; });
    }
    // El lote del archivo como documento editable. Lo de punto aproximado no es un dibujo del lote
    function docBase(mr) {
        var b = base[mr] || { lotes: [] }, p = b.lotes[0] || {}, v = p.v || {};
        return { mr: mr, cuadrilla: cuadrillaDe(mr), descripcion: p.s || b.s || '', direccion: p.d || b.dir || '', estado: v.e || 'revisar', nota: v.t || '', dibujos: [],
            secciones: b.lotes.filter(function (q) { return !q.u; }).map(function (q) { return { id: 'b' + q.o, nombre: q.v && q.v.n ? 'Parte nueva' : '', texto: q.x || '', g: JSON.parse(JSON.stringify(q.g)) }; }) };
    }
    // Texto de la plantilla oficial para un lote que no está en el mapa
    function sinPoligono(mr, fila) { base[mr] = { c: String(fila[0]), lotes: [], s: String(fila[3] || ''), dir: String(fila[4] || ''), d: Number(fila[5]) || 0 }; }

    // Cuerpo de la sección de la ficha. esc: el de la página
    function ficha(lote, esc) {
        var v = lote && lote.v;
        var dib = raiz.MantoDibujo ? raiz.MantoDibujo.ficha(lote, esc) : '';   // lo de ✏️ Dibujar parte (src/mapa/manto_dibujo_ui.js)
        if (!v) return dib;
        var mr = esc(String(lote.m || '').toUpperCase()), n = v.k || (base[mr] ? base[mr].lotes.length : 0), id = esc(lote.i || (lote.o ? 'b' + lote.o : ''));
        // El dato que se verifica va primero y grande: lo dibujado, contra lo del contrato y lo de antes
        return '<div class="mv-ficha">' +
            '<div class="mv-areas"><span class="mv-grande"><small>' + (v.e === 'sin_dibujo' ? 'Zona de referencia' : 'Dibujado ahora') + '</small><b>' + (v.a ? num(v.a) + ' m²' : '—') + '</b></span>' +
            '<span><small>Según la descripción</small><b>' + (v.d ? num(v.d) + ' m²' : '—') + '</b></span>' +
            '<span><small>Dibujado antes</small><b>' + (v.h ? num(v.h) + ' m²' : 'Sin dibujo') + '</b></span></div>' + (lote.o ? '<div class="mv-sec">Sección ' + lote.o + (n ? ' de ' + n : '') + (lote.r ? ' · ' + esc(lote.r) : '') + '</div>' : '') +
            '<div class="mv-bot"><button type="button" class="boton secundario" data-mve-ed="' + mr + '">✏️ Editar textos</button>' +
            '<button type="button" class="boton secundario" data-mve-ed="' + mr + '" data-mapa="1" data-sec="' + id + '">🗺 Editar dibujo</button>' +
            '<button type="button" class="boton secundario" data-mve-completa="' + mr + '">📄 Descripción completa</button></div>' +
            (v.t || v.n ? '<div class="mv-nota mv-' + v.e + '">' + (v.n ? '<b>Parte nueva, antes no estaba pintada.</b> ' : '') + esc(v.t || '') + '</div>' : '') +
            '<small class="mv-pie">' + (v.q ? '✏️ Editado por ' + esc(v.q) + '.' : v.f ? 'Propuesta. Base: ' + esc(v.f) + '.' : 'Sin editar: es el dibujo del Mapa rápido, organizado por secciones.') + '</small>' + dib + '</div>';
    }
    function contar(l) {
        var c = { revisar: 0, clara: 0, confirmar: 0, sin_dibujo: 0 };
        l.forEach(function (x) { if (x.e in c) c[x.e]++; });
        return c;
    }

    // ---------- La barra: cuadrilla, cuántos van en cada estado, lista y documento ----------
    // api: { map, asegurar(c, fn), prender(c), solo(cs), activas(), capas(mr), reponer(mr, lotes), decodificar, L, toast }
    var editados = {}, pintarBarra = function () {};
    function estados(e) { editados = e; pintarBarra(); }
    function estadoDe(x) { return editados[x.m] ? editados[x.m].estado : x.e; }
    function ir(mr, aviso) {
        var api = raiz.MantoVerde.api, c = cuadrillaDe(mr);
        if (!c) return;
        api.prender(c);
        api.asegurar(c, function () {
            var caja = api.L.latLngBounds([]), cs = api.capas(mr), x = resumenDe(mr) || {};
            cs.forEach(function (p) { caja.extend(p.getBounds()); });
            if (!caja.isValid()) return api.toast(mr + ' no tiene polígono en el mapa.');
            api.map.closePopup();
            api.map.fitBounds(caja, { padding: [40, 40], maxZoom: 19 });
            api.toast(aviso || (x.l ? 'Lote ' + x.l + ' · ' : '') + mr + '. Toque el lote para verlo o editarlo.');
        });
    }
    // 🌙 Modo nocturno: cambia y dice cómo quedó (la página lo guarda en manto_noche)
    function esNoche() { return document.body.classList.contains('noche'); }
    function noche() { return document.body.classList.toggle('noche'); }
    // El panel principal cuando va en columna sobre el mapa (computador); si no, null
    function panel() {
        var b = document.getElementById('manto-barra'), e = b && getComputedStyle(b);
        return e && e.position === 'absolute' && e.visibility !== 'hidden' && e.display !== 'none' && b.firstChild ? b : null;
    }
    function iniciar(api) {
        raiz.MantoVerde.api = api;   // para el editor y ✏️ Dibujar parte (src/mapa/)
        raiz.dispatchEvent(new Event('manto-listo'));
        var barra = document.getElementById('manto-barra'), D = raiz.mantoResumen;
        if (!barra || !D) return;
        var turno = {}, antes = null, todas = cuadrillas();
        function vistas() { return api.activas().filter(function (c) { return todas.indexOf(c) !== -1; }); }
        function deAqui() { var v = vistas(); return lista().filter(function (x) { return v.indexOf(x.c) !== -1; }).map(function (x) { return { m: x.m, l: x.l, e: estadoDe(x), p: x.p }; }); }
        barra.innerHTML = '<div class="mv-hero"><small>🌱 Manto Verde · revisados</small><b></b> <span></span><progress aria-label="Lotes revisados"></progress></div>' +
            '<select id="mv-cuad" aria-label="Cuadrilla que se ve en el mapa"><option value="" hidden>Varias</option><option value="todas">Todas</option>' + todas.map(function (c) { return '<option value="' + c + '">Cuadrilla ' + c + '</option>'; }).join('') + '</select><div class="mv-chips">' +
            Object.keys(ESTADOS).map(function (k) {
                var e = ESTADOS[k];
                return '<button type="button" class="mv-chip" data-mv="' + k + '" title="' + e.titulo + '. Toque para ir al siguiente"><i style="background:' + e.color + ';border-color:' + e.borde + '"></i>' + e.nombre + ' <b></b></button>';
            }).join('') +
            '<span class="mv-clave" title="Lo que antes no estaba pintado"><i></i>Parte nueva</span>' +
            '<button type="button" class="mv-chip" data-mv-antes aria-pressed="false" title="Muestra encima el contorno que tiene hoy el Mapa rápido">◫ Ver el dibujo anterior</button></div>';
        // 📋 Lotes y ⬇️ Excel, en la barra de herramientas
        document.getElementById('nav-mapa').addEventListener('click', function (ev) {
            var b = ev.target.closest('[data-mv-lista], [data-mv-excel]');
            if (!b) return;
            if (document.body.classList.contains('mvd-dibujando')) return api.toast('Hay un dibujo abierto: guárdelo o cancélelo primero.');
            if (!raiz.MantoEditor) return api.toast('Todavía está cargando… intente en un momento.');
            if (b.hasAttribute('data-mv-excel')) raiz.MantoEditor.documento(); else raiz.MantoEditor.lista();
        });
        var sel = barra.querySelector('#mv-cuad'), reloj = 0;
        pintarBarra = function () {
            var v = vistas(), cuenta = contar(deAqui());
            var total = deAqui().length, hechos = total - cuenta.revisar, hero = barra.querySelector('.mv-hero'), p = hero.querySelector('progress');
            hero.querySelector('b').textContent = num(hechos); hero.querySelector('span').textContent = 'de ' + num(total); p.max = total || 1; p.value = hechos;
            sel.value = v.length === 1 ? v[0] : v.length === todas.length ? 'todas' : '';
            barra.querySelectorAll('[data-mv]').forEach(function (b) { b.querySelector('b').textContent = num(cuenta[b.dataset.mv]); b.disabled = !cuenta[b.dataset.mv]; });
        };
        pintarBarra();
        // Las cuadrillas también se prenden y apagan en Capas
        api.map.on('layeradd layerremove', function () { clearTimeout(reloj); reloj = setTimeout(pintarBarra, 200); });
        sel.addEventListener('change', function () {
            if (document.body.classList.contains('mvd-dibujando')) { pintarBarra(); return api.toast('Hay un dibujo abierto: guárdelo o cancélelo primero.'); }
            api.map.closePopup(); document.getElementById('ficha-cerrar').click();
            api.solo(sel.value === 'todas' ? todas : [sel.value]); turno = {}; quitarAntes(); pintarBarra(); });
        function quitarAntes() { if (antes) api.map.removeLayer(antes); antes = null; barra.querySelector('[data-mv-antes]').setAttribute('aria-pressed', 'false'); }
        barra.addEventListener('click', function (ev) {
            var b = ev.target.closest('button');
            if (!b) return;
            if (document.body.classList.contains('mvd-dibujando') && !b.hasAttribute('data-mv-antes')) return api.toast('Hay un dibujo abierto: guárdelo o cancélelo primero.');
            if (b.hasAttribute('data-mv-antes')) {
                if (antes) return quitarAntes();
                antes = api.L.layerGroup().addTo(api.map);
                b.setAttribute('aria-pressed', 'true');
                var grupo = antes;
                vistas().forEach(function (c) { api.asegurar(c, function () {
                    if (antes !== grupo) return;
                    ((raiz.mantoAntes || {})[c] || []).forEach(function (g) {
                        api.L.polygon(g.map(function (pol) { return pol.map(api.decodificar); }), { color: '#e879f9', weight: 3, fill: false, interactive: false }).addTo(grupo);
                    });
                }); });
                return;
            }
            var k = b.dataset.mv, l = deAqui().filter(function (x) { return x.e === k && x.p; });
            if (!l.length) return api.toast('Los de ese estado no tienen polígono: búsquelos en Lotes.');
            turno[k] = turno[k] == null ? 0 : (turno[k] + 1) % l.length;
            var x = l[turno[k]];
            ir(x.m, ESTADOS[k].icono + ' ' + (x.l ? 'Lote ' + x.l + ' · ' : '') + x.m + ' (' + (turno[k] + 1) + ' de ' + l.length + '). Toque el lote para verlo o editarlo.');
        });
    }
    raiz.MantoVerde = { ESTADOS: ESTADOS, clave: clave, apagada: apagada, archivo: archivo, soloVerdes: soloVerdes, estilo: estilo, resumen: resumen, ficha: ficha, contar: contar, iniciar: iniciar, esNoche: esNoche, noche: noche, panel: panel,
        docs: docs, recibir: recibir, lotesDe: lotesDe, docBase: docBase, sinPoligono: sinPoligono, contrato: contrato, cuadrillaDe: cuadrillaDe, cuadrillas: cuadrillas, lista: lista, resumenDe: resumenDe,
        estados: estados, ir: ir, cargadas: function () { return Object.keys(archivos); } };
    if (raiz.MapaModos) soloVerdes(raiz.MapaModos);
})(typeof window !== 'undefined' ? window : this);
