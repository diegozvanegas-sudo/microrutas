// tramos.html: 🚶 Tramos a revisar (menú 🧹 Aseo). La lógica sin pantalla está en tramos.js.
// Tabla tramos_revisar (0034). Lo que se guarda va primero a este equipo («tramos_locales») y luego a la base; sin señal
// queda pendiente y se sube al volver. La última lectura de la base queda en «tramos_base» para abrir sin señal.
// El dibujo (geo) lo pone el 🗺️ Mapa rápido (mapa_rapido.html?tramo=<id>); esta página no lo toca.
// Preferencias del equipo («tramos_pref»): el filtro y los últimos compañeros y menciones usados.
import { subirSN } from '../mapa/cola_sn.js';
import '../subsanaciones/estilos.css';
import './estilos.css';
import { iniciarEncabezado } from '../encabezado.js';
import { supabase, configurado } from '../supabase.js';
import { asegurarSesion, cerrarSesion, aplicarPermisos, permitida } from '../sesion.js';
import { CLASES_MENSAJE, leerBase, copiaBase, viasPorZona, mensajesDe, alternarRenglon, tieneRenglon } from '../base_info.js';
import { $, toast, confirmar } from '../subsanaciones/ui.js';
import { esc, hoy, aTexto } from '../subsanaciones/util.js';
import { TIPOS, HALLAZGOS, nombreTipo, mensajeTramo, nuevoIdTramo, normalTramo, deFilaTramo, aFilaTramo, mezclarTramos,
    cuentaTramos, geoVacia, textoZona } from './tramos.js';
// Zona de cada tramo y su color: los mismos del filtro del Mapa rápido (se usan, no se cambian)
import { zonaDe, zonas as zonasDe, colorZona } from '../mapa/tramos_filtro.js';
import { textoError } from '../errores.js';

var BASE = 'tramos_base', LOCALES = 'tramos_locales', PREF = 'tramos_pref';
var COLUMNAS = 'id, fecha, zona, tramo, tipo, estado, hallazgos, companero, menciones, admin, nota, mensaje, geo, quitado, actualizado';
var base = leer(BASE, {}), locales = leer(LOCALES, {}), lista = [], usuarioId = null, sinTabla = false;
var pref = leer(PREF, {}) || {};
pref = { ver: String(pref.ver || 'pendientes'), zonas: Array.isArray(pref.zonas) ? pref.zonas : [], companeros: (pref.companeros || []).slice(0, 8), menciones: String(pref.menciones || '') };
var editando = null, revisando = null, msgAMano = false, subiendo = false;

function leer(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
function guardarLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin espacio: queda en memoria */ } }
function guardarPref() { guardarLS(PREF, pref); }
function plural(n, uno, varios) { return n.toLocaleString('es-CO') + ' ' + (n === 1 ? uno : varios); }
function porId(id) { return lista.find(function (t) { return t.id === id; }) || null; }

