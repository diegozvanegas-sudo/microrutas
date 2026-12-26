/* global L -- Leaflet: lo carga analisis.html con <script src="js/leaflet.js"> antes de este módulo */
// analisis.html: 📐 Análisis de lotes (menú Más). ¿La delimitación de cada polígono cumple con su descripción?
// Los datos los calcula tools/generar_analisis_lotes.mjs (public/data/analisis/); la clasificación está en analisis.js y
// los gráficos en graficos.js. Lo único que guarda en la base es la marca «🔎 Mi revisión» de cada polígono (tabla
// lotes_revisados, 0035): si no hay sesión o falta la tabla, la marca no aparece y lo demás funciona igual.
// Preferencias del equipo («analisis_pref»): los límites, la revisión elegida, la vista y el orden. Los demás filtros
// empiezan vacíos cada vez que se abre.
import { textoError } from '../errores.js';
import { comoMover } from '../movimiento.js';
import '../subsanaciones/estilos.css';
import './estilos.css';
import { iniciarEncabezado } from '../encabezado.js';
import { supabase, configurado } from '../supabase.js';
import { asegurarSesion, cerrarSesion, aplicarPermisos, permitida } from '../sesion.js';
import { $, toast } from '../subsanaciones/ui.js';
import { esc, hoy } from '../subsanaciones/util.js';
import { UMBRALES, ESTADOS, NOMBRE_ESTADO, ICONO, REVISIONES, MOTIVOS, MOTIVO_ESTADO, limites, clasificar, estadoDe, filtrar, contar,
    porGrupo, histograma, distanciaPrincipal, percentiles, porMicrorruta, filasExcel, areaComparada, fueraDeLaCiudad, MARCAS, marcaDe, contarMarcas } from './analisis.js';
import { COLOR, leyenda, barrasApiladas, barrasMotivos, histogramaDistancia, dispersionArea, escalaDispersion, cajasAncho } from './graficos.js';

var PREF = 'analisis_pref', POR_PAGINA = 40, MAX_PUNTOS = 3000;
var pref = leer(PREF, {}) || {};
var u = limites(pref.u);
var datos = null, lista = [], filtrada = [], pagina = 0;
var f = { revision: pref.revision || 'general', zona: '', cuad: '', motivo: '', texto: '', revisar: false, estado: '', tipo: '', dist: null, marca: '' };
var vista = pref.vista || 'graficos', orden = pref.orden || 'estado';
var mapa = null, capaPuntos = null, fondoActual = null, fichaMapa = null, fichaCapa = null, fichaI = -1, geoms = {};
var puntosDisp = [];
var hayMarcas = false, guardando = false; // hayMarcas: hay sesión y la tabla lotes_revisados responde

