// criticos.html: 🗑 Puntos críticos (menú 🧹 Aseo). La lista completa para agregar, corregir y quitar los puntos críticos
// del mapa. Tabla puntos_criticos (0033): todos los que tienen sesión ven, agregan y corrigen; no se borra (quitado = ya no
// es crítico). La lógica sin pantalla está en lista.js. La última lectura queda en «criticos_base», la misma copia que usa
// el Mapa rápido, así lo corregido aquí se ve enseguida en el mapa de este equipo.
import '../subsanaciones/estilos.css';
import './estilos.css';
import { iniciarEncabezado } from '../encabezado.js';
import { esErrorDeRed } from '../subsanaciones/cola_visitas.js';
import { supabase, configurado } from '../supabase.js';
import { asegurarSesion, cerrarSesion, aplicarPermisos, permitida } from '../sesion.js';
import { $, toast, confirmar } from '../subsanaciones/ui.js';
import { esc } from '../subsanaciones/util.js';
import { nuevoIdCritico, deFilaCritico, aFilaCritico, textoCritico, guardarCriticoNuevo, vistaCritico } from '../mapa/criticos.js';
import { ZONAS, zonaNormal, fijosDeArchivo, listaCompleta, conLocales, contar, filtrar, validar, recorte, deTramo, nombreTramo } from './lista.js';
import { colorZona, zonaDe } from '../mapa/tramos_filtro.js';
import { deFilaTramo } from '../tramos/tramos.js';

var BASE = 'criticos_base', LOCALES = 'criticos_locales', PREF = 'criticos_pref';
var COLUMNAS = 'id, nombre, direccion, zona, descripcion, lat, lon, origen, quitado, actualizado';
var fijos = [], base = leer(BASE, {}) || {}, lista = [], usuarioId = null, sinTabla = false;
var pref = leer(PREF, {}) || {};
pref = { ver: String(pref.ver || 'activos'), zonas: Array.isArray(pref.zonas) ? pref.zonas : [], tramo: String(pref.tramo || '') };
// 🚶 Tramos (tabla tramos_revisar, solo se leen): para ver los puntos críticos de un solo recorrido, en el orden en que se pasa.
// Sin señal se usa la copia que deja la página de Tramos en este equipo (tramos_base); aquí no se escribe.
var tramos = [];
var editando = null, llForm = null, guardando = false, subiendo = false;

function leer(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
function guardarLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin espacio: queda en memoria */ } }
function plural(n, uno, varios) { return n.toLocaleString('es-CO') + ' ' + (n === 1 ? uno : varios); }
function porId(id) { return lista.find(function (p) { return p.id === id; }) || null; }
function metros(a, b) {
    var r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r;
    return Math.sqrt(x * x + y * y) * 6371000;
}
function coordTxt(p) { return (+p.lat).toFixed(6) + ', ' + (+p.lon).toFixed(6); }

// ---------- Datos ----------
async function traerFijos() {
    var r = await fetch('data/rapido/capa_puntos_criticos.js', { cache: 'no-cache' });
    if (!r.ok) throw new Error('sin archivo');
    fijos = fijosDeArchivo(await r.text());
}
async function traerBase() {
    if (!configurado) return;
    var r = await supabase.from('puntos_criticos').select(COLUMNAS).limit(5000);
    if (r.error) {
        sinTabla = /puntos_criticos|relation|schema cache/i.test(r.error.message || '');
        throw new Error(r.error.message);
    }
    var nuevo = {};
    r.data.forEach(function (x) { nuevo[x.id] = deFilaCritico(x); });
    base = nuevo; guardarLS(BASE, base);
}
function avisoBase(txt) { $('aviso').innerHTML = txt ? '<div class="aviso">' + esc(txt) + '</div>' : ''; }
function explicar(e) {
    var m = String((e && e.message) || e || '');
    if (/row-level security|permission|42501/i.test(m)) return 'La base no dejó guardar: revise que la sesión siga abierta (salga y vuelva a entrar).';
    if (/fetch|network|Failed/i.test(m)) return 'No hay señal: no se guardó. Inténtelo de nuevo cuando haya conexión.';
    return 'No se pudo guardar (' + m + ').';
}
async function traerTramos() {
    var filas = null;
    if (configurado) {
        var r = await supabase.from('tramos_revisar').select('id, zona, tramo, tipo, estado, geo, quitado, actualizado').eq('quitado', false).limit(1000);
        if (!r.error) filas = r.data.map(deFilaTramo);
    }
    if (!filas) { var b = leer('tramos_base', {}) || {}; filas = Object.keys(b).map(function (k) { return b[k]; }); }
    tramos = filas.filter(function (t) { return t && t.id && !t.quitado && t.geo && ((t.geo.lineas || []).length || (t.geo.puntos || []).length); })
        .sort(function (a, b) { return zonaNum(a) - zonaNum(b) || String(a.id).localeCompare(String(b.id), 'es', { numeric: true }); });
}
function zonaNum(t) { var m = /(\d+)/.exec(zonaDe(t)); return m ? +m[1] : 99; }
function tramoElegido() { return pref.tramo ? tramos.find(function (t) { return t.id === pref.tramo; }) || null : null; }
function puntoZona(z) { return '<i class="pc-punto" style="background:' + colorZona(z) + '" aria-hidden="true"></i>'; }