// ---------- Base ----------
async function traer() {
    if (!configurado || !supabase) return;
    var r = await supabase.from('tramos_revisar').select(COLUMNAS).order('fecha', { ascending: false }).limit(1000);
    if (r.error) {
        sinTabla = /tramos_revisar|does not exist|schema cache/i.test(r.error.message || '');
        avisoBase(sinTabla ? 'Falta crear la tabla de tramos en la base (migración 0034_tramos_revisar.sql). Mientras tanto, lo que anote queda solo en este equipo.' :
            'No se pudo leer la base (' + textoError(r.error) + '). Se muestra lo guardado en este equipo.');
        return;
    }
    sinTabla = false; avisoBase('');
    var nuevo = {};
    r.data.forEach(function (x) { nuevo[x.id] = deFilaTramo(x); });
    base = nuevo; guardarLS(BASE, base);
}
function avisoBase(txt) { $('aviso').innerHTML = txt ? '<div class="aviso">' + esc(txt) + '</div>' : ''; }
// Sube lo pendiente de este equipo, uno por uno
// subiendo: la subida en curso (quien llega mientras tanto la espera)
function subir() {
    if (subiendo) return subiendo;
    if (!configurado || !supabase || !usuarioId || sinTabla) return Promise.resolve();
    subiendo = (async function () {
        try {
            var intentados = [], otra = true;
            // Otra vuelta si mientras subía se volvió a editar (o se anotó) un tramo
            while (otra) {
                var ids = Object.keys(locales);
                for (var i = 0; i < ids.length; i++) {
                    var t = locales[ids[i]];
                    if (!t) continue;
                    intentados.push(t);
                    var r = await supabase.from('tramos_revisar').upsert(Object.assign(aFilaTramo(t), { usuario: usuarioId }), { onConflict: 'id' });
                    if (r.error) { if (/tramos_revisar|does not exist|schema cache/i.test(r.error.message || '')) sinTabla = true; throw r.error; }
                    base[t.id] = Object.assign({}, base[t.id] || {}, normalTramo(t), { geo: base[t.id] ? base[t.id].geo : null });
                    // Solo sale de la cola si es la misma versión que se subió (una edición nueva trae otra hora)
                    if (locales[t.id] && locales[t.id].hora === t.hora) delete locales[t.id];
                }
                otra = Object.keys(locales).some(function (k) { return intentados.indexOf(locales[k]) === -1; });
            }
        } catch (e) { /* sin señal: queda pendiente */ }
        guardarLS(LOCALES, locales); guardarLS(BASE, base);
    })().finally(function () {
        // Se libera aquí, después de asignarla: sin pendientes la función de arriba termina sin esperar nada
        subiendo = false;
        pintar();
    });
    return subiendo;
}
async function guardarTramo(t, msg) {
    t = normalTramo(Object.assign({}, t, { hora: Date.now() }));
    locales[t.id] = t; guardarLS(LOCALES, locales);
    pintar();
    await subir();
    var falta = !!locales[t.id];
    toast(msg + (falta ? ' Quedó en este equipo: se sube a la base cuando haya señal.' : ''));
}

