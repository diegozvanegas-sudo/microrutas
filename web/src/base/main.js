// base.html: 📚 Base de información. Las vías principales de cada zona y las frases de RCD, voluminosos, material vegetal
// y otras actividades, en Supabase (public.base_info, 0037). Todos la ven; cualquiera con sesión agrega y corrige, y solo
// el administrador oculta y borra (0039: lo comprueba la base, aquí solo se esconden los botones). Cada fila puede tener
// ficha: mensaje, dirección y enlace a una foto (0039, lógica en ficha.js); los reportes solo usan el texto.
// La lógica para leerla y usarla está en ../base_info.js.
import { confirmar } from '../subsanaciones/ui.js';
import '../diario/estilos.css';
import './estilos.css';
import { iniciarEncabezado } from '../encabezado.js';
import { supabase, configurado } from '../supabase.js';
import { asegurarSesion, cerrarSesion, aplicarPermisos, esAdmin } from '../sesion.js';
import { CLASES, leerBase, copiaBase, ordenZonas } from '../base_info.js';
import { limpiarFicha, enlaceMapa, tieneFicha, recorte } from './ficha.js';

var $ = function (id) { return document.getElementById(id); };
var ZONAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
var filas = [], admin = false, conSesion = false, clase = leerLocal('base_info_clase', 'via'), zona = leerLocal('base_info_zona', '2'), ocupado = false;
// Ficha de cada fila ({ id: { mensaje, direccion, foto } }); conFicha = la base ya tiene esas columnas (0039)
var fichas = {}, conFicha = false, editando = null, guardandoFicha = false;
function norm(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim(); }

function leerLocal(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }
function guardarLocal(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sin espacio */ } }
function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.classList.add('ver');
    clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove('ver'); }, Math.max(3000, msg.length * 60));
}
function info(c) { return CLASES.find(function (x) { return x[0] === c; }) || CLASES[0]; }
function esVia() { return clase === 'via'; }
// Las de la lista que se ve: en vías, las de la zona elegida; en mensajes, todas (agrupadas por zona)
function deLaLista() {
    return filas.filter(function (f) { return f.clase === clase && (!esVia() || String(f.zona) === zona); })
        .sort(function (a, b) { return ordenZonas(a.zona || '0', b.zona || '0') || a.orden - b.orden; });
}