// Lo que quedó sin subir (aquí o en el mapa). Se relee antes de escribir: el mapa puede estar abierto en otra pestaña
function soltarLocal(id, hora) {
    var l = leer(LOCALES, {}) || {};
    if (!l[id] || (hora && l[id].hora !== hora)) return;
    delete l[id]; guardarLS(LOCALES, l);
}
async function subirLocales() {
    if (!configurado || !usuarioId || subiendo) return;
    subiendo = true;
    try {
        var l = leer(LOCALES, {}) || {}, ids = Object.keys(l);
        for (var i = 0; i < ids.length; i++) {
            var x = l[ids[i]];
            var r = await guardarCriticoNuevo(supabase, x, usuarioId);
            if (r.error) { if (esErrorDeRed(r.error)) return; continue; }
            if (r.masNuevo) toast('«' + (r.masNuevo.nombre || 'Un punto crítico') + '» se cambió después en otro equipo: quedó lo más nuevo.');
            base[x.id] = r.masNuevo || deFilaCritico(aFilaCritico(x)); guardarLS(BASE, base); soltarLocal(x.id, x.hora);
        }
    } finally { subiendo = false; }
}

// → true si quedó en la base o, sin señal, en este equipo
async function guardarPunto(p, msg) {
    if (!configurado || !usuarioId) { toast('Para guardar hay que entrar con la sesión.'); return false; }
    var x = Object.assign({}, p, { hora: Date.now(), vista: vistaCritico((leer(LOCALES, {}) || {})[p.id], base[p.id]) });
    var r = await guardarCriticoNuevo(supabase, x, usuarioId);
    // Sin señal queda en este equipo, en la misma cola del mapa (criticos_locales), y se sube al volver
    if (r.error && esErrorDeRed(r.error)) {
        var locales = leer(LOCALES, {}) || {};
        locales[p.id] = Object.assign(x, { pendiente: true });
        try { localStorage.setItem(LOCALES, JSON.stringify(locales)); } catch (e) { toast('No hay señal y este equipo no tiene espacio: no se guardó.'); return false; }
        pintar();
        toast('📴 Sin señal: quedó en este equipo y se sube solo al volver.');
        return true;
    }
    if (r.error) { toast(explicar(r.error)); return false; }
    base[p.id] = r.masNuevo || deFilaCritico(aFilaCritico(x)); guardarLS(BASE, base);
    soltarLocal(p.id);
    pintar();
    if (r.masNuevo) toast('Este punto se cambió después en otro equipo: quedó lo más nuevo. Revíselo.');
    else if (msg) toast(msg);
    return true;
}