function leer(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
function guardarPref() {
    pref = { u: u, revision: f.revision, vista: vista, orden: orden };
    try { localStorage.setItem(PREF, JSON.stringify(pref)); } catch (e) { /* sin espacio: queda en memoria */ }
}
function n(v) { return Math.round(v).toLocaleString('es-CO'); }
function nombreZona(k) { return k === 'sin' ? 'Sin microrruta' : 'Zona ' + k; }
function nombreCuad(k) { return k === 'sin' ? 'Sin cuadrilla' : 'Cuadrilla ' + k; }
function rotulo(x) { return 'Lote ' + (x.l || '—') + (x.m ? ' · ' + x.m : ''); }

// ---------- Carga ----------
async function cargar() {
    $('estado').textContent = 'Leyendo los lotes y sus medidas…';
    var r;
    try { r = await fetch('data/analisis/lotes.json', { cache: 'no-cache' }); } catch (e) {
        throw new Error('No se pudieron bajar los datos del análisis (sin conexión). Vuelva a intentar con señal.');
    }
    if (!r.ok) throw new Error('Faltan los datos del análisis (data/analisis/lotes.json). En el computador se generan con «node tools/generar_analisis_lotes.mjs» dentro de web/.');
    datos = await r.json();
    lista = datos.lotes.map(function (x, i) { return { x: x, r: null, i: i }; });
    reclasificar();
}
// ---------- 🔎 Mi revisión (lotes_revisados) ----------
function aMarca(fila) {
    return { v: fila.veredicto, nota: fila.nota || '', quien: fila.quien || '', area: fila.area == null ? null : Number(fila.area),
        fecha: fila.actualizado ? new Date(fila.actualizado).toLocaleDateString('es-CO') : '' };
}
async function cargarMarcas() {
    if (!configurado) return;
    var porFid = {}, desde = 0, PASO = 1000;
    for (;;) {
        var res = await supabase.from('lotes_revisados').select('fid, veredicto, nota, area, quien, actualizado').order('fid').range(desde, desde + PASO - 1);
        if (res.error) {
            // Sin la tabla (falta la migración 0035) o sin conexión: se trabaja sin marcas
            console.warn('Mi revisión no disponible:', res.error.message);
            return;
        }
        res.data.forEach(function (fila) { porFid[fila.fid] = aMarca(fila); });
        if (res.data.length < PASO) break;
        desde += PASO;
    }
    lista.forEach(function (it) { it.m = porFid[it.x.f] || null; });
    hayMarcas = true;
}
function reclasificar() { lista.forEach(function (it) { it.r = clasificar(it.x, u); }); }

// ---------- Filtros ----------
function opciones(sel, valores, nombre, actual) {
    var primero = sel.options[0].outerHTML;
    sel.innerHTML = primero + valores.map(function (v) { return '<option value="' + esc(v) + '"' + (String(v) === String(actual) ? ' selected' : '') + '>' + esc(nombre(v)) + '</option>'; }).join('');
}
function prepararFiltros() {
    var zonas = {}, cuads = {};
    lista.forEach(function (it) { if (it.x.z) zonas[it.x.z] = 1; if (it.x.c) cuads[it.x.c] = 1; });
    var num = function (a, b) { return Number(a) - Number(b); };
    opciones($('al-zona'), Object.keys(zonas).sort(num), nombreZona, f.zona);
    opciones($('al-cuad'), Object.keys(cuads).sort(num), nombreCuad, f.cuad);
    opciones($('al-motivo'), Object.keys(MOTIVOS), function (k) { return MOTIVOS[k]; }, f.motivo);
    var rev = $('al-revision');
    rev.innerHTML = rev.options[0].outerHTML + REVISIONES.map(function (r) { return '<option value="' + r[0] + '">' + r[1] + '</option>'; }).join('');
    rev.value = f.revision;
    Object.keys(UMBRALES).forEach(function (k) { $('u-' + k).value = u[k]; });
}
function hayFiltros() { return !!(f.zona || f.cuad || f.motivo || f.texto || f.revisar || f.estado || f.tipo || f.dist || f.marca); }
function textoFiltros() {
    var t = [];
    if (f.estado) t.push(ICONO[f.estado] + ' ' + NOMBRE_ESTADO[f.estado].toLowerCase());
    if (f.tipo) t.push('tipo «' + f.tipo + '»');
    if (f.dist) t.push('a ' + (f.dist[1] == null ? 'más de ' + n(f.dist[0]) : n(f.dist[0]) + '–' + n(f.dist[1])) + ' m de su calle');
    return t.join(' · ');
}
function aplicarFiltro(nuevo) {
    Object.keys(nuevo).forEach(function (k) { f[k] = nuevo[k]; });
    $('al-zona').value = f.zona; $('al-cuad').value = f.cuad; $('al-motivo').value = f.motivo; $('al-revision').value = f.revision;
    $('al-revisar').checked = f.revisar; $('al-texto').value = f.texto; $('al-marca').value = f.marca;
    guardarPref();
    pagina = 0;
    pintar();
}

// ---------- Pintar ----------
function pintar() {
    filtrada = filtrar(lista, f);
    pintarCuenta();
    var t = textoFiltros();
    $('al-cuantos').innerHTML = hayFiltros() ? 'Se ven <b>' + n(filtrada.length) + '</b> de ' + n(lista.length) + ' polígonos' + (t ? ' · ' + esc(t) : '') + '.' : '';
    $('al-limpiar').hidden = !hayFiltros();
    $('al-excel').disabled = !filtrada.length;
    $('al-lim-resumen').textContent = '· calle ' + u.calle + '/' + u.calleDuda + ' m · área ×' + u.area + '/×' + u.areaMal + ' · ancho ' + u.ancho + ' m';
    ['graficos', 'mapa', 'lista', 'mrs'].forEach(function (v) {
        $('vista-' + v).hidden = v !== vista;
        $('tab-' + v).setAttribute('aria-selected', String(v === vista));
    });
    if (vista === 'graficos') pintarGraficos();
    else if (vista === 'mapa') pintarMapa();
    else if (vista === 'lista') pintarLista();
    else pintarMrs();
}

function pintarCuenta() {
    // Los contadores no cuentan el filtro de estado (para poder pasar de uno a otro)
    var base = filtrar(lista, Object.assign({}, f, { estado: '', revisar: false })), c = contar(base, f.revision);
    var dato = function (e, titulo, valor, extra) {
        return '<button type="button" class="al-dato ' + e + '" data-estado="' + e + '" aria-pressed="' + String(f.estado === e) + '">' +
            '<b>' + n(valor) + '</b><span>' + (e === 'todos' ? '' : '<i style="background:' + COLOR[e] + '"></i>' + ICONO[e] + ' ') + titulo + '</span>' +
            '<small>' + extra + '</small></button>';
    };
    var p = function (v) { return c.total ? Math.round(v * 100 / c.total) + ' % del total' : '—'; };
    $('al-cuenta').innerHTML = dato('todos', 'Polígonos', c.total, f.revision === 'general' ? 'las cuatro revisiones' : nombreRevision(f.revision)) +
        ESTADOS.map(function (e) { return dato(e, NOMBRE_ESTADO[e], c[e], p(c[e])); }).join('');
    pintarResumenMarcas();
}
function pintarResumenMarcas() {
    var caja = $('al-marcas-resumen');
    caja.hidden = !hayMarcas;
    if (!hayMarcas) return;
    var m = contarMarcas(filtrar(lista, Object.assign({}, f, { marca: '' }))), rev = m.bien + m.corregir;
    var partes = ['🔎 Ya revisados: <b>' + n(rev + m.cambio) + '</b> (' + n(m.bien) + ' bien · ' + n(m.corregir) + ' por corregir' +
        (m.cambio ? ' · ' + n(m.cambio) + ' con el dibujo cambiado' : '') + ')'];
    if (f.marca !== 'sin' && m.sin + m.cambio) partes.push('<button type="button" data-marca="sin">Ver solo los ' + n(m.sin + m.cambio) + ' sin revisar</button>');
    if (f.marca) partes.push('<button type="button" data-marca="">Ver todos</button>');
    caja.innerHTML = partes.join(' · ');
}
function nombreRevision(k) { var r = REVISIONES.filter(function (x) { return x[0] === k; })[0]; return r ? r[1] : 'Todas'; }

function pintarGraficos() {
    var rev = f.revision, sinEstado = filtrar(lista, Object.assign({}, f, { estado: '', revisar: false }));
    var porRev = REVISIONES.map(function (r) { var c = contar(sinEstado, r[0]); return Object.assign({ clave: r[0], nombre: r[1] }, c); });
    var motivos = {};
    filtrada.forEach(function (it) { it.r.motivos.forEach(function (k) { motivos[k] = (motivos[k] || 0) + 1; }); });
    var items = Object.keys(motivos).map(function (k) { return { clave: k, nombre: MOTIVOS[k], n: motivos[k], e: MOTIVO_ESTADO[k] || 'duda' }; })
        .sort(function (a, b) { return b.n - a.n; });
    var dists = filtrar(lista, Object.assign({}, f, { dist: null })).map(function (it) { return distanciaPrincipal(it.x); });
    var tipos = {};
    filtrar(lista, Object.assign({}, f, { tipo: '' })).forEach(function (it) {
        var x = it.x;
        if (!x.ti) return;
        var t = tipos[x.ti] || (tipos[x.ti] = { tipo: x.ti, forma: x.fo, anchos: [], fuera: 0 });
        t.anchos.push(x.an);
        if (it.r.motivos.indexOf(x.fo === 'angosto' ? 'ancho' : 'angosto') !== -1) t.fuera++;
    });
    var listaTipos = Object.keys(tipos).map(function (k) { var t = tipos[k]; return { tipo: t.tipo, forma: t.forma, n: t.anchos.length, fuera: t.fuera, p: percentiles(t.anchos, [0.1, 0.25, 0.5, 0.75, 0.9]) }; })
        .sort(function (a, b) { return a.forma === b.forma ? b.n - a.n : a.forma === 'angosto' ? -1 : 1; });
    puntosDisp = filtrada.filter(function (it) { return it.x.ac && it.x.a; }).map(function (it) { var c = areaComparada(it.x); return { i: it.i, a: c.a, ac: it.x.ac, e: it.r.area.e, g: c.grupo }; });
    $('vista-graficos').innerHTML =
        barrasApiladas('g-rev', 'Resultado de cada revisión', 'Toque un color para ver esos polígonos en la lista.', porRev, function (g, e) { return { revision: g.clave, estado: e }; }) +
        barrasMotivos('g-motivos', 'Por qué hay que revisarlos', 'Un polígono puede tener varios motivos.', items, function (it) { return { motivo: it.clave }; }) +
        barrasApiladas('g-zona', 'Por zona', 'Resultado de «' + nombreRevision(rev) + '».', porGrupo(sinEstado, function (x) { return x.z; }, rev, nombreZona),
            function (g, e) { return { zona: g.clave === 'sin' ? '' : g.clave, estado: e }; }) +
        barrasApiladas('g-cuad', 'Por cuadrilla', 'Resultado de «' + nombreRevision(rev) + '».', porGrupo(sinEstado, function (x) { return x.c; }, rev, nombreCuad),
            function (g, e) { return { cuad: g.clave === 'sin' ? '' : g.clave, estado: e }; }) +
        histogramaDistancia('g-dist', 'Qué tan lejos queda cada dibujo de sus calles', 'Solo los polígonos cuyas calles están en OpenStreetMap. Toque una columna para ver esos polígonos.',
            histograma(dists), u, function (b) { return { dist: [b.desde, b.hasta] }; }) +
        dispersionArea('g-area', 'Área de campo contra área dibujada', 'Cada punto es un polígono (si el área de campo es la del lote entero, la suma de sus polígonos). Sobre la diagonal las dos áreas coinciden; la franja verde es «cumple» (hasta ×' +
            u.area.toLocaleString('es-CO') + '). Toque un punto para ver su ficha.', puntosDisp, u) +
        cajasAncho('g-ancho', 'Ancho del dibujo según el tipo que dice el texto', 'Un sardinel o separador debería ser una franja angosta; un parque o cancha, no. Toque un tipo para ver sus polígonos.',
            listaTipos, u, function (t) { return { tipo: t.tipo, motivo: t.forma === 'angosto' ? 'ancho' : 'angosto' }; });
}

function chipEstado(e, texto) { return '<span class="al-chip ' + e + '"><i style="background:' + COLOR[e] + '"></i>' + ICONO[e] + ' ' + esc(texto || NOMBRE_ESTADO[e]) + '</span>'; }
var PESO = { mal: 0, duda: 1, nd: 2, ok: 3 };
function ordenar(arr) {
    var rev = f.revision, a = arr.slice();
    var areaR = function (x) { var a = areaComparada(x).a; return x.ac && a ? Math.max(x.ac, a) / Math.min(x.ac, a) : 0; };
    var cmp = {
        estado: function (p, q) { return PESO[estadoDe(p.r, rev)] - PESO[estadoDe(q.r, rev)] || q.r.motivos.length - p.r.motivos.length || (distanciaPrincipal(q.x) || 0) - (distanciaPrincipal(p.x) || 0); },
        calle: function (p, q) { return (distanciaPrincipal(q.x) == null ? -1 : distanciaPrincipal(q.x)) - (distanciaPrincipal(p.x) == null ? -1 : distanciaPrincipal(p.x)); },
        area: function (p, q) { return areaR(q.x) - areaR(p.x); },
        lote: function (p, q) { return String(p.x.l || '').localeCompare(String(q.x.l || ''), 'es', { numeric: true }); },
        mr: function (p, q) { return String(p.x.m || '~').localeCompare(String(q.x.m || '~'), 'es', { numeric: true }); }
    }[orden] || function () { return 0; };
    return a.sort(cmp);
}
function pintarLista() {
    var arr = ordenar(filtrada), total = Math.max(1, Math.ceil(arr.length / POR_PAGINA));
    if (pagina >= total) pagina = total - 1;
    filtrada = arr; // la ficha recorre la lista en este orden (Anterior / Siguiente)
    $('al-orden').value = orden;
    if (!arr.length) {
        $('al-lista').innerHTML = '<div class="al-vacio">Ningún polígono con estos filtros.</div>';
        $('al-paginas').innerHTML = '';
        return;
    }
    $('al-lista').innerHTML = arr.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA).map(function (it, k) {
        var x = it.x, r = it.r, e = estadoDe(r, f.revision);
        return '<article class="al-item ' + e + '" data-pos="' + (pagina * POR_PAGINA + k) + '" tabindex="0" role="button" aria-label="Ver la ficha de ' + esc(rotulo(x)) + '">' +
            '<div class="al-item-cab">' + chipEstado(e) + '<b>' + esc(rotulo(x)) + '</b><span>' + esc([x.z ? 'Zona ' + x.z : '', x.c ? 'Cuadrilla ' + x.c : '', x.k || '', 'fid ' + x.f].filter(Boolean).join(' · ')) + '</span></div>' +
            '<div class="al-item-texto">' + esc(x.t || 'Sin descripción') + '</div>' +
            '<div class="al-item-revs">' + REVISIONES.map(function (v) { return '<span class="al-mini ' + r[v[0]].e + '" title="' + esc(v[1] + ': ' + r[v[0]].msg) + '">' + ICONO[r[v[0]].e] + ' ' + esc(v[1]) + '</span>'; }).join('') + '</div>' +
            (marcaDe(it) ? '<div class="al-item-revs"><span class="al-mini al-revisado ' + ({ bien: 'ok', corregir: 'mal', cambio: 'duda' })[marcaDe(it)] + '" title="' + esc((it.m.nota ? it.m.nota + ' · ' : '') + it.m.quien + ' · ' + it.m.fecha) + '">' + esc(MARCAS[marcaDe(it)]) + '</span></div>' : '') +
            (r.motivos.length ? '<div class="al-item-motivos">' + r.motivos.map(function (m) { return esc(MOTIVOS[m]); }).join(' · ') + '</div>' : '') +
            '</article>';
    }).join('');
    $('al-paginas').innerHTML = total > 1 ? '<button type="button" class="secundario" data-pag="-1"' + (pagina ? '' : ' disabled') + '>◀ Anteriores</button>' +
        '<span>Página ' + (pagina + 1) + ' de ' + total + ' · ' + n(arr.length) + ' polígonos</span>' +
        '<button type="button" class="secundario" data-pag="1"' + (pagina + 1 < total ? '' : ' disabled') + '>Siguientes ▶</button>' : '';
}