// ---------- Lista ----------
// Por «Ver» y el buscador (sin la zona): de aquí salen los números de cada chip de zona
function porVer() {
    var q = $('tr-texto').value.trim().toLowerCase();
    return lista.filter(function (t) {
        if (pref.ver === 'pendientes' && t.estado !== 'pendiente') return false;
        if (pref.ver === 'revisados' && t.estado !== 'revisado') return false;
        if (pref.ver === 'sinubicar' && (t.estado !== 'pendiente' || !geoVacia(t.geo))) return false;
        if (!q) return true;
        return [t.tramo, t.zona, textoZona(t.zona), t.companero, t.menciones, t.nota, nombreTipo(t.tipo)].join(' ').toLowerCase().indexOf(q) !== -1;
    });
}
// Con zonas elegidas (varias a la vez; ninguna = todas) salen ordenados por zona y número de recorrido
function filtrada() {
    var l = porVer();
    if (!pref.zonas.length) return l;
    return l.filter(function (t) { return pref.zonas.indexOf(zonaDe(t)) !== -1; }).sort(function (a, b) {
        return zonaDe(a).localeCompare(zonaDe(b), 'es', { numeric: true }) || String(a.id).localeCompare(String(b.id), 'es', { numeric: true });
    });
}
function pintarZonas() {
    var zs = zonasDe(porVer()), elegidas = pref.zonas.filter(function (z) { return !zs.some(function (x) { return x.zona === z; }); });
    // Una zona elegida que con este filtro no tiene tramos sigue saliendo (con 0) para poder quitarla
    zs = zs.concat(elegidas.map(function (z) { return { zona: z, n: 0 }; }));
    $('tr-zonas').innerHTML = zs.length < 2 && !pref.zonas.length ? '' : zs.map(function (z) {
        return '<button type="button" class="tr-zona" data-zona="' + esc(z.zona) + '" aria-pressed="' + (pref.zonas.indexOf(z.zona) !== -1) + '">' +
            '<i style="background:' + colorZona(z.zona) + '"></i>' + esc(z.zona) + ' <small>' + z.n + '</small></button>';
    }).join('') + (pref.zonas.length ? '<button type="button" class="tr-zona tr-zona-todas" data-zona="">Todas las zonas</button>' : '');
}
function tarjeta(t) {
    var rev = t.estado === 'revisado', ubic = !geoVacia(t.geo);
    var halla = t.hallazgos.map(function (k) { var h = HALLAZGOS.find(function (x) { return x[0] === k; }); return h ? h[1] : ''; }).filter(Boolean);
    return '<article class="tr-item' + (rev ? ' revisado' : '') + '" data-id="' + esc(t.id) + '">' +
        '<div class="tr-item-cab">' +
            '<span class="tr-chip ' + (rev ? 'ok' : 'pend') + '">' + (rev ? '✓ Revisado' : '⏳ Pendiente') + '</span>' +
            (t.zona ? '<span class="tr-chip">' + esc(textoZona(t.zona).replace(/^zona/, 'Zona')) + '</span>' : '') +
            '<span>' + esc(nombreTipo(t.tipo)) + (t.fecha ? ' · ' + esc(aTexto(t.fecha)) : '') + '</span>' +
            (!ubic && !rev ? '<span class="tr-chip ojo" title="Ábralo en el mapa para ubicarlo">📍 Sin ubicar</span>' : '') +
            (ubic && t.geo.auto ? '<span class="tr-chip ojo" title="Se ubicó solo desde el texto: revíselo en el mapa">📍 Aproximado</span>' : '') +
            (t.pendienteSubir ? '<span class="tr-chip ojo" title="Se sube a la base cuando haya señal">☁️ Sin subir</span>' : '') +
        '</div>' +
        '<div class="tr-texto">' + esc(t.tramo || '(sin texto)') + '</div>' +
        (rev && (halla.length || t.companero) ? '<div class="tr-detalle">' + esc([halla.join(', '), t.companero ? 'con ' + t.companero : ''].filter(Boolean).join(' · ')) + '</div>' : '') +
        '<div class="tr-acciones">' +
            '<a class="boton secundario" href="mapa_rapido.html?tramo=' + encodeURIComponent(t.id) + '" data-seccion="mapa">🗺️ Ver en el mapa</a>' +
            '<button type="button" class="' + (rev ? 'secundario' : 'primario') + '" data-revisar>' + (rev ? '📝 Ver mensaje' : '✅ Revisar') + '</button>' +
            '<button type="button" class="secundario" data-editar>✏️ Editar</button>' +
            '<button type="button" class="secundario" data-quitar title="Quitarlo de la lista">🗑 Quitar</button>' +
        '</div></article>';
}
function pintar() {
    lista = mezclarTramos(base, locales);
    var c = cuentaTramos(lista, hoy());
    $('tr-cuenta').innerHTML = [
        ['pendientes', c.pendientes, 'Pendientes', c.pendientes ? 'ojo' : 'bien'],
        ['sinubicar', c.sinUbicar, 'Pendientes sin ubicar', c.sinUbicar ? 'ojo' : 'bien'],
        ['revisados', c.revisadosHoy, 'Revisados hoy', 'bien'],
        ['todos', c.total, 'En total', '']
    ].map(function (d) {
        return '<button type="button" class="tr-dato ' + d[3] + '" data-ver="' + d[0] + '" aria-pressed="' + (pref.ver === d[0]) + '"><b>' + d[1].toLocaleString('es-CO') + '</b><span>' + d[2] + '</span></button>';
    }).join('');
    $('tr-ver').value = pref.ver;
    pintarZonas();
    var l = filtrada();
    $('tr-cuantos').textContent = l.length === lista.length ? '' : 'Se ven ' + plural(l.length, 'tramo', 'tramos') + ' de ' + lista.length + (pref.zonas.length ? ' (' + pref.zonas.join(', ') + ')' : '') + '.';
    $('tr-lista').innerHTML = l.length ? l.map(tarjeta).join('') :
        '<div class="tr-vacio">' + (lista.length ? 'Ningún tramo con este filtro.' : 'Todavía no hay tramos. Toque <b>➕ Nuevo tramo</b> cuando le pasen uno para revisar.') + '</div>';
    // Sin acceso al mapa, su botón no sale (data-seccion)
    if (!permitida('mapa')) $('tr-lista').querySelectorAll('[data-seccion="mapa"]').forEach(function (a) { a.hidden = true; });
}

