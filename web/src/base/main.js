// base.html: 📚 Base de información. Las vías principales de cada zona y las frases de RCD, voluminosos, material vegetal
// y otras actividades, en Supabase (public.base_info, 0037). Todos la ven; solo el administrador la cambia (la base lo
// comprueba con es_admin(), aquí solo se esconden los botones). La lógica para leerla y usarla está en ../base_info.js.
import '../diario/estilos.css';
import './estilos.css';
import { iniciarEncabezado } from '../encabezado.js';
import { supabase, configurado } from '../supabase.js';
import { asegurarSesion, cerrarSesion, aplicarPermisos, esAdmin } from '../sesion.js';
import { CLASES, leerBase, copiaBase, ordenZonas } from '../base_info.js';

var $ = function (id) { return document.getElementById(id); };
var ZONAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
var filas = [], admin = false, clase = leerLocal('base_info_clase', 'via'), zona = leerLocal('base_info_zona', '2'), ocupado = false;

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
    $('bi-zona').innerHTML = (esVia() ? '' : '<option value="">Cualquier zona</option>') + ZONAS.map(function (z) {
        var n = filas.filter(function (f) { return f.clase === 'via' && String(f.zona) === z && f.activo !== false; }).length;
        return '<option value="' + z + '">Zona ' + z + (esVia() && n ? ' (' + n + ')' : '') + '</option>';
    }).join('');
    if (esVia() && !zona) zona = '2';
    $('bi-zona').value = esVia() ? zona : $('bi-zona').value;
    $('bi-zona-ayuda').textContent = esVia() ? 'En el reporte salen como «Zona ' + zona + ': vía, vía».' : 'Con zona, la frase sale primero cuando se reporta esa zona.';
    $('bi-texto').placeholder = esVia() ? 'Una vía por renglón. Ej.:\nAv San Juan\nCarrera 70' : 'Una frase por renglón, tal como va en el reporte. Ej.:\nSe identifican RCD sobre la Avenida 80, reportados en el grupo.';
    $('bi-ayuda').textContent = info(clase)[2] + '.';
    $('bi-nuevo').hidden = !admin;
    $('bi-solo-ver').hidden = admin;
}
function pintarLista() {
    var lista = deLaLista(), titulo = esVia() ? info(clase)[1] + ' · Zona ' + zona : info(clase)[1];
    $('estado').hidden = true;
    if (!lista.length) {
        $('bi-lista').innerHTML = '<section class="tarjeta"><h2>' + esc(titulo) + '</h2><div class="sub">Todavía no hay nada aquí.' + (admin ? ' Escríbalo arriba y toque ＋ Agregar.' : '') + '</div></section>';
        return;
    }
    var grupoAnt = null;
    var html = lista.map(function (f, i) {
        var g = esVia() ? '' : (f.zona ? 'Zona ' + f.zona : 'Cualquier zona'), cab = '';
        if (g !== grupoAnt) { cab = (grupoAnt !== null ? '</ul>' : '') + (g ? '<h3 class="bi-grupo">' + esc(g) + '</h3>' : '') + '<ul class="bi-filas">'; grupoAnt = g; }
        var oculta = f.activo === false;
        return cab + '<li class="bi-fila' + (oculta ? ' oculta' : '') + '" data-id="' + f.id + '">' +
            (admin ? '<input class="bi-edit" value="' + esc(f.texto) + '" aria-label="Texto" maxlength="600">' : '<span class="bi-txt">' + esc(f.texto) + '</span>') +
            (oculta ? '<span class="bi-etq">Oculta</span>' : '') +
            (admin ? '<span class="bi-botones">' +
                '<button type="button" class="secundario pequeno" data-mover="-1" title="Subir" aria-label="Subir"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
                '<button type="button" class="secundario pequeno" data-mover="1" title="Bajar" aria-label="Bajar"' + (i === lista.length - 1 ? ' disabled' : '') + '>↓</button>' +
                '<button type="button" class="secundario pequeno" data-ocultar title="' + (oculta ? 'Volver a mostrarla en las listas' : 'Quitarla de las listas sin borrarla') + '">' + (oculta ? '👁 Mostrar' : '🙈 Ocultar') + '</button>' +
                '<button type="button" class="secundario pequeno bi-borrar" data-borrar title="Borrar" aria-label="Borrar">🗑</button></span>' : '') +
            '</li>';
    }).join('') + '</ul>';
    $('bi-lista').innerHTML = '<section class="tarjeta"><h2>' + esc(titulo) + ' <span class="sub">' + lista.filter(function (f) { return f.activo !== false; }).length + ' en uso</span></h2>' + html + '</section>';
}
function pintar() { pintarOpciones(); pintarLista(); }