function pintarMrs() {
    var filas = porMicrorruta(filtrada, datos.mrs, f.revision).sort(function (a, b) { return (b.r || 0) - (a.r || 0); });
    if (!filas.length) { $('al-mrs').innerHTML = '<div class="al-vacio">Ninguna microrruta con estos filtros.</div>'; return; }
    var e = function (r) { return r == null ? 'nd' : r <= u.area ? 'ok' : r <= u.areaMal ? 'duda' : 'mal'; };
    $('al-mrs').innerHTML = leyenda(['ok', 'duda', 'mal', 'nd']) + '<div class="al-tabla-scroll"><table class="al-tabla"><thead><tr><th>Microrruta</th><th>Zona</th><th>Cuad.</th><th class="num">Polígonos</th>' +
        '<th class="num">Área programada</th><th class="num">Área dibujada</th><th>Diferencia</th><th class="num">Por revisar</th></tr></thead><tbody>' +
        filas.slice(0, 400).map(function (c) {
            return '<tr data-mr="' + esc(c.m) + '" tabindex="0"><td><b>' + esc(c.m) + '</b></td><td>' + esc(c.z || '') + '</td><td>' + esc(c.c || '') + '</td><td class="num">' + n(c.n) + '</td>' +
                '<td class="num">' + (c.ap ? n(c.ap) + ' m²' : '—') + '</td><td class="num">' + n(c.ad) + ' m²</td>' +
                '<td>' + chipEstado(e(c.r), c.r == null ? 'Sin dato' : '×' + c.r.toLocaleString('es-CO', { maximumFractionDigits: 1 }) + (c.ad > c.ap ? ' más dibujo' : ' menos dibujo')) + '</td>' +
                '<td class="num">' + (c.mal + c.duda ? n(c.mal + c.duda) : '—') + '</td></tr>';
        }).join('') + '</tbody></table></div>' + (filas.length > 400 ? '<p class="sub">Se muestran las 400 que más se separan de ' + n(filas.length) + '. Filtre por zona o cuadrilla para ver las demás.</p>' : '');
}