function pintarOpciones() {
    $('bi-clases').innerHTML = CLASES.map(function (c) {
        var n = filas.filter(function (f) { return f.clase === c[0] && f.activo !== false; }).length;
        return '<button type="button" class="chip" data-clase="' + c[0] + '" aria-pressed="' + (c[0] === clase) + '">' + esc(c[1]) + (n ? ' · ' + n : '') + '</button>';
    }).join('');
    // La zona elegida para una frase se lee antes de rehacer las opciones (viniendo de las vías no se hereda la suya)
    var elegida = $('bi-zona').dataset.lista === 'frases' ? $('bi-zona').value : '';
    $('bi-zona').dataset.lista = esVia() ? 'vias' : 'frases';
    $('bi-zona').innerHTML = (esVia() ? '' : '<option value="">Cualquier zona</option>') + ZONAS.map(function (z) {
        var n = filas.filter(function (f) { return f.clase === 'via' && String(f.zona) === z && f.activo !== false; }).length;
        return '<option value="' + z + '">Zona ' + z + (esVia() && n ? ' (' + n + ')' : '') + '</option>';
    }).join('');
    if (esVia() && !zona) zona = '2';
    $('bi-zona').value = esVia() ? zona : elegida;
    $('bi-zona-ayuda').textContent = esVia() ? 'En el reporte salen como «Zona ' + zona + ': vía, vía».' : 'Con zona, la frase sale primero cuando se reporta esa zona.';
    $('bi-texto').placeholder = esVia() ? 'Una vía por renglón. Ej.:\nAv San Juan\nCarrera 70' : 'Una frase por renglón, tal como va en el reporte. Ej.:\nSe identifican RCD sobre la Avenida 80, reportados en el grupo.';
    $('bi-ayuda').textContent = info(clase)[2] + '.';
    $('bi-nuevo').hidden = !conSesion;
    $('bi-con-ficha').hidden = !conFicha;
    $('bi-permiso').hidden = !conSesion;
    $('bi-permiso').textContent = admin ? '🔑 Usted es administrador: agrega, corrige, oculta y borra.'
        : '✏️ Puede agregar y corregir. Ocultar y borrar lo hace el administrador.';
}
function pintarLista() {
    var lista = deLaLista(), titulo = esVia() ? info(clase)[1] + ' · Zona ' + zona : info(clase)[1];
    $('estado').hidden = true;
    if (!lista.length) {
        $('bi-lista').innerHTML = '<section class="tarjeta"><h2>' + esc(titulo) + '</h2><div class="sub">Todavía no hay nada aquí.' + (conSesion ? ' Escríbalo arriba y toque ＋ Agregar.' : '') + '</div></section>';
        return;
    }
    var grupoAnt = null;
    var html = lista.map(function (f, i) {
        var g = esVia() ? '' : (f.zona ? 'Zona ' + f.zona : 'Cualquier zona'), cab = '';
        if (g !== grupoAnt) { cab = (grupoAnt !== null ? '</ul>' : '') + (g ? '<h3 class="bi-grupo">' + esc(g) + '</h3>' : '') + '<ul class="bi-filas">'; grupoAnt = g; }
        var oculta = f.activo === false, fi = fichas[f.id] || {};
        return cab + '<li class="bi-fila' + (oculta ? ' oculta' : '') + '" data-id="' + f.id + '">' +
            (conSesion ? '<textarea class="bi-edit" rows="1" aria-label="Texto" maxlength="600">' + esc(f.texto) + '</textarea>' : '<span class="bi-txt">' + esc(f.texto) + '</span>') +
            (oculta ? '<span class="bi-etq">Oculta</span>' : '') +
            (conSesion ? '<span class="bi-botones">' +
                (conFicha ? '<button type="button" class="secundario pequeno" data-ficha title="Mensaje, dirección y enlace a una foto">' + (tieneFicha(fi) ? '📝 Ficha' : '＋ Ficha') + '</button>' : '') +
                '<button type="button" class="secundario pequeno" data-mover="-1" title="Subir" aria-label="Subir"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
                '<button type="button" class="secundario pequeno" data-mover="1" title="Bajar" aria-label="Bajar"' + (i === lista.length - 1 ? ' disabled' : '') + '>↓</button>' +
                (admin ? '<button type="button" class="secundario pequeno" data-ocultar title="' + (oculta ? 'Volver a mostrarla en las listas' : 'Quitarla de las listas sin borrarla') + '">' + (oculta ? '👁 Mostrar' : '🙈 Ocultar') + '</button>' +
                '<button type="button" class="secundario pequeno bi-borrar" data-borrar title="Borrar" aria-label="Borrar">🗑</button>' : '') + '</span>' : '') +
            (tieneFicha(fi) ? '<div class="bi-ficha">' +
                (fi.mensaje ? '<span class="bi-f-msg" title="' + esc(fi.mensaje) + '">📝 ' + esc(recorte(fi.mensaje, 110)) + '</span>' : '') +
                (fi.direccion ? '<a href="' + esc(enlaceMapa(fi.direccion)) + '" target="_blank" rel="noopener" title="Abrir en Google Maps">📍 ' + esc(recorte(fi.direccion, 60)) + '</a>' : '') +
                (fi.foto ? '<a href="' + esc(fi.foto) + '" target="_blank" rel="noopener">🖼 Ver foto</a>' : '') + '</div>' : '') +
            '</li>';
    }).join('') + '</ul>';
    $('bi-lista').innerHTML = '<section class="tarjeta"><h2>' + esc(titulo) + ' <span class="sub">' + lista.filter(function (f) { return f.activo !== false; }).length + ' en uso</span></h2>' + html + '</section>';
    crecerTodas();
}
// Cada cuadro mide lo que su texto: las frases largas se ven enteras
function crecer(t) { t.style.height = 'auto'; t.style.height = (t.scrollHeight + t.offsetHeight - t.clientHeight) + 'px'; }
function crecerTodas() { document.querySelectorAll('#bi-lista .bi-edit').forEach(crecer); }
function pintar() { pintarOpciones(); pintarLista(); }