// ---------- Nuevo / editar ----------
function abrirForm(t) {
    editando = t ? t.id : null;
    $('tr-form-titulo').textContent = t ? '✏️ Editar tramo' : '➕ Nuevo tramo';
    $('tr-fecha').value = t ? t.fecha || hoy() : hoy();
    $('tr-zona').value = t ? (t.zona ? textoZona(t.zona).replace(/^zona/, 'Zona') : '') : '';
    $('tr-tipo').value = t ? t.tipo : 'previo';
    $('tr-tramo').value = t ? t.tramo : '';
    $('tr-form-guardar').textContent = t ? 'Guardar cambios' : 'Guardar';
    $('dlg-tramo').showModal();
    $('tr-tramo').focus();
}
async function guardarForm() {
    var texto = $('tr-tramo').value.trim();
    if (!texto) { toast('Escriba el tramo o el sitio que hay que revisar.'); $('tr-tramo').focus(); return; }
    var antes = editando ? porId(editando) : null;
    var t = Object.assign({}, antes || { id: nuevoIdTramo(), estado: 'pendiente' }, {
        fecha: $('tr-fecha').value || hoy(), zona: $('tr-zona').value.trim(), tipo: $('tr-tipo').value, tramo: texto
    });
    $('tr-form-guardar').disabled = true;
    $('dlg-tramo').close();
    await guardarTramo(t, antes ? 'Tramo actualizado.' : 'Tramo anotado. Ábralo en 🗺️ el mapa para ubicarlo.');
    $('tr-form-guardar').disabled = false;
}

// ---------- Revisión y mensaje ----------
function leerRevision() {
    var t = porId(revisando) || {};
    return Object.assign({}, t, {
        hallazgos: Array.prototype.slice.call($('rv-hallazgos').querySelectorAll('input:checked')).map(function (i) { return i.value; }),
        companero: $('rv-companero').value.trim(), menciones: $('rv-menciones').value.trim(), admin: $('rv-admin').checked, nota: $('rv-nota').value.trim()
    });
}
function armarMensaje() {
    if (msgAMano) return;
    $('rv-mensaje').value = mensajeTramo(leerRevision(), new Date().getHours());
    enlaceWa();
}
function enlaceWa() { $('rv-wa').href = 'https://wa.me/?text=' + encodeURIComponent($('rv-mensaje').value); }
function abrirRevision(t) {
    revisando = t.id;
    $('rv-tramo').textContent = [textoZona(t.zona).replace(/^zona/, 'Zona'), t.tramo].filter(Boolean).join(' · ');
    var rev = t.estado === 'revisado';
    $('rv-hallazgos').querySelectorAll('input').forEach(function (i) { i.checked = t.hallazgos.indexOf(i.value) !== -1; });
    $('rv-companero').value = rev ? t.companero : (pref.companeros[0] || '');
    $('rv-menciones').value = rev ? t.menciones : pref.menciones;
    $('rv-admin').checked = !!t.admin;
    $('rv-nota').value = t.nota || '';
    pintarBaseTramo(t);
    $('rv-companeros').innerHTML = pref.companeros.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('');
    // Ya revisado: se muestra el mensaje que quedó guardado (con lo escrito a mano)
    msgAMano = rev && !!t.mensaje && t.mensaje !== mensajeTramo(t, new Date().getHours());
    $('rv-mensaje').value = rev && t.mensaje ? t.mensaje : '';
    $('rv-rearmar').hidden = !msgAMano;
    if (!$('rv-mensaje').value) armarMensaje(); else enlaceWa();
    $('rv-guardar').textContent = rev ? '✓ Guardar cambios' : '✓ Guardar como revisado';
    $('dlg-revisar').showModal();
}
function sinNovedadesExclusiva(ev) {
    var i = ev.target;
    if (!i.checked) return;
    $('rv-hallazgos').querySelectorAll('input').forEach(function (x) {
        if (i.value === 'sin' ? x.value !== 'sin' : x.value === 'sin') x.checked = false;
    });
}
async function copiar() {
    var txt = $('rv-mensaje').value.trim();
    if (!txt) return toast('El mensaje está vacío.');
    try {
        await navigator.clipboard.writeText(txt);
        toast('Mensaje copiado. Péguelo en el grupo.');
    } catch (e) {
        $('rv-mensaje').select();
        toast('No se pudo copiar solo: el texto quedó seleccionado, cópielo con Ctrl+C o manteniendo presionado.');
    }
}
async function guardarRevision() {
    var t = leerRevision();
    if (!t.id) return;
    if (!t.hallazgos.length) { toast('Marque qué se encontró (o «Sin novedades»).'); return; }
    t.estado = 'revisado';
    t.mensaje = $('rv-mensaje').value.trim();
    t.fecha = t.fecha || hoy();
    // Se recuerdan el compañero y las menciones para la próxima
    if (t.companero) pref.companeros = [t.companero].concat(pref.companeros.filter(function (c) { return c.toLowerCase() !== t.companero.toLowerCase(); })).slice(0, 8);
    pref.menciones = t.menciones;
    guardarPref();
    $('rv-guardar').disabled = true;
    $('dlg-revisar').close();
    await guardarTramo(t, 'Tramo revisado. El mensaje queda guardado con el tramo.');
    $('rv-guardar').disabled = false;
}