// ---------- Mapa ----------
var FONDOS = {
    calles: ['https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 21, maxNativeZoom: 19, attribution: '© OpenStreetMap' }],
    satelite: ['https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', { subdomains: '0123', maxZoom: 21, maxNativeZoom: 20, attribution: 'Imágenes © Google' }],
    orto: ['https://www.medellin.gov.co/servidormapas/rest/services/ServiciosCiudad/IMAGEN_WEBM/MapServer/tile/{z}/{y}/{x}', { maxZoom: 21, maxNativeZoom: 21, attribution: 'Ortofoto © Alcaldía de Medellín' }]
};
function hayLeaflet() { return typeof L !== 'undefined' && !!L.map; }
function ponerFondo(m, actual, nombre) {
    if (actual) m.removeLayer(actual);
    var fd = FONDOS[nombre] || FONDOS.calles;
    return L.tileLayer(fd[0], fd[1]).addTo(m);
}
function pintarMapa() {
    if (!hayLeaflet()) { $('al-mapa').innerHTML = '<div class="al-vacio">No se pudo cargar el mapa (Leaflet). Recargue la página con señal.</div>'; return; }
    if (!mapa) {
        mapa = L.map('al-mapa', { preferCanvas: true, maxZoom: 21 }).setView([6.25, -75.58], 12);
        fondoActual = ponerFondo(mapa, null, $('al-fondo').value);
        capaPuntos = L.layerGroup().addTo(mapa);
        $('al-fondo').onchange = function () { fondoActual = ponerFondo(mapa, fondoActual, this.value); };
    }
    setTimeout(function () { mapa.invalidateSize(); }, 0);
    capaPuntos.clearLayers();
    // Primero los que no cumplen: si hay más de MAX_PUNTOS, se ven los que importan
    var arr = filtrada.slice().sort(function (p, q) { return PESO[estadoDe(p.r, f.revision)] - PESO[estadoDe(q.r, f.revision)]; }).slice(0, MAX_PUNTOS);
    var renderer = L.canvas({ padding: 0.3 }), limites = [];
    arr.slice().reverse().forEach(function (it) {
        if (!it.x.p) return;
        var e = estadoDe(it.r, f.revision);
        var c = L.circleMarker(it.x.p, { renderer: renderer, radius: e === 'ok' ? 4 : 6, color: '#fff', weight: 2, fillColor: COLOR[e], fillOpacity: 0.95 });
        c.bindTooltip(esc(rotulo(it.x)) + ' · ' + ICONO[e] + ' ' + NOMBRE_ESTADO[e], { direction: 'top' });
        c.on('click', function () { abrirFicha(filtrada.indexOf(it)); });
        c.addTo(capaPuntos);
        if (!fueraDeLaCiudad(it.x)) limites.push(it.x.p); // los sueltos lejos no estiran el encuadre
    });
    $('al-leyenda-mapa').innerHTML = leyenda() + (filtrada.length > MAX_PUNTOS ? '<span class="sub">Se ven ' + n(MAX_PUNTOS) + ' de ' + n(filtrada.length) + ' (los que no cumplen primero).</span>' : '');
    if (limites.length) mapa.fitBounds(limites, { padding: [20, 20], maxZoom: 17 });
}

// ---------- Ficha ----------
function decodificar(polys) {
    return polys.map(function (pol) {
        return pol.map(function (r) {
            var out = [], x = 0, y = 0;
            for (var i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; out.push([y / 1e6, x / 1e6]); }
            return out;
        });
    });
}
async function formaDe(x) {
    var c = x.c || 'sin';
    if (!geoms[c]) {
        geoms[c] = fetch('data/analisis/geom_' + encodeURIComponent(c) + '.json').then(function (r) { if (!r.ok) throw new Error('sin forma'); return r.json(); })
            .catch(function (e) { delete geoms[c]; throw e; });
    }
    var g = await geoms[c];
    return g[x.f] ? decodificar(g[x.f]) : null;
}
async function abrirFicha(pos) {
    var it = filtrada[pos];
    if (!it) return;
    fichaI = pos;
    var x = it.x, r = it.r;
    $('fi-titulo').textContent = '📐 ' + rotulo(x);
    $('fi-sub').textContent = [x.z ? 'Zona ' + x.z : 'Sin microrruta', x.c ? 'Cuadrilla ' + x.c : '', x.k || '', 'fid ' + x.f, (pos + 1) + ' de ' + n(filtrada.length) + ' en la lista'].filter(Boolean).join(' · ');
    $('fi-texto').textContent = x.t || 'Sin descripción en la capa.';
    $('fi-revisiones').innerHTML = '<div class="al-fi-general">' + chipEstado(r.e, 'En general: ' + NOMBRE_ESTADO[r.e]) + '</div>' + REVISIONES.map(function (v) {
        var rv = r[v[0]];
        return '<div class="al-fi-rev ' + rv.e + '"><div class="al-fi-rev-cab"><b>' + esc(v[1]) + '</b>' + chipEstado(rv.e) + '</div><p>' + esc(rv.msg) + '</p></div>';
    }).join('');
    $('fi-ant').disabled = pos <= 0;
    $('fi-sig').disabled = pos >= filtrada.length - 1;
    $('fi-mapa-abrir').href = 'mapa_rapido.html?' + (x.l && !/^n\/?a$/i.test(x.l) ? 'lote=' + encodeURIComponent(x.l) : 'll=' + x.p[0] + ',' + x.p[1]);
    $('fi-mapa-abrir').hidden = !permitida('mapa');
    pintarMarca(it);
    if (!$('dlg-ficha').open) $('dlg-ficha').showModal();
    await pintarFichaMapa(x);
}
async function pintarFichaMapa(x) {
    $('fi-mapa-nota').textContent = '';
    if (!hayLeaflet()) { $('fi-mapa').innerHTML = '<div class="al-vacio">No se pudo cargar el mapa.</div>'; return; }
    if (!fichaMapa) {
        fichaMapa = L.map('fi-mapa', { maxZoom: 21, zoomControl: true });
        ponerFondo(fichaMapa, null, 'satelite');
        fichaCapa = L.layerGroup().addTo(fichaMapa);
    }
    fichaCapa.clearLayers();
    fichaMapa.setView(x.p, 17);
    setTimeout(function () { fichaMapa.invalidateSize(); }, 0);
    var limitesF = [x.p], quien = fichaI;
    (x.ca || []).forEach(function (c) {
        if (c[1] == null || c[2] == null) return;
        var e = c[1] <= u.calle ? 'ok' : c[1] <= u.calleDuda ? 'duda' : 'mal';
        L.polyline([x.p, [c[2], c[3]]], { color: COLOR[e], weight: 2, dashArray: '6 6' }).addTo(fichaCapa);
        L.circleMarker([c[2], c[3]], { radius: 6, color: '#fff', weight: 2, fillColor: COLOR[e], fillOpacity: 1 })
            .bindTooltip(esc(c[0]) + ' · ' + n(c[1]) + ' m', { permanent: true, direction: 'top', className: 'al-tt' }).addTo(fichaCapa);
        limitesF.push([c[2], c[3]]);
    });
    try {
        var forma = await formaDe(x);
        if (quien !== fichaI) return; // ya se pasó a otro lote
        if (forma) {
            var capa = L.polygon(forma, { color: '#2563eb', weight: 3, fillColor: '#60a5fa', fillOpacity: 0.35 }).addTo(fichaCapa);
            limitesF.push(capa.getBounds().getSouthWest(), capa.getBounds().getNorthEast());
        }
    } catch (e) { $('fi-mapa-nota').textContent = 'No se pudo bajar la forma del polígono (sin conexión): se ve solo su centro.'; }
    if (quien !== fichaI) return;
    // El tamaño se vuelve a medir aquí: al crear el mapa la ventana todavía se estaba acomodando (quedaba gris o a medias)
    fichaMapa.invalidateSize();
    fichaMapa.fitBounds(L.latLngBounds(limitesF), { padding: [30, 30], maxZoom: 19 });
    var halladas = (x.ca || []).filter(function (c) { return c[1] != null; }).length;
    if (!$('fi-mapa-nota').textContent) {
        $('fi-mapa-nota').textContent = 'En azul el polígono. ' + (halladas ? 'Las rayas llevan al punto más cercano de cada calle que nombra el texto, según OpenStreetMap.' :
            'Ninguna calle del texto se encontró cerca en OpenStreetMap.');
    }
}
function pintarMarca(it) {
    $('fi-marca').hidden = !hayMarcas;
    if (!hayMarcas) return;
    var k = marcaDe(it), m = it.m;
    $('fi-marca-estado').innerHTML = k ? '<b>' + esc(MARCAS[k]) + '</b> · ' + esc([m.quien, m.fecha].filter(Boolean).join(' · ')) +
        (k === 'cambio' ? ' · el área pasó de ' + n(m.area) + ' a ' + n(it.x.a) + ' m²: vuelva a mirarlo' : '') : 'Sin revisar';
    $('fi-nota').value = m ? m.nota : '';
    $('fi-bien').setAttribute('aria-pressed', String(k === 'bien'));
    $('fi-corregir').setAttribute('aria-pressed', String(k === 'corregir'));
    $('fi-quitar').hidden = !k;
    botonesMarca(false);
}
function botonesMarca(ocupado) {
    guardando = ocupado;
    ['fi-bien', 'fi-corregir', 'fi-quitar', 'fi-nota'].forEach(function (id) { $(id).disabled = ocupado; });
}
// Guarda (o quita, con v = '') la marca del polígono abierto. Si con el filtro que hay deja de verse, se pasa al que
// queda en su lugar (el siguiente).
async function marcar(v) {
    var it = filtrada[fichaI];
    if (!it || guardando) return;
    botonesMarca(true);
    $('fi-marca-estado').textContent = 'Guardando…';
    var x = it.x, res;
    try {
        if (v) {
            res = await supabase.from('lotes_revisados').upsert({ fid: x.f, lote: String(x.l || '').slice(0, 40), mr: String(x.m || '').slice(0, 40),
                veredicto: v, nota: $('fi-nota').value.trim().slice(0, 1000), area: x.a == null ? null : Math.round(x.a * 10) / 10 }, { onConflict: 'fid' })
                .select('fid, veredicto, nota, area, quien, actualizado').single();
        } else {
            res = await supabase.from('lotes_revisados').delete().eq('fid', x.f);
        }
    } catch (e) { res = { error: e }; }
    // Mientras guardaba se pudo pasar a otro polígono (o cerrar la ficha): ese no se repinta ni se cambia por el anterior
    var visto = filtrada[fichaI], sigue = visto === it;
    if (res.error) {
        if (sigue) { botonesMarca(false); pintarMarca(it); }
        toast('No se guardó la marca' + (sigue ? '' : ' de ' + rotulo(x)) + ': ' + textoError(res.error) + '. Revise la conexión y vuelva a intentar.');
        return;
    }
    it.m = v ? aMarca(res.data) : null;
    var antes = fichaI;
    pintar();
    if (!sigue) {
        if (visto) {
            fichaI = filtrada.indexOf(visto);
            $('fi-sub').textContent = $('fi-sub').textContent.replace(/\d[\d.]* de [\d.]+ en la lista/, (fichaI + 1) + ' de ' + n(filtrada.length) + ' en la lista');
            $('fi-ant').disabled = fichaI <= 0;
            $('fi-sig').disabled = fichaI >= filtrada.length - 1;
        }
        toast((v ? 'Guardado: ' + MARCAS[v] : 'Marca quitada') + ' (' + rotulo(x) + ').');
        return;
    }
    var pos = filtrada.indexOf(it);
    if (pos !== -1) { fichaI = pos; pintarMarca(it); $('fi-sub').textContent = $('fi-sub').textContent.replace(/\d[\d.]* de [\d.]+ en la lista/, (pos + 1) + ' de ' + n(filtrada.length) + ' en la lista'); }
    else if (filtrada.length) { toast((v ? 'Guardado: ' + MARCAS[v] : 'Marca quitada') + '. Sigue el siguiente.'); abrirFicha(Math.min(antes, filtrada.length - 1)); return; }
    else { $('dlg-ficha').close(); toast('Guardado. No quedan más en la lista con estos filtros.'); return; }
    toast(v ? 'Guardado: ' + MARCAS[v] : 'Marca quitada.');
}
function cerrarFicha() {
    // Al cerrar se borra lo que se mostró (al volver a abrir no queda mezclado)
    if (fichaCapa) fichaCapa.clearLayers();
    fichaI = -1;
    $('fi-nota').value = ''; $('fi-marca-estado').textContent = '';
    $('fi-revisiones').innerHTML = ''; $('fi-texto').textContent = ''; $('fi-mapa-nota').textContent = '';
}

// ---------- Excel ----------
async function descargarExcel() {
    var b = $('al-excel');
    b.disabled = true; b.textContent = '⏳ Armando el Excel…';
    try {
        var { default: ExcelJS } = await import('exceljs');
        var filas = filasExcel(ordenar(filtrada)), wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Análisis de lotes');
        var cols = Object.keys(filas[0] || { Estado: '' });
        ws.columns = cols.map(function (k) { return { header: k, key: k, width: ({ Detalle: 70, 'Descripción': 60, Motivos: 36 })[k] || Math.max(10, k.length + 2) }; });
        filas.forEach(function (fl) { ws.addRow(fl).alignment = { vertical: 'top', wrapText: true }; });
        ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
        ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF167A55' } };
        ws.views = [{ state: 'frozen', ySplit: 1 }];
        ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
        var lim = wb.addWorksheet('Límites usados');
        lim.addRows([['Límite', 'Valor'], ['Calle: cumple hasta (m)', u.calle], ['Calle: dudoso hasta (m)', u.calleDuda], ['Calles de referencia hasta (m)', u.ref],
            ['Área: cumple hasta (veces)', u.area], ['Área: dudoso hasta (veces)', u.areaMal], ['Área: diferencia mínima (m²)', u.minDif],
            ['Sardinel/separador/andén: ancho hasta (m)', u.ancho], ['Parque/glorieta/cancha: ancho desde (m)', u.anchoMin],
            [], ['Datos generados', (datos.generado || '').slice(0, 10)], ['Calles de OpenStreetMap del', datos.osm || ''], ['Filtro', textoFiltros() || 'ninguno']]);
        lim.getColumn(1).width = 44; lim.getRow(1).font = { bold: true };
        var blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'analisis_lotes_' + hoy() + '.xlsx';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        toast('Excel listo: ' + n(filas.length) + ' polígonos.');
    } catch (e) {
        toast('No se pudo armar el Excel: ' + (e.message || e) + '. Vuelva a intentar.');
    } finally {
        b.textContent = '⬇️ Excel de lo filtrado'; b.disabled = !filtrada.length;
    }
}

// ---------- Tooltip de los gráficos ----------
function prepararTooltip() {
    var tip = $('al-tip'), cont = $('vista-graficos');
    var mostrar = function (texto, ev) {
        tip.textContent = texto; tip.hidden = false;
        var w = tip.offsetWidth, h = tip.offsetHeight;
        tip.style.left = Math.max(8, Math.min(ev.clientX + 12, window.innerWidth - w - 8)) + 'px';
        tip.style.top = Math.max(8, ev.clientY - h - 12) + 'px';
    };
    cont.addEventListener('mousemove', function (ev) {
        var m = ev.target.closest('[data-tip]');
        if (m) return mostrar(m.dataset.tip, ev);
        var p = cercanoDisp(ev);
        if (p) return mostrar(rotulo(lista[p.i].x) + ' · campo ' + n(p.ac) + ' m² · ' + (p.g ? 'el lote entero dibujado ' : 'dibujo ') + n(p.a) + ' m² · ' + ICONO[p.e] + ' ' + NOMBRE_ESTADO[p.e], ev);
        tip.hidden = true;
    });
    cont.addEventListener('mouseleave', function () { tip.hidden = true; });
    cont.addEventListener('click', function (ev) {
        var m = ev.target.closest('[data-filtro]');
        if (m) {
            tip.hidden = true;
            vista = 'lista';
            aplicarFiltro(JSON.parse(m.dataset.filtro));
            $('al-datos').scrollIntoView({ behavior: comoMover(), block: 'start' });
            return;
        }
        var p = cercanoDisp(ev);
        if (p) { var pos = filtrada.findIndex(function (it) { return it.i === p.i; }); if (pos !== -1) abrirFicha(pos); }
    });
    cont.addEventListener('keydown', function (ev) {
        if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches('[data-filtro]') && ev.target.tagName !== 'BUTTON') { ev.preventDefault(); ev.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
    });
}
// El punto de la dispersión más cercano al mouse (a menos de 10 px en pantalla)
function cercanoDisp(ev) {
    var svg = ev.target.closest && ev.target.closest('svg[data-dispersion]');
    if (!svg || !puntosDisp.length) return null;
    var caja = svg.getBoundingClientRect(), esc2 = escalaDispersion(), k = esc2.W / caja.width;
    var mx = (ev.clientX - caja.left) * k, my = (ev.clientY - caja.top) * k, mejor = null, md = (10 * k) * (10 * k);
    puntosDisp.forEach(function (p) {
        var dx = esc2.x(p.ac) - mx, dy = esc2.y(p.a) - my, d = dx * dx + dy * dy;
        if (d < md) { md = d; mejor = p; }
    });
    return mejor;
}

// ---------- Arranque ----------
function eventos() {
    $('al-revision').onchange = function () { aplicarFiltro({ revision: this.value }); };
    $('al-zona').onchange = function () { aplicarFiltro({ zona: this.value }); };
    $('al-cuad').onchange = function () { aplicarFiltro({ cuad: this.value }); };
    $('al-motivo').onchange = function () { aplicarFiltro({ motivo: this.value }); };
    $('al-revisar').onchange = function () { aplicarFiltro({ revisar: this.checked, estado: this.checked ? '' : f.estado }); };
    var espera;
    $('al-texto').oninput = function () { var v = this.value; clearTimeout(espera); espera = setTimeout(function () { aplicarFiltro({ texto: v }); }, 200); };
    $('al-limpiar').onclick = function () { aplicarFiltro({ zona: '', cuad: '', motivo: '', texto: '', revisar: false, estado: '', tipo: '', dist: null, marca: '' }); };
    $('al-marca').onchange = function () { aplicarFiltro({ marca: this.value }); };
    $('al-marcas-resumen').addEventListener('click', function (ev) { var b = ev.target.closest('[data-marca]'); if (b) aplicarFiltro({ marca: b.dataset.marca }); });
    $('fi-bien').onclick = function () { marcar('bien'); };
    $('fi-corregir').onclick = function () { marcar('corregir'); };
    $('fi-quitar').onclick = function () { marcar(''); };
    $('al-cuenta').addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-estado]');
        if (!b) return;
        var e = b.dataset.estado;
        aplicarFiltro({ estado: e === 'todos' || e === f.estado ? '' : e, revisar: false });
    });
    ['graficos', 'mapa', 'lista', 'mrs'].forEach(function (v) {
        $('tab-' + v).onclick = function () { vista = v; guardarPref(); pintar(); };
    });
    $('al-orden').onchange = function () { orden = this.value; pagina = 0; guardarPref(); pintar(); };
    $('al-paginas').addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-pag]');
        if (!b) return;
        pagina += Number(b.dataset.pag); pintar();
        $('vista-lista').scrollIntoView({ behavior: comoMover(), block: 'start' });
    });
    var abrirItem = function (ev) { var a = ev.target.closest('[data-pos]'); if (a) abrirFicha(Number(a.dataset.pos)); };
    $('al-lista').addEventListener('click', abrirItem);
    $('al-lista').addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrirItem(ev); } });
    var abrirMr = function (ev) { var tr = ev.target.closest('[data-mr]'); if (tr) { vista = 'lista'; aplicarFiltro({ texto: tr.dataset.mr }); } };
    $('al-mrs').addEventListener('click', abrirMr);
    $('al-mrs').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') abrirMr(ev); });
    // Límites: cambian la clasificación al instante y quedan guardados en el equipo
    var cambioLim;
    Object.keys(UMBRALES).forEach(function (k) {
        $('u-' + k).addEventListener('input', function () {
            clearTimeout(cambioLim);
            cambioLim = setTimeout(function () {
                var nuevo = {};
                Object.keys(UMBRALES).forEach(function (j) { nuevo[j] = $('u-' + j).value; });
                u = limites(nuevo); reclasificar(); guardarPref(); pintar();
            }, 250);
        });
    });
    $('al-lim-defecto').onclick = function () {
        u = limites(UMBRALES);
        Object.keys(UMBRALES).forEach(function (k) { $('u-' + k).value = u[k]; });
        reclasificar(); guardarPref(); pintar(); toast('Límites de siempre.');
    };
    $('al-excel').onclick = descargarExcel;
    $('fi-cerrar').onclick = function () { $('dlg-ficha').close(); };
    $('fi-ant').onclick = function () { abrirFicha(fichaI - 1); };
    $('fi-sig').onclick = function () { abrirFicha(fichaI + 1); };
    $('dlg-ficha').addEventListener('close', cerrarFicha);
    $('dlg-ficha').addEventListener('click', function (ev) { if (ev.target === this) this.close(); });
    prepararTooltip();
}