// ---------- Lista ----------
// Botón solo con ícono: el nombre sale al dejar el puntero o el dedo encima (title) y lo lee el lector de pantalla (aria-label)
function ico(tag, attr, icono, nombre) { return '<' + tag + ' type="button" class="secundario pc-ico" ' + attr + ' title="' + esc(nombre) + '" aria-label="' + esc(nombre) + '">' + icono + '</' + tag + '>'; }
// orden: { n, m } si se ve dentro de un tramo (n = en qué orden se pasa, m = metros a la vía)
function tarjeta(p, orden) {
    var z = zonaNormal(p.zona) || p.zona, desc = String(p.descripcion || '').trim();
    return '<article class="pc-item' + (p.quitado ? ' quitado' : p.origen === 'campo' ? ' campo' : '') + '" data-id="' + esc(p.id) + '">' +
        '<div class="pc-item-cab">' +
            (orden ? '<span class="pc-orden" title="Orden en el recorrido">' + orden.n + '</span>' +
                (orden.propio ? '<span class="pc-chip ok" title="Está en la lista de puntos de este tramo">🚶 Del recorrido</span>'
                    : '<span class="pc-chip" title="No está en la lista del tramo, pero la vía pasa a ' + orden.m + ' m">👀 Pasa cerca</span>') : '') +
            (z ? '<span class="pc-chip">' + puntoZona(zonaNormal(p.zona)) + esc(z) + '</span>' : '<span class="pc-chip ojo">Sin zona</span>') +
            (p.origen === 'campo' ? '<span class="pc-chip campo" title="Lo agregó el equipo en un recorrido">🟠 Agregado en campo</span>' : '<span class="pc-chip" title="Viene del plano de puntos críticos">🔵 Del plano</span>') +
            (p.pendiente ? '<span class="pc-chip ojo" title="Se sube solo al volver la señal">📴 Sin subir</span>' : '') +
            (p.quitado ? '<span class="pc-chip ok">✓ Ya no es crítico</span>' : '') +
            (!desc && !p.quitado ? '<span class="pc-chip ojo">Sin descripción</span>' : '') +
        '</div>' +
        '<div class="pc-nombre">' + esc(p.nombre || p.direccion || 'Punto crítico') + '</div>' +
        (p.direccion && p.direccion !== p.nombre ? '<div class="pc-detalle">📍 ' + esc(p.direccion) + '</div>' : '') +
        (desc ? '<div class="pc-detalle">📝 ' + esc(recorte(desc, 220)) + '</div>' : '') +
        '<div class="pc-item-pie">' +
            '<div class="pc-coord">' + coordTxt(p) + (orden && orden.m > 5 ? ' · a ' + orden.m + ' m de la vía' : '') + '</div>' +
            '<div class="pc-acciones">' +
                ico('button', 'data-editar', '✏️', 'Editar') +
                '<a class="boton secundario pc-ico" href="mapa_rapido.html?critico=' + encodeURIComponent(p.id) + '" data-seccion="mapa" title="Ver en el mapa" aria-label="Ver en el mapa">🗺️</a>' +
                ico('button', 'data-copiar', '📋', 'Copiar para WhatsApp') +
                (p.quitado ? ico('button', 'data-poner', '↩', 'Volver a ponerlo') : ico('button', 'data-quitar', '✓', 'Ya no es crítico (ya se recuperó: deja de verse en el mapa)')) +
            '</div>' +
        '</div></article>';
}
function pintar() {
    lista = listaCompleta(fijos, conLocales(base, leer(LOCALES, {})));
    var c = contar(lista);
    $('pc-cuenta').innerHTML = [
        ['activos', c.activos, 'Activos', ''],
        ['campo', c.campo, 'Agregados en campo', ''],
        ['sindesc', c.sinDesc, 'Sin descripción', c.sinDesc ? 'ojo' : 'bien'],
        ['quitados', c.quitados, 'Ya no son críticos', '']
    ].map(function (d) {
        return '<button type="button" class="pc-dato ' + d[3] + '" data-ver="' + d[0] + '" aria-pressed="' + (pref.ver === d[0]) + '"><b>' + d[1].toLocaleString('es-CO') + '</b><span>' + d[2] + '</span></button>';
    }).join('');
    var zs = ZONAS.concat(c.porZona['Sin zona'] ? ['Sin zona'] : []);
    $('pc-zonas').innerHTML = zs.map(function (z) {
        return '<button type="button" class="chip-pc" data-zona="' + esc(z) + '" aria-pressed="' + (pref.zonas.indexOf(z) !== -1) + '">' + puntoZona(z) + esc(z) + ' <small>' + (c.porZona[z] || 0) + '</small></button>';
    }).join('') + (pref.zonas.length ? '<button type="button" class="chip-pc pc-zona-todas" data-zona="">Todas las zonas</button>' : '');
    $('pc-ver').value = pref.ver;
    // Tramos de las zonas elegidas (todas si no hay); si el elegido ya no está entre ellos, se suelta
    var opc = tramos.filter(function (t) { return !pref.zonas.length || pref.zonas.indexOf(zonaDe(t)) !== -1; });
    if (pref.tramo && !opc.some(function (t) { return t.id === pref.tramo; }) && (tramos.length || !configurado)) pref.tramo = '';
    $('pc-tramo-lbl').hidden = !tramos.length;
    var grupos = {};
    opc.forEach(function (t) { (grupos[zonaDe(t)] = grupos[zonaDe(t)] || []).push(t); });
    $('pc-tramo').innerHTML = '<option value="">Todos los tramos (' + opc.length + ')</option>' + Object.keys(grupos).map(function (z) {
        return '<optgroup label="' + esc(z) + '">' + grupos[z].map(function (t) {
            return '<option value="' + esc(t.id) + '">' + esc(nombreTramo(t)) + (t.estado === 'revisado' ? ' · ✓ revisado' : '') + '</option>';
        }).join('') + '</optgroup>';
    }).join('');
    $('pc-tramo').value = pref.tramo;
    var t = tramoElegido(), ordenes = {}, l, delVer;
    if (t) {
        var en = deTramo(lista, t);
        en.forEach(function (x) { ordenes[x.p.id] = x; });
        l = filtrar(en.map(function (x) { return x.p; }), { ver: pref.ver, q: $('pc-texto').value });
        delVer = filtrar(lista, { ver: pref.ver }).length;
        var propios = en.filter(function (x) { return !x.p.quitado && x.propio; }).length, cerca = en.filter(function (x) { return !x.p.quitado && !x.propio; }).length;
        $('pc-tramo-info').style.borderLeftColor = colorZona(zonaDe(t));
        $('pc-tramo-info').innerHTML = '<div class="pc-tramo-txt"><b>🚶 ' + esc(nombreTramo(t)) + '</b><span>' + plural(propios, 'punto crítico', 'puntos críticos') + ' del recorrido' +
            (cerca ? ' y ' + cerca + ' más junto a la vía (👀 pasa cerca)' : '') + ', en el orden en que se pasa por ellos.</span></div>' +
            '<div class="pc-tramo-acc"><a class="boton secundario" href="mapa_rapido.html?tramo=' + encodeURIComponent(t.id) + '" data-seccion="mapa">🗺️ Ver el tramo</a>' +
            '<button type="button" class="secundario" data-sin-tramo>✕ Todos los tramos</button></div>';
    } else {
        l = filtrar(lista, { ver: pref.ver, zonas: pref.zonas, q: $('pc-texto').value });
        delVer = filtrar(lista, { ver: pref.ver }).length;
    }
    $('pc-tramo-info').hidden = !t;
    $('pc-cuantos').textContent = l.length === delVer ? 'Se ven los ' + plural(delVer, 'punto', 'puntos') + '.' : 'Se ven ' + plural(l.length, 'punto', 'puntos') + ' de ' + delVer + '.';
    $('pc-quitar-filtros').hidden = !(pref.zonas.length || pref.tramo || $('pc-texto').value.trim());
    $('pc-lista').innerHTML = l.length ? l.map(function (p) { return tarjeta(p, ordenes[p.id]); }).join('') :
        '<div class="pc-vacio">' + (!lista.length ? 'Todavía no hay puntos críticos. Toque <b>➕ Agregar punto crítico</b>.'
            : t && !Object.keys(ordenes).length ? 'Este tramo no pasa por ningún punto crítico (a menos de 70 m de su línea).'
                : 'Ningún punto crítico con este filtro.') + '</div>';
    if (!permitida('mapa')) $('pc-datos').querySelectorAll('[data-seccion="mapa"]').forEach(function (a) { a.hidden = true; });
}
function guardarPref() { guardarLS(PREF, pref); pintar(); }