// ---------- 📚 Frases de la Base de información (base.html): tocar una la pone o la quita de la nota ----------
var baseInfo = copiaBase().filter(function (f) { return f.activo !== false; }), zonaBase = '';
function frasesTramo(z) {
    var vias = viasPorZona(baseInfo)[z], out = [];
    if (vias) out.push(['🛣️ Vías principales', ['Se realiza recorrido por las vías principales de la zona ' + z + ': ' + vias.join(', ') + '.']]);
    CLASES_MENSAJE.forEach(function (c) { var l = mensajesDe(baseInfo, c[0], z ? [z] : []); if (l.length) out.push([c[1], l]); });
    return out;
}
function pintarBaseTramo(t) {
    if (t) zonaBase = (/\d+/.exec(String(t.zona || '')) || [''])[0];
    var nota = $('rv-nota').value, grupos = frasesTramo(zonaBase);
    $('rv-base').innerHTML = grupos.length ? '<span class="tr-base-tit">📚 Frases de la base (tocar para ponerla o quitarla de la nota)</span>' + grupos.map(function (g) {
        return '<div class="tr-base-grupo"><b>' + esc(g[0]) + '</b>' + g[1].map(function (f) {
            return '<button type="button" class="tr-base-frase" data-frase="' + esc(f) + '" aria-pressed="' + tieneRenglon(nota, f) + '">' + esc(f) + '</button>';
        }).join('') + '</div>';
    }).join('') : '';
}