async function arrancar() {
    iniciarEncabezado();
    if (configurado) {
        var usuario = await asegurarSesion(supabase);
        $('btn-salir').hidden = false;
        $('btn-salir').title = 'Cerrar sesión de ' + usuario.email;
        $('btn-salir').onclick = function () { cerrarSesion(supabase); };
        aplicarPermisos(supabase, usuario).catch(function () {});
    }
    $('btn-recargar').onclick = function () { location.reload(); };
    try { await cargar(); } catch (e) {
        $('estado').innerHTML = '<div class="aviso">' + esc(e.message || String(e)) + '</div>';
        return;
    }
    $('estado').textContent = 'Leyendo las marcas de revisión…';
    await cargarMarcas();
    $('al-marca-caja').hidden = !hayMarcas;
    $('estado').hidden = true;
    $('al-datos').hidden = false;
    $('al-fuente').textContent = 'Datos de la capa de lotes calculados el ' + new Date(datos.generado).toLocaleDateString('es-CO') +
        ' con las calles de OpenStreetMap del ' + datos.osm + '. Si cambia la capa o la programación, se recalculan en el computador con «node tools/generar_analisis_lotes.mjs».';
    // ?vista=lista|mapa|graficos|mrs abre esa pestaña; ?fid=<n> abre la ficha de ese polígono (?lote= o ?mr= filtran la lista)
    var q = new URLSearchParams(location.search);
    if (['graficos', 'mapa', 'lista', 'mrs'].indexOf(q.get('vista')) !== -1) vista = q.get('vista');
    if (q.get('lote') || q.get('mr')) { f.texto = q.get('mr') || q.get('lote'); vista = q.get('vista') ? vista : 'lista'; }
    prepararFiltros();
    $('al-texto').value = f.texto;
    eventos();
    pintar();
    var fid = q.get('fid');
    if (fid) {
        var pos = filtrada.findIndex(function (it) { return String(it.x.f) === fid; });
        if (pos === -1) { f.texto = ''; $('al-texto').value = ''; pintar(); pos = filtrada.findIndex(function (it) { return String(it.x.f) === fid; }); }
        if (pos !== -1) abrirFicha(pos); else toast('No está el polígono ' + fid + ' en la capa.');
    }
}
arrancar();