async function cargar() {
    $('estado').hidden = false; $('estado').textContent = 'Cargando…';
    filas = await leerBase(supabase, true);
    if (!filas.length && !copiaBase().length && !navigator.onLine) $('estado').textContent = 'Sin señal y sin copia en este equipo.';
    pintar();
}
function explicar(error) {
    var m = String(error && error.message || error || '');
    if (/base_info/.test(m) && /exist|schema cache/i.test(m)) return 'Falta crear la tabla en Supabase (migración 0037).';
    if (/row-level security|permission/i.test(m)) return 'Solo el administrador puede cambiar la base.';
    return navigator.onLine ? 'No se pudo guardar: ' + m : 'Sin señal: vuelva a intentarlo cuando haya conexión.';
}
async function agregar() {
    if (ocupado) return;
    var textos = $('bi-texto').value.split('\n').map(function (t) { return t.trim(); }).filter(Boolean);
    if (!textos.length) { toast('Escriba ' + (esVia() ? 'una vía' : 'una frase') + ' por renglón.'); return $('bi-texto').focus(); }
    var z = esVia() ? zona : $('bi-zona').value, ya = filas.filter(function (f) { return f.clase === clase && String(f.zona) === z; });
    var norm = function (t) { return t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' '); };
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
        if (!f || !admin) return;
        var b = ev.target.closest('button');
        if (!b || b.disabled) return;
        if (b.dataset.mover) return mover(f, +b.dataset.mover);
        if (b.hasAttribute('data-ocultar')) { if (await cambiar(f.id, { activo: f.activo === false })) cargar(); return; }
        if (b.hasAttribute('data-borrar')) {
            if (!confirm('¿Borrar «' + f.texto + '»? Si solo no quiere que salga en las listas, mejor use «Ocultar».')) return;
            var res = await supabase.from('base_info').delete().eq('id', f.id);
            if (res.error) return toast(explicar(res.error));
            toast('Borrada.'); cargar();
        }
    });
    $('bi-lista').addEventListener('change', async function (ev) {
        if (!ev.target.matches('.bi-edit')) return;
        var li = ev.target.closest('[data-id]'), f = filas.find(function (x) { return x.id === li.dataset.id; }), t = ev.target.value.trim();
        if (!f || t === f.texto) return;
        if (!t) { ev.target.value = f.texto; return toast('Para quitarla use 🙈 Ocultar o 🗑.'); }
        if (await cambiar(f.id, { texto: t })) { f.texto = t; toast('Guardado.'); } else ev.target.value = f.texto;
    });
    $('bi-lista').addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && ev.target.matches('.bi-edit')) ev.target.blur(); });
    $('btn-recargar').onclick = cargar;
    if (!configurado) { $('estado').textContent = 'Falta la conexión con Supabase (.env).'; return; }
    var usuario = await asegurarSesion(supabase);
    var salir = $('btn-salir');
    salir.hidden = false;
    salir.title = 'Cerrar sesión de ' + usuario.email;
    salir.onclick = function () { cerrarSesion(supabase); };
    aplicarPermisos(supabase, usuario);
    admin = await esAdmin(supabase);
    cargar();
}

arrancar();