async function cargar() {
    $('estado').hidden = false; $('estado').textContent = 'Cargando…';
    filas = await leerBase(supabase, true);
    // La ficha se pide aparte (leerBase la comparten Revisión, Informe y Tramos, que solo usan el texto)
    if (navigator.onLine) {
        var res = await supabase.from('base_info').select('id, mensaje, direccion, foto');
        conFicha = !res.error;
        fichas = {};
        if (!res.error) res.data.forEach(function (x) { fichas[x.id] = { mensaje: x.mensaje || '', direccion: x.direccion || '', foto: x.foto || '' }; });
    }
    if (!filas.length && !copiaBase().length && !navigator.onLine) $('estado').textContent = 'Sin señal y sin copia en este equipo.';
    pintar();
}
function explicar(error) {
    var m = String(error && error.message || error || '');
    if (/base_info/.test(m) && /exist|schema cache/i.test(m)) return 'Falta crear la tabla en Supabase (migración 0037).';
    if (/(mensaje|direccion|foto)/.test(m) && /column|schema cache/i.test(m)) return 'Falta aplicar la migración 0039 en Supabase (fichas de la base).';
    if (/Solo el administrador/.test(m)) return 'Ocultar o volver a mostrar lo hace el administrador.';
    if (/row-level security|permission/i.test(m)) return admin ? 'La base no dejó hacer el cambio: revise que la migración 0039 esté aplicada.'
        : 'No tiene permiso para ese cambio. Ocultar y borrar los hace el administrador; si no le deja agregar ni corregir, falta aplicar la migración 0039.';
    return navigator.onLine ? 'No se pudo guardar: ' + m : 'Sin señal: vuelva a intentarlo cuando haya conexión.';
}
async function agregar() {
    if (ocupado) return;
    var textos = $('bi-texto').value.split('\n').map(function (t) { return t.trim(); }).filter(Boolean);
    if (!textos.length) { toast('Escriba ' + (esVia() ? 'una vía' : 'una frase') + ' por renglón.'); return $('bi-texto').focus(); }
    var z = esVia() ? zona : $('bi-zona').value, ya = filas.filter(function (f) { return f.clase === clase && String(f.zona) === z; });
    var nuevos = textos.filter(function (t, i) { return textos.findIndex(function (x) { return norm(x) === norm(t); }) === i && !ya.some(function (f) { return norm(f.texto) === norm(t); }); });
    if (!nuevos.length) { toast('Ya estaba' + (textos.length > 1 ? 'n todas.' : '.')); return; }
    var max = ya.reduce(function (m, f) { return Math.max(m, f.orden || 0); }, 0);
    ocupado = true; $('bi-agregar').disabled = true; $('bi-agregar').textContent = 'Guardando…';
    var res = await supabase.from('base_info').insert(nuevos.map(function (t, i) { return { clase: clase, zona: z, texto: t, orden: max + i + 1 }; })).select();
    ocupado = false; $('bi-agregar').disabled = false; $('bi-agregar').textContent = '＋ Agregar';
    if (res.error) return toast(explicar(res.error));
    $('bi-texto').value = '';
    toast(nuevos.length === 1 ? 'Agregada.' : nuevos.length + ' agregadas.' + (nuevos.length < textos.length ? ' Las repetidas no se agregaron.' : ''));
    cargar();
}
async function cambiar(id, datos) {
    var res = await supabase.from('base_info').update(datos).eq('id', id);
    if (res.error) { toast(explicar(res.error)); return false; }
    return true;
}
async function mover(f, paso) {
    var lista = deLaLista().filter(function (x) { return esVia() || String(x.zona) === String(f.zona); }), i = lista.indexOf(f), otra = lista[i + paso];
    if (!otra) return;
    // Se renumeran todas para que el orden quede limpio aunque vinieran con el mismo número
    lista.splice(i, 1); lista.splice(i + paso, 0, f);
    var cambios = lista.map(function (x, k) { return { x: x, orden: k + 1 }; }).filter(function (c) { return c.x.orden !== c.orden; });
    for (var c of cambios) { if (!(await cambiar(c.x.id, { orden: c.orden }))) return cargar(); }
    cargar();
}