// ---------- Agregar / corregir ----------
function mostrarLl(txt, mal) { $('pc-f-ll').textContent = txt || ''; $('pc-f-ll').classList.toggle('mal', !!mal); }
function ponerLl(ll, origen) {
    llForm = ll;
    if (!ll) return mostrarLl('');
    var cerca = lista.filter(function (p) { return !p.quitado && (!editando || p.id !== editando.id); })
        .map(function (p) { return { p: p, d: metros(ll, p) }; }).sort(function (a, b) { return a.d - b.d; })[0];
    mostrarLl('Queda en ' + coordTxt(ll) + (origen ? ' (' + origen + ')' : '') +
        (cerca && cerca.d < 40 ? ' · ojo: a ' + Math.round(cerca.d) + ' m ya está «' + (cerca.p.nombre || cerca.p.direccion) + '»' : '') + '.', cerca && cerca.d < 40);
    // Zona del punto más cercano (a menos de 3 km), si no se eligió una
    if (!$('pc-f-zona').value && cerca && cerca.d < 3000 && zonaNormal(cerca.p.zona)) $('pc-f-zona').value = zonaNormal(cerca.p.zona);
}
function errorForm(t) { $('pc-f-error').textContent = t || ''; $('pc-f-error').hidden = !t; }
function abrirForm(p) {
    editando = p;
    var fijo = p && p.origen === 'fijo';
    $('pc-f-titulo').textContent = p ? '✏️ Corregir punto crítico' : '➕ Agregar punto crítico';
    $('pc-f-sub').textContent = !p ? 'Dónde se acumula la basura. La ubicación es obligatoria: pegue las coordenadas o el enlace de Google Maps, o use su ubicación si está en el sitio.'
        : fijo ? 'Este punto viene del plano: se corrige el nombre, la dirección, la zona y la descripción; su ubicación no se cambia aquí.'
            : 'Agregado en campo: se puede corregir todo, también la ubicación.';
    $('pc-f-nombre').value = p ? p.nombre || '' : '';
    $('pc-f-direccion').value = p ? p.direccion || '' : '';
    $('pc-f-zona').value = p ? zonaNormal(p.zona) : '';
    $('pc-f-desc').value = p ? p.descripcion || '' : '';
    $('pc-f-coords').value = p && !fijo ? coordTxt(p) : '';
    $('pc-f-ubic').hidden = fijo;
    if (p) { llForm = { lat: p.lat, lon: p.lon }; mostrarLl((fijo ? 'Ubicación del plano: ' : 'Queda en ') + coordTxt(p) + '.'); } else ponerLl(null);
    errorForm('');
    $('dlg-pc').showModal();
    $(p ? 'pc-f-desc' : 'pc-f-nombre').focus();
}
async function guardarForm() {
    if (guardando) return;
    var v = validar({ nombre: $('pc-f-nombre').value, direccion: $('pc-f-direccion').value, zona: $('pc-f-zona').value, descripcion: $('pc-f-desc').value }, editando, llForm);
    if (v.error) return errorForm(v.error);
    if (v.aviso && !(await confirmar('¿Guardar igual?', v.aviso, 'Guardar igual'))) return;
    var p = Object.assign({}, editando || { id: nuevoIdCritico(), origen: 'campo', quitado: false }, v.datos);
    guardando = true; errorForm('');
    $('pc-f-guardar').disabled = $('pc-f-cerrar').disabled = true; $('pc-f-guardar').textContent = 'Guardando…';
    var ok = await guardarPunto(p, editando ? 'Punto crítico corregido. Ya se ve así en el mapa.' : 'Punto crítico agregado: ya sale en el mapa de todos.');
    guardando = false;
    $('pc-f-guardar').disabled = $('pc-f-cerrar').disabled = false; $('pc-f-guardar').textContent = '💾 Guardar';
    if (ok) $('dlg-pc').close();
    else errorForm('No se guardó. Revise la señal y la sesión e inténtelo otra vez; lo escrito sigue aquí.');
}
function usarGps() {
    if (!navigator.geolocation) return toast('Este equipo no da la ubicación. Pegue las coordenadas.');
    var b = $('pc-f-gps');
    b.disabled = true; b.textContent = 'Buscando…';
    navigator.geolocation.getCurrentPosition(function (pos) {
        b.disabled = false; b.textContent = '📍 Usar mi ubicación';
        if (!$('dlg-pc').open) return;
        var ll = { lat: +pos.coords.latitude.toFixed(6), lon: +pos.coords.longitude.toFixed(6) };
        $('pc-f-coords').value = coordTxt(ll);
        ponerLl(ll, 'su ubicación, ± ' + Math.round(pos.coords.accuracy) + ' m');
    }, function () {
        b.disabled = false; b.textContent = '📍 Usar mi ubicación';
        toast('No se pudo leer la ubicación: dé permiso de ubicación al navegador o pegue las coordenadas.');
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
}
function prepararVentana() {
    $('pc-f-zona').innerHTML = '<option value="">Sin zona</option>' + ZONAS.map(function (z) { return '<option>' + z + '</option>'; }).join('');
    $('pc-nuevo').onclick = function () { abrirForm(null); };
    $('pc-f-cerrar').onclick = function () { if (!guardando) $('dlg-pc').close(); };
    $('pc-f-guardar').onclick = guardarForm;
    $('pc-f-gps').onclick = usarGps;
    $('pc-f-coords').addEventListener('input', function () {
        var t = this.value.trim(), c = t && window.leerCoordenadas ? window.leerCoordenadas(t) : null;
        if (!t) return ponerLl(null);
        if (!c) { llForm = null; return mostrarLl('No se entiende esa ubicación. Escríbala como 6.2751, -75.5737 o pegue el enlace de Google Maps.', true); }
        ponerLl({ lat: c.lat, lon: c.lng });
    });
    // Mientras guarda no se cierra (Esc o tocar afuera)
    $('dlg-pc').addEventListener('cancel', function (ev) { if (guardando) ev.preventDefault(); });
    $('dlg-pc').addEventListener('click', function (ev) { if (ev.target === this && !guardando) this.close(); });
    $('dlg-pc').addEventListener('close', function () {
        editando = null; llForm = null;
        ['pc-f-nombre', 'pc-f-direccion', 'pc-f-zona', 'pc-f-desc', 'pc-f-coords'].forEach(function (id) { $(id).value = ''; });
        mostrarLl(''); errorForm(''); $('pc-f-ubic').hidden = false;
    });
}

// ---------- Arranque ----------
async function copiar(p) {
    var txt = textoCritico(p, 'https://maps.google.com/?q=' + coordTxt(p).replace(' ', ''));
    try { await navigator.clipboard.writeText(txt); toast('Copiado. Péguelo en el grupo.'); } catch (e) { toast('No se pudo copiar solo en este equipo.'); }
}
async function arrancar() {
    iniciarEncabezado();
    prepararVentana();
    if (configurado) {
        var usuario = await asegurarSesion(supabase);
        usuarioId = usuario.id;
        $('btn-salir').hidden = false;
        $('btn-salir').title = 'Cerrar sesión de ' + usuario.email;
        $('btn-salir').onclick = function () { cerrarSesion(supabase); };
        aplicarPermisos(supabase, usuario).then(pintar, function () {});
    }
    try { await traerFijos(); } catch (e) { avisoBase('No se pudo leer el plano de puntos críticos: recargue la página.'); }
    $('estado').hidden = true;
    $('pc-datos').hidden = false;
    pintar();
    $('pc-ver').onchange = function () { pref.ver = this.value; guardarPref(); };
    $('pc-tramo').onchange = function () { pref.tramo = this.value; guardarPref(); };
    $('pc-tramo-info').addEventListener('click', function (ev) { if (ev.target.closest('[data-sin-tramo]')) { pref.tramo = ''; guardarPref(); } });
    $('pc-quitar-filtros').onclick = function () { pref.zonas = []; pref.tramo = ''; $('pc-texto').value = ''; guardarPref(); };
    var espera;
    $('pc-texto').oninput = function () { clearTimeout(espera); espera = setTimeout(pintar, 150); };
    $('pc-cuenta').addEventListener('click', function (ev) { var b = ev.target.closest('[data-ver]'); if (b) { pref.ver = b.dataset.ver; guardarPref(); } });
    $('pc-zonas').addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-zona]');
        if (!b) return;
        var z = b.dataset.zona, i = pref.zonas.indexOf(z);
        if (!z) pref.zonas = []; else if (i === -1) pref.zonas.push(z); else pref.zonas.splice(i, 1);
        guardarPref();
    });
    $('pc-lista').addEventListener('click', async function (ev) {
        var art = ev.target.closest('[data-id]'), p = art && porId(art.dataset.id);
        if (!p) return;
        if (ev.target.closest('[data-editar]')) return abrirForm(p);
        if (ev.target.closest('[data-copiar]')) return copiar(p);
        var b = ev.target.closest('[data-quitar], [data-poner]');
        if (!b) return;
        var quitar = b.hasAttribute('data-quitar');
        if (quitar && !(await confirmar('¿Ya no es punto crítico?', '«' + (p.nombre || p.direccion) + '» deja de verse en el mapa para todos. Queda guardado y se puede volver a poner desde «Quitados».', '✓ Ya no es crítico'))) return;
        b.disabled = true;
        if (!(await guardarPunto(Object.assign({}, p, { quitado: quitar }), quitar ? 'Listo: ya no sale en el mapa.' : 'Volvió a ponerse: sale otra vez en el mapa.'))) b.disabled = false;
    });
    async function actualizar() {
        $('btn-recargar').disabled = true;
        try { await traerTramos(); } catch (e) { /* sin tramos: no sale el filtro */ }
        try { await traerBase(); await subirLocales(); avisoBase(''); } catch (e) {
            avisoBase(sinTabla ? 'La tabla de puntos críticos no está en la base (migración 0033).' : 'Sin conexión: se muestra lo último guardado en este equipo.');
        }
        $('btn-recargar').disabled = false;
        pintar();
    }
    $('btn-recargar').onclick = actualizar;
    window.addEventListener('online', actualizar);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && !$('dlg-pc').open) actualizar(); });
    await actualizar();
}
arrancar();