// ---------- Inicio ----------
function prepararVentanas() {
    $('tr-tipo').innerHTML = TIPOS.map(function (p) { return '<option value="' + p[0] + '">' + esc(p[1]) + '</option>'; }).join('');
    $('tr-zonas-lista').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8].map(function (z) { return '<option value="Zona ' + z + '">'; }).join('');
    $('rv-hallazgos').innerHTML = HALLAZGOS.map(function (h) {
        return '<label class="tr-casilla"><input type="checkbox" value="' + h[0] + '"> ' + esc(h[1]) + '</label>';
    }).join('');
    $('tr-nuevo').onclick = function () { abrirForm(null); };
    $('tr-form-cerrar').onclick = function () { $('dlg-tramo').close(); };
    $('tr-form-guardar').onclick = guardarForm;
    // Al cerrar (Cerrar, Esc o atrás) la ventana queda vacía para la próxima
    $('dlg-tramo').addEventListener('close', function () { editando = null; $('tr-tramo').value = ''; $('tr-zona').value = ''; });
    $('rv-hallazgos').addEventListener('change', function (ev) { sinNovedadesExclusiva(ev); armarMensaje(); });
    ['rv-companero', 'rv-menciones', 'rv-nota'].forEach(function (id) { $(id).addEventListener('input', armarMensaje); });
    $('rv-nota').addEventListener('input', function () { pintarBaseTramo(); });
    $('rv-base').addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-frase]');
        if (!b) return;
        $('rv-nota').value = alternarRenglon($('rv-nota').value, b.dataset.frase).slice(0, 1000);
        $('rv-nota').dispatchEvent(new Event('input'));
    });
    $('rv-admin').addEventListener('change', armarMensaje);
    $('rv-mensaje').addEventListener('input', function () { msgAMano = true; $('rv-rearmar').hidden = false; enlaceWa(); });
    $('rv-rearmar').onclick = function () { msgAMano = false; $('rv-rearmar').hidden = true; armarMensaje(); };
    $('rv-copiar').onclick = copiar;
    $('rv-guardar').onclick = guardarRevision;
    $('rv-cerrar').onclick = function () { $('dlg-revisar').close(); };
    $('dlg-revisar').addEventListener('close', function () {
        revisando = null; msgAMano = false;
        $('rv-hallazgos').querySelectorAll('input').forEach(function (i) { i.checked = false; });
        ['rv-companero', 'rv-menciones', 'rv-nota', 'rv-mensaje'].forEach(function (id) { $(id).value = ''; });
        $('rv-admin').checked = false; $('rv-rearmar').hidden = true; $('rv-base').innerHTML = ''; zonaBase = '';
    });
}
async function arrancar() {
    iniciarEncabezado();
    prepararVentanas();
    if (configurado) {
        var usuario = await asegurarSesion(supabase);
        usuarioId = usuario.id;
        $('btn-salir').hidden = false;
        $('btn-salir').title = 'Cerrar sesión de ' + usuario.email;
        $('btn-salir').onclick = function () { cerrarSesion(supabase); };
        aplicarPermisos(supabase, usuario).then(pintar, function () {});
        leerBase(supabase).then(function (b) { baseInfo = b; if (revisando) pintarBaseTramo(); });
    }
    $('estado').hidden = true;
    $('tr-datos').hidden = false;
    pintar();
    $('tr-ver').onchange = function () { pref.ver = this.value; guardarPref(); pintar(); };
    var espera;
    $('tr-texto').oninput = function () { clearTimeout(espera); espera = setTimeout(pintar, 150); };
    $('tr-zonas').addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-zona]');
        if (!b) return;
        var z = b.dataset.zona, i = pref.zonas.indexOf(z);
        if (!z) pref.zonas = []; else if (i === -1) pref.zonas.push(z); else pref.zonas.splice(i, 1);
        guardarPref(); pintar();
    });
    $('tr-cuenta').addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-ver]');
        if (b) { pref.ver = b.dataset.ver; guardarPref(); pintar(); }
    });
    $('tr-lista').addEventListener('click', async function (ev) {
        var art = ev.target.closest('[data-id]'), t = art && porId(art.dataset.id);
        if (!t) return;
        if (ev.target.closest('[data-revisar]')) return abrirRevision(t);
        if (ev.target.closest('[data-editar]')) return abrirForm(t);
        if (ev.target.closest('[data-quitar]')) {
            if (!(await confirmar('¿Quitar este tramo?', '«' + t.tramo + '» deja de verse en la lista y en el mapa.', '🗑 Quitar'))) return;
            await guardarTramo(Object.assign({}, t, { quitado: true }), 'Tramo quitado de la lista.');
        }
    });
    async function actualizar() {
        $('btn-recargar').disabled = true;
        try { await subirSN(localStorage, supabase, usuarioId); await traer(); await subir(); } catch (e) { avisoBase('Sin conexión: se muestra lo guardado en este equipo.'); }
        $('btn-recargar').disabled = false;
        pintar();
    }
    $('btn-recargar').onclick = actualizar;
    window.addEventListener('online', async function () { var r = await subirSN(localStorage, supabase, usuarioId); if (r.subidas.length) await traer(); subir(); });
    // Al volver a la página (p. ej. desde el mapa, donde se dibujó) se lee otra vez la base
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') actualizar(); });
    await actualizar();
    // ?revisar=<id> (desde la ficha del tramo en el mapa): abre su revisión
    var q = new URLSearchParams(location.search), id = q.get('revisar'), t = id && porId(id);
    if (t) abrirRevision(t);
    else if (id) toast('Ese tramo ya no está en la lista.');
}
arrancar();