// ---------- 📝 Ficha (ventana): agregar una con ficha o abrir la de una fila ----------
function opcionesZona(z) {
    $('bi-f-zona').innerHTML = (esVia() ? '' : '<option value="">Cualquier zona</option>') + ZONAS.map(function (x) { return '<option value="' + x + '">Zona ' + x + '</option>'; }).join('');
    $('bi-f-zona').value = z;
}
function enlacesFicha() {
    var mapa = enlaceMapa($('bi-f-direccion').value), foto = $('bi-f-foto').value.trim();
    $('bi-f-mapa').hidden = !mapa;
    if (mapa) $('bi-f-mapa').href = mapa;
    var ok = /^https:\/\/\S+$/i.test(foto);
    $('bi-f-ver-foto').hidden = !ok;
    if (ok) $('bi-f-ver-foto').href = foto;
}
function errorFicha(t) { $('bi-f-error').textContent = t || ''; $('bi-f-error').hidden = !t; }
function abrirFicha(f) {
    editando = f;
    var fi = f ? fichas[f.id] || {} : {};
    $('bi-dlg-titulo').textContent = f ? '📝 Ficha' : '📝 Agregar con ficha · ' + info(clase)[1].replace(/^\S+\s/, '');
    $('bi-f-texto').value = f ? f.texto : '';
    opcionesZona(f ? String(f.zona || '') : esVia() ? zona : $('bi-zona').value);
    $('bi-f-mensaje').value = fi.mensaje || '';
    $('bi-f-direccion').value = fi.direccion || '';
    $('bi-f-foto').value = fi.foto || '';
    $('bi-f-texto').placeholder = esVia() ? 'Ej.: Carrera 70 (de San Juan al Estadio)' : 'La frase tal como va en el reporte';
    errorFicha('');
    enlacesFicha();
    $('bi-dlg').showModal();
    $('bi-f-texto').focus();
}
async function guardarFicha() {
    if (guardandoFicha) return;
    var r = limpiarFicha({ texto: $('bi-f-texto').value, mensaje: $('bi-f-mensaje').value, direccion: $('bi-f-direccion').value, foto: $('bi-f-foto').value });
    if (r.error) return errorFicha(r.error);
    var z = $('bi-f-zona').value;
    if (esVia() && !z) return errorFicha('Elija la zona de la vía.');
    var repetida = filas.find(function (x) { return x.clase === clase && String(x.zona) === z && norm(x.texto) === norm(r.datos.texto) && (!editando || x.id !== editando.id); });
    if (repetida) return errorFicha('Ya está «' + repetida.texto + '» en ' + (z ? 'la zona ' + z : 'esta lista') + '. Ábrala con su botón Ficha para completarla.');
    guardandoFicha = true;
    $('bi-f-guardar').disabled = $('bi-f-cerrar').disabled = true;
    $('bi-f-guardar').textContent = 'Guardando…';
    var res;
    if (editando) res = await supabase.from('base_info').update(Object.assign({ zona: z }, r.datos)).eq('id', editando.id);
    else {
        var max = filas.filter(function (x) { return x.clase === clase && String(x.zona) === z; }).reduce(function (m, x) { return Math.max(m, x.orden || 0); }, 0);
        res = await supabase.from('base_info').insert(Object.assign({ clase: clase, zona: z, orden: max + 1 }, r.datos));
    }
    guardandoFicha = false;
    $('bi-f-guardar').disabled = $('bi-f-cerrar').disabled = false;
    $('bi-f-guardar').textContent = 'Guardar';
    if (res.error) return errorFicha(explicar(res.error));
    var nueva = !editando;
    $('bi-dlg').close();
    toast(nueva ? 'Agregada con su ficha.' : 'Ficha guardada.');
    if (esVia() && z !== zona) { zona = z; guardarLocal('base_info_zona', zona); }
    cargar();
}
function prepararFicha() {
    $('bi-con-ficha').onclick = function () { abrirFicha(null); };
    $('bi-f-guardar').onclick = guardarFicha;
    $('bi-f-cerrar').onclick = function () { if (!guardandoFicha) $('bi-dlg').close(); };
    ['bi-f-direccion', 'bi-f-foto'].forEach(function (id) { $(id).addEventListener('input', enlacesFicha); });
    $('bi-f-texto').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); guardarFicha(); } });
    // Mientras guarda no se cierra (ni con Esc ni tocando afuera); al cerrar queda vacía
    $('bi-dlg').addEventListener('cancel', function (ev) { if (guardandoFicha) ev.preventDefault(); });
    $('bi-dlg').addEventListener('click', function (ev) { if (ev.target === this && !guardandoFicha) this.close(); });
    $('bi-dlg').addEventListener('close', function () {
        editando = null;
        errorFicha('');
        ['bi-f-texto', 'bi-f-mensaje', 'bi-f-direccion', 'bi-f-foto'].forEach(function (id) { $(id).value = ''; });
        enlacesFicha();
    });
}

async function arrancar() {
    iniciarEncabezado();
    $('bi-clases').addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-clase]');
        if (!b) return;
        clase = b.dataset.clase; guardarLocal('base_info_clase', clase);
        pintar();
    });
    $('bi-zona').onchange = function () { if (esVia()) { zona = this.value; guardarLocal('base_info_zona', zona); pintar(); } };
    $('bi-agregar').onclick = agregar;
    $('bi-lista').addEventListener('click', async function (ev) {
        var li = ev.target.closest('[data-id]'), f = li && filas.find(function (x) { return x.id === li.dataset.id; });
        if (!f || !conSesion) return;
        var b = ev.target.closest('button');
        if (!b || b.disabled) return;
        if (b.hasAttribute('data-ficha')) return abrirFicha(f);
        if (b.dataset.mover) return mover(f, +b.dataset.mover);
        if (!admin) return;
        if (b.hasAttribute('data-ocultar')) { if (await cambiar(f.id, { activo: f.activo === false })) cargar(); return; }
        if (b.hasAttribute('data-borrar')) {
            if (!await confirmar('¿Borrar esta frase?', '«' + f.texto + '»\nSi solo no quiere que salga en las listas, mejor use «Ocultar».', 'Borrar')) return;
            var res = await supabase.from('base_info').delete().eq('id', f.id);
            if (res.error) return toast(explicar(res.error));
            toast('Borrada.'); cargar();
        }
    });
    $('bi-lista').addEventListener('change', async function (ev) {
        if (!ev.target.matches('.bi-edit')) return;
        var li = ev.target.closest('[data-id]'), f = filas.find(function (x) { return x.id === li.dataset.id; }), t = ev.target.value.replace(/\s*[\r\n]+\s*/g, ' ').trim();
        if (!f || t === f.texto) return;
        if (!t) { ev.target.value = f.texto; return toast('Para quitarla use 🙈 Ocultar o 🗑.'); }
        if (await cambiar(f.id, { texto: t })) { f.texto = t; toast('Guardado.'); } else ev.target.value = f.texto;
    });
    $('bi-lista').addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && !ev.isComposing && ev.target.matches('.bi-edit')) { ev.preventDefault(); ev.target.blur(); } });
    $('bi-lista').addEventListener('input', function (ev) { if (ev.target.matches('.bi-edit')) crecer(ev.target); });
    window.addEventListener('resize', crecerTodas);
    $('btn-recargar').onclick = cargar;
    prepararFicha();
    if (!configurado) { $('estado').textContent = 'Falta la conexión con Supabase (.env).'; return; }
    var usuario = await asegurarSesion(supabase);
    conSesion = true;
    var salir = $('btn-salir');
    salir.hidden = false;
    salir.title = 'Cerrar sesión de ' + usuario.email;
    salir.onclick = function () { cerrarSesion(supabase); };
    aplicarPermisos(supabase, usuario);
    admin = await esAdmin(supabase);
    cargar();
}

arrancar();
