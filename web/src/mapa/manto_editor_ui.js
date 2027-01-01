// ✏️ Editor de 🌱 Manto Verde: descripción general y por sección, dibujo del lote, lista con filtros y documento «CAMBIOS».
// Lo editado vive en la tabla manto_lotes (0056), una fila por microrruta, y va encima de los archivos manto_<cuadrilla>.js.
// Las cuentas están en manto_lote.js; el Excel, en manto_excel.js. El mapa llega por window.MantoVerde.api (manto_verde.js).
import { supabase, configurado } from '../supabase.js';
import { porPartes } from '../delta.js';
import { textoError } from '../errores.js';
import { hoy } from '../subsanaciones/util.js';
import { confirmar } from '../subsanaciones/ui.js';
import { abrir, cerrar, aGrados, deGrados, m2, restar, limpiar, unir, anilloSeCruza, puntoDentro, caja, copiar, conDibujos, agregarParte, pasarParte, limpiarDoc, faltaDoc,
    nuevoId, areaDoc, areaG, descripcionCompleta } from './manto_lote.js';
import { filasCambios, armarLibro, nombreArchivo } from './manto_excel.js';
import * as H from './manto_editor_html.js';
import './rapido.css';
import './manto_editor.css';

var V = window.MantoVerde, api = null, usuario = '', estado = 'cargando';   // cargando · sesion · senal · falta · listo
var ligeras = {}, filas = {}, pedidas = {};                                 // lo editado: resumen de todas · filas completas · cuadrillas ya traídas
var BORRADOR = 'manto_borrador', LIGERA = 'mr, cuadrilla, estado, quien, actualizado', PREF = 'manto_lista_filtro';
var ed = null, capa = null, barra = null, ocupado = false;
function fecha(t) { var d = new Date(t); return isNaN(d) ? '' : d.toLocaleString('es-CO', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }); }
function leer(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
function guardarLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } }
function borrarLS(k) { try { localStorage.removeItem(k); } catch (e) { /* nada */ } }
function info(mr) { return V.resumenDe(mr) || { m: mr, l: '', c: '', e: 'revisar', p: 0 }; }
function nombre(mr) { var i = info(mr); return (i.l ? 'Lote ' + i.l + ' · ' : '') + mr; }
function conTiempo(pedido, ms) {
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, ms || 25000);
    return pedido.abortSignal(c.signal).then(function (r) { clearTimeout(t); return r; }, function (e) { clearTimeout(t); throw e; });
}
function motivo(e) { return navigator.onLine === false || /abort|fetch|network/i.test((e && e.message) || '') ? 'no hay buena señal' : /row-level security|JWT/i.test((e && e.message) || '') ? 'la sesión venció o esta cuenta no tiene permiso' : textoError(e); }

// ---------- Lo editado ----------
async function cargar() {
    if (!configurado || !supabase) { estado = 'falta'; return; }
    var s = await supabase.auth.getSession(), ses = s.data && s.data.session;
    if (!ses) { estado = 'sesion'; return; }
    usuario = ses.user.id;
    var antes = estado;
    try {
        var ok = await supabase.rpc('entra_manto');
        if (ok.error) throw ok.error;
        if (ok.data !== true) { estado = 'falta'; return; }
        var l = await porPartes(async function (a, b) { var r = await supabase.from('manto_lotes').select(LIGERA).order('mr').range(a, b); if (r.error) throw r.error; return r.data; });
        ligeras = {};
        l.forEach(function (x) { ligeras[x.mr] = x; });
        Object.keys(filas).forEach(function (m) { if (!ligeras[m]) quitarFila(m); });   // otra persona lo volvió al original
        V.estados(ligeras);
        estado = 'listo';
        await Promise.all(V.cargadas().map(traer));
    } catch (e) { 
        // Una falla de señal a media jornada no quita la edición
        if (antes === 'listo') throw e;
        estado = /^(42P01|42883|PGRST20[25])$/.test(e.code || '') ? 'falta' : 'senal';
    }
}
// Las filas completas (con el dibujo) se bajan por cuadrilla, al prenderla
function traer(c) {
    if (estado !== 'listo') return Promise.resolve();
    if (pedidas[c]) return pedidas[c];
    if (!Object.keys(ligeras).some(function (m) { return ligeras[m].cuadrilla === c; })) return (pedidas[c] = Promise.resolve());
    pedidas[c] = porPartes(async function (a, b) { var r = await supabase.from('manto_lotes').select('*').eq('cuadrilla', c).order('mr').range(a, b); if (r.error) throw r.error; return r.data; }, 200)
        .then(function (l) {
            // Una fila dañada se salta: no deja a los demás sin editar
            var mal = l.filter(function (f) { try { V.docs[f.mr] = f; V.lotesDe(f.mr); poner(f); return false; } catch (e) { delete V.docs[f.mr]; delete filas[f.mr]; return true; } });
            if (mal.length) api.toast('No se pudo leer lo editado en ' + mal.map(function (f) { return f.mr; }).join(', ') + ': se ve el original. Avise al administrador.');
        });
    pedidas[c].catch(function () { delete pedidas[c]; });
    return pedidas[c];
}
function poner(f) {
    filas[f.mr] = f;
    ligeras[f.mr] = { mr: f.mr, cuadrilla: f.cuadrilla, estado: f.estado, quien: f.quien, actualizado: f.actualizado };
    V.docs[f.mr] = f;
    absorber();
    V.estados(ligeras);
    if (!ed || ed.mr !== f.mr) api.reponer(f.mr, V.lotesDe(f.mr));
}
function quitarFila(mr) { delete filas[mr]; delete ligeras[mr]; delete V.docs[mr]; absorber(); V.estados(ligeras); api.reponer(mr, V.lotesDe(mr)); }
function absorber() { if (window.MantoDibujo) window.MantoDibujo.absorbidos([].concat.apply([], Object.keys(filas).map(function (m) { return filas[m].dibujos || []; }))); }
function dibujosDe(mr) { return window.MantoDibujo ? window.MantoDibujo.de(mr) : []; }
// El lote como está hoy: lo editado o, si nadie lo ha tocado, lo de los archivos; con lo de ✏️ Dibujar parte sumado
function docDe(mr) {
    var f = filas[mr], d = f ? { mr: mr, cuadrilla: f.cuadrilla, descripcion: f.descripcion, direccion: f.direccion, estado: f.estado, nota: f.nota, secciones: copiar(f.secciones), dibujos: (f.dibujos || []).slice() } : V.docBase(mr);
    return conDibujos(d, dibujosDe(mr));
}
function asegurar(c) { return new Promise(function (ok, mal) { var fn = function () { ok(); }; fn.siFalla = function () { mal(new Error('no se pudo bajar la cuadrilla ' + c)); }; api.asegurar(c, fn); }).then(function () { return traer(c); }); }

// ---------- La ventana ----------
var dlg = null, alCerrar = null, propio = false;   // propio: la ventana la cerró el código
function el(k) { return dlg.querySelector('[data-mve="' + k + '"]'); }
function decir(t, mal) { el('estado').textContent = t || ''; el('estado').className = 'mr-estado' + (mal ? ' error' : ''); }
function trabajando(si) { ocupado = si; dlg.querySelectorAll('button, input, textarea, select').forEach(function (b) { b.inert = si; }); el('pie').style.opacity = si ? .6 : ''; }
function ventana(o) {
    if (!dlg) {
        dlg = document.createElement('dialog');
        dlg.className = 'mr-dlg mve-dlg';
        dlg.setAttribute('aria-labelledby', 'mve-titulo');
        dlg.innerHTML = '<div class="cuerpo"><h2 id="mve-titulo"></h2><p class="sub" data-mve="sub"></p><div class="mr-cont" data-mve="cont"></div><div class="mr-estado" data-mve="estado" role="status" aria-live="polite"></div></div><div class="pie" data-mve="pie"></div>';
        document.body.appendChild(dlg);
        dlg.addEventListener('cancel', function (ev) { ev.preventDefault(); if (!ocupado) pedirCierre(); });
        // El navegador puede cerrarla aunque se le diga que no (Esc dos veces, «atrás» en el celular): con un lote abierto, vuelve
        dlg.addEventListener('close', function () {
            if (dlg.open) return;
            var p = propio; propio = false;
            if (p) return;
            if (ed && !ed.enMapa || ocupado) dlg.showModal(); else cerrarVentana();
        });
        dlg.addEventListener('click', function (ev) { if (ev.target === dlg && !ocupado) pedirCierre(); });
    }
    if (dlg.open) { propio = true; dlg.close(); }
    ocupado = false;
    dlg.querySelector('h2').textContent = o.titulo;
    el('sub').textContent = o.sub || ''; el('sub').hidden = !o.sub;
    var viejo = el('cont'), cont = viejo.cloneNode(false);
    viejo.replaceWith(cont); cont.innerHTML = o.html; decir('');
    el('pie').innerHTML = '';
    alCerrar = o.alCerrar || null;
    [{ texto: 'Cerrar', fn: pedirCierre }].concat(o.acciones || []).forEach(function (a) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = a.clase || 'secundario'; b.textContent = a.texto;
        if (a.id) b.dataset.id = a.id;
        b.addEventListener('click', a.fn);
        el('pie').appendChild(b);
    });
    dlg.showModal(); propio = false;
    dlg.querySelector('.cuerpo').scrollTop = 0;
    return cont;
}
async function pedirCierre() { if (alCerrar && (await alCerrar()) === false) return; cerrarVentana(); }
function cerrarVentana() { alCerrar = null; if (dlg && dlg.open) { propio = true; dlg.close(); } el('cont').innerHTML = ''; decir(''); }
// Si al abrir no hubo señal, se intenta otra vez. '' = se puede
async function noSePuede() {
    if (estado === 'senal') await cargar();
    return estado === 'listo' ? '' : estado === 'sesion' ? 'Para editar, inicie sesión en la app y vuelva a abrir Manto Verde.' : estado === 'falta' ? 'Todavía no se puede: falta la tabla en la base (migración 0056) o esta cuenta no tiene acceso.'
        : estado === 'cargando' ? 'Cargando lo editado… intente en un momento.' : 'No se pudo consultar lo editado (¿sin señal?). Intente otra vez cuando vuelva la señal.';
}

// ---------- Editar los textos ----------
// Solo el propio: en un equipo compartido puede haber uno de otra cuenta
function quitarBorrador() { var b = leer(BORRADOR, null); if (b && b.usuario === usuario) borrarLS(BORRADOR); }
function guardarBorrador() { if (ed && ed.cambio) guardarLS(BORRADOR, { mr: ed.mr, usuario: usuario, version: ed.version, doc: ed.doc }); }
async function editar(mr, enMapa, sec, traido) {
    mr = String(mr || '').toUpperCase();
    var no = await noSePuede();
    if (no) return api.toast(no);
    if (ed || (window.MantoDibujo && window.MantoDibujo.ocupado())) return api.toast('Ya hay un lote abierto: guárdelo o cancélelo primero.');
    var c = info(mr).c;
    try { if (c) await asegurar(c); } catch (e) { return api.toast('No se pudo abrir el lote: ' + motivo(e) + '.'); }
    if (ed) return;
    // Lo que otra persona guardó desde que se abrió la página
    try {
        var fr = await conTiempo(supabase.from('manto_lotes').select('*').eq('mr', mr).maybeSingle(), 10000);
        if (fr.error) throw fr.error;
        if (ed) return;
        if (!fr.data && filas[mr]) quitarFila(mr);
        else if (fr.data && (!filas[mr] || filas[mr].version !== fr.data.version)) poner(fr.data);
    } catch (e) { api.toast('No se pudo revisar si alguien más cambió este lote: ' + motivo(e) + '. Se abre lo último que se leyó.'); }
    if (ed) return;
    // Sin polígono en el mapa, el texto sale de la plantilla oficial
    if (!filas[mr] && !V.docBase(mr).descripcion) try {
        var o = await conTiempo(supabase.from('manto_plantilla').select('fila').eq('mr', mr).order('n').limit(1));
        if (o.data && o.data[0]) V.sinPoligono(mr, o.data[0].fila);
    } catch (e) { /* se escribe a mano */ }
    if (ed) return;
    var b = leer(BORRADOR, null), mio = b && b.mr === mr && b.usuario === usuario && b.doc;
    var otro = b && b.usuario === usuario && b.mr !== mr ? b.mr : '';
    if (otro && !(await confirmar('¿Perder lo de ' + nombre(otro) + '?', 'Quedó sin guardar lo que cambió en ese lote. Si abre ' + nombre(mr) + ', se pierde.', 'Perderlo y seguir'))) return;
    if (ed) return;
    if (otro) quitarBorrador();
    ed = { mr: mr, c: c, doc: traido ? copiar(traido) : mio ? b.doc : docDe(mr), version: mio ? b.version : filas[mr] ? filas[mr].version : 0, cambio: !!(mio || traido), recuperado: !!mio, antes: [], sel: null, modo: '', pts: [], error: '' };
    if (enMapa) aMapa(sec); else textos();
}
function cambiar(fn) { ed.antes.push(JSON.stringify(ed.doc)); if (ed.antes.length > 60) ed.antes.shift(); fn(ed.doc); ed.cambio = true; ed.error = ''; guardarBorrador(); }
function seguroPerder() { return ed.cambio ? confirmar('¿Perder los cambios?', 'Hay cambios sin guardar en ' + nombre(ed.mr) + '.', 'Perderlos', 'Seguir editando') : Promise.resolve(true); }
async function descartar() {
    if (!(await seguroPerder())) return false;
    quitarBorrador(); ed = null;
    return true;
}
function textos(foco) {
    var mr = ed.mr, f = filas[mr], i = info(mr);
    var x = { contrato: V.contrato(mr), editado: f || null, fecha: f ? fecha(f.actualizado) : '', recuperado: ed.recuperado, propuesta: ed.propuesta };
    var cont = ventana({ titulo: '✏️ ' + nombre(mr), sub: 'Cuadrilla ' + i.c + '. Es una propuesta: no cambia el lote oficial. Sale en el documento «CAMBIOS» con cada sección separada.', html: H.editor(ed.doc, x),
        acciones: [{ texto: '🕘 Versiones', fn: versiones }, { texto: '📄 Ver completa', fn: verCompleta }, { texto: '🗺 Editar el dibujo', fn: function () { cerrarVentana(); aMapa(); } }, { texto: '💾 Guardar', clase: 'primario', fn: guardar }],
        alCerrar: descartar });
    ed.recuperado = false;
    var pintar = function (id) {
        var y = dlg.querySelector('.cuerpo').scrollTop;
        cont.innerHTML = H.editor(ed.doc, x);
        dlg.querySelector('.cuerpo').scrollTop = y;
        var li = id && cont.querySelector('[data-id="' + id + '"]');
        if (li) { li.scrollIntoView({ block: 'nearest' }); li.querySelector('textarea').focus({ preventScroll: true }); }
    };
    cont.addEventListener('input', function (ev) {
        var t = ev.target, li = t.closest('[data-id]');
        if (t.dataset.doc) ed.doc[t.dataset.doc] = t.value;
        else if (t.dataset.k && li) ed.doc.secciones.filter(function (s) { return s.id === li.dataset.id; })[0][t.dataset.k] = t.value;
        else return;
        ed.cambio = true; guardarBorrador();
    });
    cont.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-ac]');
        if (!b) return;
        var li = b.closest('[data-id]'), id = li && li.dataset.id, l = ed.doc.secciones, k = l.findIndex(function (s) { return s.id === id; }), que = b.dataset.ac;
        if (que === 'propuesta') { cambiar(function (d) { d.descripcion = ed.propuesta; }); return pintar(); }
        if (que === 'nueva') { var n = nuevoId(); cambiar(function (d) { d.secciones.push({ id: n, nombre: '', texto: '', g: [] }); }); return pintar(n); }
        if (que === 'mapa') { cerrarVentana(); return aMapa(id); }
        if (que === 'quitar' && b.dataset.seguro !== '1') { b.dataset.seguro = '1'; b.textContent = '¿?'; b.title = 'Toque otra vez para quitarla con su dibujo'; return decir('Toque otra vez para quitar la sección ' + (k + 1) + (l[k].g.length ? ' con su dibujo.' : '.')); }
        cambiar(function (d) {
            if (que === 'quitar') d.secciones.splice(k, 1);
            else { var o = que === 'subir' ? k - 1 : k + 1, s = d.secciones[k]; d.secciones[k] = d.secciones[o]; d.secciones[o] = s; }
        });
        decir(''); pintar();
    });
    if (foco) pintar(foco);
    // La propuesta de 📝 Revisar la descripción: la base solo se la entrega a quien puede ver el contrato
    if (ed.propuesta === undefined) {
        var este = ed;
        ed.propuesta = '';
        supabase.from('lotes_desc_revision').select('propuesta').eq('mr', mr).maybeSingle().then(function (r) {
            var p = r.data && String(r.data.propuesta || '').replace(/^\s*PROPUESTO(?:\s*\(confirmar\))?\s*:\s*/i, '').trim();
            if (!p || ed !== este || p === ed.doc.descripcion) return;
            ed.propuesta = x.propuesta = p;
            if (dlg.open && cont.isConnected && !cont.contains(document.activeElement)) pintar();
        }, function () { /* sin permiso o sin señal: no aparece */ });
    }
}
function verCompleta() {
    var t = descripcionCompleta(limpiarDoc(ed.doc));
    var cont = ventana({ titulo: '📄 ' + nombre(ed.mr), sub: 'Así queda la casilla DESCRIPCION del documento «CAMBIOS».', html: '<div class="mve-completa"></div>', acciones: [{ texto: '📋 Copiar', clase: 'primario', fn: function () {
        navigator.clipboard.writeText(t).then(function () { decir('Copiado.'); }, function () { decir('No se pudo copiar: selecciónelo y cópielo a mano.', true); });
    } }], alCerrar: function () { setTimeout(textos, 0); } });
    cont.firstChild.textContent = t;
}
async function versiones() {
    var mr = ed.mr, este = ed, cont = ventana({ titulo: '🕘 Versiones de ' + nombre(mr), sub: 'Abrir una versión no la guarda: la revisa y, si es la que quiere, toca Guardar.', html: '<p class="mr-vacio">Leyendo…</p>',
        acciones: filas[mr] ? [{ texto: '↩ Volver al original', fn: async function () {
            if (!(await confirmar('¿Volver al original?', 'Se quita todo lo editado en ' + nombre(mr) + ': vuelven el dibujo y el texto originales. Lo de hoy queda en Versiones.', 'Volver al original'))) return;
            trabajando(true);
            try {
                var r = await conTiempo(supabase.from('manto_lotes').delete().eq('mr', mr).eq('version', filas[mr].version).select('mr'));
                if (r.error) throw r.error;
                if (!r.data.length) throw new Error('otra persona lo cambió hace un momento: recargue la página');
                ed = null; quitarBorrador(); trabajando(false); cerrarVentana(); quitarFila(mr); api.toast('↩ ' + nombre(mr) + ' volvió al original.');
            } catch (e) { trabajando(false); decir('No se pudo: ' + motivo(e) + '.', true); }
        } }] : [], alCerrar: function () { setTimeout(textos, 0); } });
    try {
        var r = await supabase.from('manto_lotes_historial').select('id, fila').eq('mr', mr).order('id', { ascending: false }).limit(30);
        if (r.error) throw r.error;
        if (!cont.isConnected || ed !== este) return;
        cont.innerHTML = H.historial(r.data, fecha);
        cont.addEventListener('click', function (ev) {
            var b = ev.target.closest('[data-ver]'), h = b && r.data.filter(function (x) { return String(x.id) === b.dataset.ver; })[0];
            if (!h) return;
            cambiar(function (d) { ['descripcion', 'direccion', 'estado', 'nota', 'secciones'].forEach(function (k) { d[k] = copiar(h.fila[k]); }); });
            textos();
            decir('Versión del ' + fecha(h.fila.actualizado) + ' abierta. Toque Guardar para dejarla.');
        });
    } catch (e) { if (cont.isConnected) cont.innerHTML = '<p class="mr-vacio">No se pudieron leer: ' + H.esc(motivo(e)) + '.</p>'; }
}
async function guardar() {
    if (ocupado) return;
    var d = limpiarDoc(ed.doc), falta = faltaDoc(d), enDlg = dlg && dlg.open;
    if (falta) {
        if (!enDlg) { salirMapa(); textos(); }
        var c = falta.id ? el('cont').querySelector('[data-id="' + falta.id + '"]') : el('cont').querySelector('[data-doc="' + falta.campo + '"]');
        if (c) { if (falta.id) c.classList.add('mal'); c.scrollIntoView({ block: 'center' }); (falta.id ? c.querySelector('textarea') : c).focus({ preventScroll: true }); }
        return decir(falta.texto, true);
    }
    var a = ed, fila = { cuadrilla: a.c, descripcion: d.descripcion, direccion: d.direccion, estado: d.estado, nota: d.nota, secciones: d.secciones, dibujos: d.dibujos || [], area: Math.round(areaDoc(d)) };
    if (enDlg) { trabajando(true); decir('Guardando…'); } else { ocupado = true; pintarBarra(); }
    try {
        var r = await conTiempo(a.version ? supabase.from('manto_lotes').update(fila).eq('mr', a.mr).eq('version', a.version).select() : supabase.from('manto_lotes').insert(Object.assign({ mr: a.mr }, fila)).select());
        if (r.error && r.error.code !== '23505') throw r.error;
        if (r.error || !r.data.length) return await choque(a, fila, enDlg);
        terminarGuardado(a, r.data[0], enDlg);
    } catch (e) { fallo('No se guardó: ' + motivo(e) + '. Lo que hizo sigue aquí y en este equipo; vuelva a tocar Guardar.', enDlg); }
}
function fallo(t, enDlg) { if (enDlg) { trabajando(false); decir(t, true); } else { ocupado = false; ed.error = t; pintarBarra(); } }
function terminarGuardado(a, f, enDlg) {
    ocupado = false; quitarBorrador();
    if (enDlg) { trabajando(false); cerrarVentana(); } else salirMapa();
    ed = null; poner(f);
    // La ficha que estaba abierta era de los polígonos de antes
    api.map.closePopup(); document.getElementById('ficha-cerrar').click();
    var c = api.capas(a.mr)[0];
    if (c && api.map.hasLayer(c)) c.fire('click', { latlng: c.getBounds().getCenter() });
    api.toast('💾 Guardado · ' + nombre(a.mr) + ' · ' + H.num(f.area) + ' m².');
}
// Otra persona guardó antes, o un intento anterior sí llegó y se perdió la respuesta
async function choque(a, fila, enDlg) {
    var r = await conTiempo(supabase.from('manto_lotes').select('*').eq('mr', a.mr).maybeSingle());
    if (r.error) throw r.error;
    var f = r.data;
    if (f && f.usuario === usuario && f.descripcion === fila.descripcion && f.direccion === fila.direccion && f.nota === fila.nota && f.estado === fila.estado && JSON.stringify(f.secciones.map(orden)) === JSON.stringify(fila.secciones.map(orden))) return terminarGuardado(a, f, enDlg);
    ocupado = false;
    if (enDlg) trabajando(false);
    if (!(await confirmar(f ? (f.quien || 'Otra persona') + ' guardó este lote antes' : 'Otra persona lo volvió al original', (f ? 'Fue el ' + fecha(f.actualizado) + ', mientras usted editaba. ' : 'Fue mientras usted editaba. ') +
        'Si guarda lo suyo encima, lo de esa persona queda en Versiones.', 'Guardar lo mío', 'Seguir editando'))) return fallo('No se guardó.', enDlg);
    a.version = f ? f.version : 0;
    return guardar();
}
function orden(s) { return [s.id, s.nombre, s.texto, s.g]; }   // la base no conserva el orden de las claves

// ---------- Editar el dibujo ----------
function latlng(p) { var g = aGrados(p); return [g[1], g[0]]; }
function sec(id) { return ed.doc.secciones.filter(function (s) { return s.id === id; })[0]; }
function indice(id) { return ed.doc.secciones.findIndex(function (s) { return s.id === id; }); }
function aMapa(id) {
    ed.enMapa = true; ed.sel = null; ed.modo = ''; ed.pts = []; ed.error = '';
    api.map.closePopup(); document.getElementById('ficha-cerrar').click();
    document.body.classList.add('mvd-dibujando', 'mve-editando');
    api.map.doubleClickZoom.disable();
    if (ed.c && api.activas().indexOf(ed.c) === -1) api.prender(ed.c);
    api.reponer(ed.mr, []);
    capa = api.L.layerGroup().addTo(api.map);
    var s = id && sec(id);
    if (s && s.g.length) ed.sel = { id: id, i: 0 };
    var m = abrir(s && s.g.length ? s.g : [].concat.apply([], ed.doc.secciones.map(function (x) { return x.g; })));
    pintarBarra();   // primero la barra: el lote se encuadra en lo que ella deja libre
    if (m.length) { var c = caja(m); api.map.fitBounds([latlng([c[0], c[1]]), latlng([c[2], c[3]])], { paddingTopLeft: [32, 16], paddingBottomRight: [32, barra.offsetHeight + 32], maxZoom: 20 }); }
    pintar();
}
function salirMapa() {
    if (capa) api.map.removeLayer(capa);
    capa = null; barra.hidden = true; ed.enMapa = false; ed.sel = null; ed.modo = ''; ed.pts = [];
    document.body.classList.remove('mvd-dibujando', 'mve-editando');
    api.map.doubleClickZoom.enable();
    api.reponer(ed.mr, V.lotesDe(ed.mr));
}
var MAX_VERTICES = 120;
function pintar() {
    if (!ed || !ed.enMapa) return;
    capa.clearLayers();
    ed.doc.secciones.forEach(function (s, k) {
        if (!s.g.length) return;
        var m = abrir(s.g);
        m.forEach(function (pol, i) {
            var el = ed.sel && ed.sel.id === s.id && ed.sel.i === i;
            api.L.polygon(pol.map(function (r) { return r.map(latlng); }), { pane: 'editor', renderer: lienzo, interactive: false, color: el ? '#111827' : H.color(k), weight: el ? 4 : 2, fillColor: H.color(k), fillOpacity: ed.sel && !el ? .25 : .45 }).addTo(capa);
        });
        api.L.marker(latlng(puntoDentro(m)), { interactive: false, keyboard: false, icon: api.L.divIcon({ className: 'mve-num', iconSize: [30, 22], html: '<b>' + (k + 1) + '</b>' }) }).addTo(capa);
    });
    if (ed.modo) pintarTrazo(); else if (ed.sel) pintarVertices();
    pintarBarra();
}
function pintarTrazo() {
    var est = { pane: 'editor', renderer: lienzo, interactive: false, color: ed.modo === 'cortar' ? '#dc2626' : '#0ea5e9', weight: 4, fillOpacity: .3 }, linea = null;
    var linear = function () { if (linea) capa.removeLayer(linea); var ll = ed.pts.map(latlng); linea = (ll.length > 2 ? api.L.polygon(ll, est) : api.L.polyline(ll, est)).addTo(capa); };
    linear();
    ed.pts.forEach(function (p, i) { punto(p, function (q) { ed.pts[i] = q; linear(); }, pintarBarra, null); });
}
function punto(p, mover, fin, tocar) {
    var m = api.L.marker(latlng(p), { draggable: true, keyboard: false, icon: api.L.divIcon({ className: 'mvd-punto mve-punto', iconSize: [28, 28], html: '<i></i>' }) }).addTo(capa);
    m.on('drag', function () { var q = m.getLatLng(); mover(deGrados([q.lng, q.lat])); });
    m.on('dragend', fin);
    if (tocar) m.on('click', tocar);
}
function pintarVertices() {
    var s = sec(ed.sel.id), pol = s && s.g[ed.sel.i] && abrir([s.g[ed.sel.i]])[0];
    if (!pol) { ed.sel = null; return; }
    var b = api.map.getBounds().pad(.1), centro = api.map.getCenter(), l = [];
    pol.forEach(function (r, a) { r.slice(0, -1).forEach(function (p, i) { var q = latlng(p); if (b.contains(q)) l.push({ a: a, i: i, p: p, d: Math.hypot(q[0] - centro.lat, q[1] - centro.lng) }); }); });
    ed.ocultos = l.length > MAX_VERTICES;
    l.sort(function (x, y) { return x.d - y.d; }).slice(0, MAX_VERTICES).forEach(function (v) {
        var nuevo = null;
        punto(v.p, function (q) { nuevo = q; }, function () { if (nuevo) reformar(function (rs) { rs[v.a][v.i] = nuevo; }); }, function () {
            if (pol[v.a].length <= 4) return api.toast('Quedan 3 esquinas, el mínimo. Para quitar la parte use 🗑 Borrar parte.');
            reformar(function (rs) { rs[v.a].splice(v.i, 1); });
        });
    });
}
// Cambia las esquinas de la parte elegida; si las líneas se cruzan, no se aplica
function reformar(fn) {
    if (ocupado) return pintar();
    var s = sec(ed.sel.id), rs = abrir([s.g[ed.sel.i]])[0].map(function (r) { return r.slice(0, -1); });
    fn(rs);
    rs = rs.map(function (r) { return r.concat([r[0].slice()]); });
    if (rs.some(anilloSeCruza)) { ed.error = 'Así las líneas se cruzan: no se movió.'; return pintar(); }
    if (m2(rs) < 1) { ed.error = 'La parte quedaría de menos de 1 m²: use 🗑 Borrar parte.'; return pintar(); }
    var i = ed.sel.i, otras = [];
    // Lo que ya es de otra parte no se monta: se contaría dos veces
    ed.doc.secciones.forEach(function (x) { abrir(x.g).forEach(function (pol, k) { if (x !== s || k !== i) otras.push(pol); }); });
    var queda;
    try { queda = restar([rs], otras); } catch (e) { ed.error = 'No se pudo con esa forma: mueva la esquina a otro sitio.'; return pintar(); }
    if (!queda.length) { ed.error = 'Ahí ya hay otra parte dibujada: no se movió.'; return pintar(); }
    cambiar(function () { s.g.splice.apply(s.g, [i, 1].concat(cerrar(queda))); });
    pintar();
}
function dentro(pol, p) {
    var si = false;
    pol.forEach(function (r) { for (var i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) si = !si; });
    return si;
}
function parteEn(p) {
    var r = null;
    ed.doc.secciones.forEach(function (s) { abrir(s.g).forEach(function (pol, i) { if (dentro(pol, p) && (!r || m2(pol) < r.m)) r = { id: s.id, i: i, m: m2(pol) }; }); });
    return r && { id: r.id, i: r.i };
}
function aLado(p, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function tocar(p) {
    if (ed.modo) {
        if (ed.pts.length >= 200) return api.toast('Ya van 200 esquinas, el máximo.');
        ed.pts.push(p); return pintar();
    }
    var h = parteEn(p);
    ed.error = '';
    if (h && !(ed.sel && ed.sel.id === h.id && ed.sel.i === h.i)) { ed.sel = h; return pintar(); }
    if (!ed.sel) return;
    // Con una parte elegida, tocar junto a su borde agrega una esquina en ese lado; lejos, la suelta
    var g = abrir([sec(ed.sel.id).g[ed.sel.i]])[0], mejor = null, pt = function (q) { return api.map.latLngToContainerPoint(latlng(q)); }, tp = pt(p), xy = function (q) { return [q.x, q.y]; };
    g.forEach(function (r, a) { for (var i = 0; i + 1 < r.length; i++) { var d = aLado(xy(tp), xy(pt(r[i])), xy(pt(r[i + 1]))); if (!mejor || d < mejor.d) mejor = { d: d, a: a, i: i }; } });
    if (mejor.d <= 40) return reformar(function (rs) { rs[mejor.a].splice(mejor.i + 1, 0, p); });
    if (!h) { ed.sel = null; pintar(); }
}
function terminarTrazo() {
    var r = ed.pts.concat([ed.pts[0].slice()]), pol = [r], cortar = ed.modo === 'cortar', destino = ed.sel ? ed.sel.id : '', id = '', antes = areaDoc(ed.doc);
    if (anilloSeCruza(r)) { ed.error = 'Las líneas se cruzan: arrastre un punto o deshaga el último.'; return pintarBarra(); }
    if (m2(pol) < 1) { ed.error = 'El dibujo es muy pequeño (menos de 1 m²).'; return pintarBarra(); }
    pol = unir([pol]);
    try {
        cambiar(function (d) {
            if (!cortar) { id = agregarParte(d, pol[0], destino); return; }
            d.secciones.forEach(function (s) { if (!destino || s.id === destino) s.g = cerrar(limpiar(restar(abrir(s.g), pol))); });
        });
    } catch (e) { ed.doc = JSON.parse(ed.antes.pop()); ed.error = 'No se pudo con esa forma: mueva un poco una esquina e intente otra vez.'; return pintarBarra(); }
    if (cortar ? Math.abs(areaDoc(ed.doc) - antes) < 1 : !id) {
        ed.doc = JSON.parse(ed.antes.pop());
        ed.error = cortar ? 'Ese pedazo no toca ' + (destino ? 'la sección elegida.' : 'el lote.') : 'Todo eso ya está dibujado en otra sección.';
        return pintarBarra();
    }
    ed.modo = ''; ed.pts = [];
    ed.sel = cortar ? null : parteEn(deGrados(aGrados(puntoDentro(pol)))) || { id: id, i: 0 };
    if (ed.sel && !sec(ed.sel.id).g[ed.sel.i]) ed.sel = null;
    pintar();
}
function pintarBarra() {
    var d = ed.doc, tot = '<b>' + H.num(areaDoc(d)) + ' m²</b>', con = V.contrato(ed.mr), s = ed.sel && sec(ed.sel.id), k = s ? indice(s.id) : -1, ay, bot, b = function (ac, t, cl, no) { return '<button type="button" class="boton ' + (cl || 'secundario') + '" data-mb="' + ac + '"' + (no || ocupado ? ' disabled' : '') + '>' + t + '</button>'; }, cab;
    if (ed.modo) {
        cab = (ed.modo === 'cortar' ? '✂️ <b>Quitar pedazo</b>' + (s ? ' de la sección ' + (k + 1) : ' del lote') : '➕ <b>Dibujar parte</b> en ' + (s ? 'la sección ' + (k + 1) : 'una sección nueva')) + (ed.pts.length > 2 ? ' · ' + H.num(m2([ed.pts.concat([ed.pts[0]])])) + ' m²' : '');
        ay = ed.pts.length < 3 ? 'Toque las esquinas en orden, siguiendo el borde.' : 'Siga marcando, arrastre un punto o toque Terminar.';
        bot = b('dejar', '✕ Dejar así') + b('deshacer', '↶ Deshacer', '', !ed.pts.length) + b('terminar', '✓ Terminar', 'primario', ed.pts.length < 3);
    } else if (s) {
        cab = '<b>Sección ' + (k + 1) + '</b>' + (s.nombre ? ' · ' + H.esc(s.nombre) : '') + ' · parte de ' + H.num(areaG([s.g[ed.sel.i]])) + ' m²';
        ay = 'Arrastre una esquina para moverla, tóquela para borrarla o toque junto al borde para agregar otra.' + (ed.ocultos ? ' Acerque el mapa para ver todas las esquinas.' : '');
        bot = '<select data-mb-sec aria-label="Pasar esta parte a otra sección"' + (ocupado ? ' disabled' : '') + '><option value="">⇄ Pasar a otra sección…</option>' + d.secciones.map(function (x, i) { return x === s ? '' : '<option value="' + H.esc(x.id) + '">Sección ' + (i + 1) + (x.nombre || x.texto ? ' · ' + H.esc((x.nombre || x.texto).slice(0, 40)) : '') + '</option>'; }).join('') + (s.g.length > 1 ? '<option value="+">Sección nueva</option>' : '') + '</select>' +
            b('dibujar', '➕ Ampliar') + b('cortar', '✂️ Quitar pedazo') + b('borrar', '🗑 Borrar parte') + b('soltar', 'Soltar') + b('deshacer', '↶ Deshacer', '', !ed.antes.length);
    } else {
        cab = '✏️ <b>' + H.esc(nombre(ed.mr)) + '</b> · ' + tot + (con ? ' (' + H.dif(areaDoc(d), con) + ')' : '');
        ay = d.secciones.some(function (x) { return x.g.length; }) ? 'Toque una parte para mover sus esquinas, ampliarla o borrarla. Los números son las secciones.' : 'Este lote no tiene dibujo: ubique el sitio y toque ➕ Dibujar parte.';
        bot = b('dibujar', '➕ Dibujar parte') + b('cortar', '✂️ Quitar pedazo') + b('textos', '📝 Textos') + b('deshacer', '↶ Deshacer', '', !ed.antes.length) + b('cancelar', '✕ Cancelar') + b('guardar', ocupado ? 'Guardando…' : '💾 Guardar', 'primario', !ed.cambio);
    }
    barra.innerHTML = '<span>' + cab + '</span><small>' + ay + '</small>' + (ed.error ? '<small class="mve-mal" role="alert">' + H.esc(ed.error) + '</small>' : '') + '<div class="tr-barra-bot">' + bot + '</div>';
    barra.hidden = false;
}
function accion(q) {
    ed.error = '';
    if (q === 'dibujar' || q === 'cortar') { ed.modo = q; ed.pts = []; return pintar(); }
    if (q === 'dejar') { ed.modo = ''; ed.pts = []; return pintar(); }
    if (q === 'terminar') return terminarTrazo();
    if (q === 'soltar') { ed.sel = null; return pintar(); }
    if (q === 'deshacer') { if (ed.modo) ed.pts.pop(); else if (ed.antes.length) { ed.doc = JSON.parse(ed.antes.pop()); ed.sel = null; guardarBorrador(); } return pintar(); }
    if (q === 'borrar') { var s = ed.sel; cambiar(function () { sec(s.id).g.splice(s.i, 1); }); ed.sel = null; return pintar(); }
    if (q === 'textos') { salirMapa(); return textos(); }
    if (q === 'guardar') return guardar();
    if (q === 'cancelar') return descartarMapa();
}
async function descartarMapa() {
    if (!(await seguroPerder())) return;
    salirMapa(); quitarBorrador(); ed = null;
}
var lienzo = null;
function escuchar() {
    var cont = api.map.getContainer(), reloj = 0;
    api.map.createPane('editor', api.map.getPane('rotatePane') || undefined).style.zIndex = 460;
    lienzo = api.L.svg({ pane: 'editor' });
    barra = document.createElement('div');
    barra.className = 'tr-barra mve-barra'; barra.hidden = true;
    document.body.appendChild(barra);
    barra.addEventListener('click', function (ev) { var b = ev.target.closest('[data-mb]'); if (b && ed && !ocupado) accion(b.dataset.mb); });
    barra.addEventListener('change', function (ev) {
        if (!ev.target.matches('[data-mb-sec]') || !ev.target.value || !ed.sel) return;
        var a = ev.target.value, s = ed.sel;
        cambiar(function (d) {
            if (a === '+') { a = nuevoId(); d.secciones.push({ id: a, nombre: 'Parte nueva', texto: '', g: [] }); }
            pasarParte(d, s.id, s.i, a);
        });
        ed.sel = null; pintar(); api.toast('La parte quedó en la sección ' + (indice(a) + 1) + '.');
    });
    // En captura: mientras se edita, el toque es del editor y no abre lotes ni pone el pin
    cont.addEventListener('click', function (ev) {
        if (!ed || !ed.enMapa || ev.target.closest('.leaflet-control, .leaflet-popup, .mve-punto')) return;
        ev.stopPropagation();
        if (ocupado || ev.detail > 1 || (api.map.dragging && api.map.dragging.moved())) return;
        var ll = api.map.mouseEventToLatLng(ev);
        tocar(deGrados([ll.lng, ll.lat]));
    }, true);
    cont.addEventListener('contextmenu', function (ev) { if (ed && ed.enMapa) { ev.preventDefault(); ev.stopPropagation(); } }, true);
    api.map.on('moveend zoomend', function () { if (ed && ed.enMapa && ed.sel && !ed.modo) { clearTimeout(reloj); reloj = setTimeout(pintar, 120); } });
    document.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Escape' || !ed || !ed.enMapa || ocupado || document.querySelector('dialog[open]') || (ev.target.closest && ev.target.closest('input, textarea, select'))) return;
        accion(ed.modo ? 'dejar' : ed.sel ? 'soltar' : 'cancelar');
    });
    window.addEventListener('beforeunload', function (ev) { if (ed && ed.cambio) ev.preventDefault(); });
    document.addEventListener('click', function (ev) {
        var b = ev.target.closest && ev.target.closest('[data-mve-ed], [data-mve-completa]');
        if (!b) return;
        ev.preventDefault(); ev.stopPropagation();
        if (b.dataset.mveCompleta) return completa(b.dataset.mveCompleta);
        editar(b.dataset.mveEd, b.dataset.mapa === '1', b.dataset.sec);
    }, true);
}
// Solo leer (sin sesión también): la descripción completa con sus secciones
function completa(mr) {
    var t = descripcionCompleta(docDe(mr));
    ventana({ titulo: '📄 ' + nombre(mr), sub: 'La descripción general y cada sección, como sale en el documento «CAMBIOS».', html: '<div class="mve-completa"></div>', acciones: [{ texto: '📋 Copiar', clase: 'primario', fn: function () {
        navigator.clipboard.writeText(t).then(function () { decir('Copiado.'); }, function () { decir('No se pudo copiar: selecciónelo y cópielo a mano.', true); });
    } }] }).firstChild.textContent = t;
}

// ---------- 📋 Lotes con filtros y documento «CAMBIOS» ----------
function conEditado(x) { var g = ligeras[x.m]; return g ? Object.assign({}, x, { e: g.estado, quien: g.quien || '' }) : x; }
function lista(de) {
    if (ed) return api.toast('Hay un lote abierto: guárdelo o cancélelo primero.');
    var p = de || leer(PREF, {}), f = { c: p.c || '', e: p.e || '', t: '' }, tope = 60, cuads = V.cuadrillas();
    var op = function (l, v) { return l.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + o[1] + '</option>'; }).join(''); };
    var cont = ventana({ titulo: '📋 Lotes de Manto Verde', sub: 'Ver lo ubica en el mapa; Editar abre sus textos y su dibujo.',
        html: '<div class="mve-filtros"><select data-f="c" aria-label="Cuadrilla">' + op([['', 'Todas las cuadrillas']].concat(cuads.map(function (c) { return [c, 'Cuadrilla ' + c]; })), f.c) + '</select>' +
            '<select data-f="e" aria-label="Estado">' + op([['', 'Todos los estados'], ['editados', '✏️ Editados'], ['revisar', '⚪ Sin revisar'], ['clara', '🟢 Claras'], ['confirmar', '🟡 Por confirmar'], ['sin_dibujo', '🔴 Por definir'], ['sinpol', 'Sin polígono']], f.e) + '</select>' +
            '<input type="text" data-f="t" placeholder="Lote o microrruta" aria-label="Buscar lote o microrruta"></div><div class="mr-cuenta" data-cuenta></div><div class="mve-lista" data-l></div>',
        acciones: [{ texto: '⬇️ Excel', clase: 'primario', fn: function () { documento(f.c); } }] });
    var ver = function () {
        var q = f.t.trim().toUpperCase().replace(/^LOTE\s*/, '');
        var l = V.lista().map(conEditado).filter(function (x) {
            return (!f.c || x.c === f.c) && (!q || x.m.indexOf(q) !== -1 || x.l === q) && (!f.e || (f.e === 'editados' ? x.quien !== undefined : f.e === 'sinpol' ? !x.p : x.e === f.e));
        });
        cont.querySelector('[data-cuenta]').textContent = l.length.toLocaleString('es-CO') + ' lotes · ' + l.filter(function (x) { return x.quien !== undefined; }).length + ' editados' + (estado === 'listo' ? '' : ' (no se pudo consultar lo editado)');
        cont.querySelector('[data-l]').innerHTML = H.lista(l, tope);
    };
    ver();
    var alCambiar = function (ev) { var k = ev.target.dataset.f; if (!k) return; f[k] = ev.target.value; tope = 60; guardarLS(PREF, { c: f.c, e: f.e }); ver(); };
    cont.addEventListener('input', alCambiar);
    cont.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-ir], [data-ed], [data-mas]');
        if (!b) return;
        if (b.hasAttribute('data-mas')) { tope += 200; return ver(); }
        cerrarVentana();
        if (b.dataset.ir) V.ir(b.dataset.ir); else editar(b.dataset.ed);
    });
}
// La ventana del documento: cómo va la cuadrilla (o todas) y el botón para bajarlo
function documento(c) {
    if (ed) return api.toast('Hay un lote abierto: guárdelo o cancélelo primero.');
    var cs = V.cuadrillas();
    c = typeof c === 'string' ? c : '';
    var cont = ventana({ titulo: '⬇️ Excel · documento CAMBIOS', sub: 'La plantilla PRECOODES con lo último guardado por el equipo: descripción general y por sección, dirección y área dibujada. Trae todos los lotes, también los que faltan por revisar.',
        html: '<div class="mve-filtros"><select data-c aria-label="Cuadrilla del documento"><option value="">Todas las cuadrillas</option>' + cs.map(function (x) { return '<option value="' + x + '"' + (x === c ? ' selected' : '') + '>Cuadrilla ' + x + '</option>'; }).join('') + '</select></div><div class="mve-lista" data-r></div>',
        acciones: [{ texto: '⬇️ Descargar', clase: 'primario', fn: function () { excel(c); } }] });
    var ver = function () {
        cont.querySelector('[data-r]').innerHTML = H.avance(V.lista().map(conEditado).filter(function (x) { return !c || x.c === c; }));
        if (estado !== 'listo') decir('No se pudo consultar lo editado: estas cuentas son las del original.', true); else decir('');
    };
    ver();
    cont.querySelector('select').addEventListener('change', function (ev) { c = ev.target.value; ver(); });
    cont.addEventListener('click', function (ev) { var b = ev.target.closest('[data-e]'); if (b) lista({ c: c, e: b.dataset.e }); });
}
async function excel(c) {
    if (ocupado) return;
    trabajando(true);
    try {
        var no = await noSePuede();
        if (no) { trabajando(false); return decir(no, true); }
        decir('Trayendo la plantilla y lo último editado…');
        var p = await porPartes(async function (a, b) { var r = await conTiempo(supabase.from('manto_plantilla').select('n, mr, fila').order('n').range(a, b)); if (r.error) throw r.error; return r.data; });
        if (!p.length) throw new Error('la plantilla todavía no se ha cargado en la base (npm run plantilla)');
        // Se vuelve a pedir lo editado: el documento sale con lo último, aunque la página lleve horas abierta
        pedidas = {};
        await cargar();
        var cs = c ? [c] : V.cuadrillas();
        for (var i = 0; i < cs.length; i++) { decir('Leyendo la cuadrilla ' + cs[i] + ' (' + (i + 1) + ' de ' + cs.length + ')…'); await asegurar(cs[i]); }
        if (!window.MantoDibujo || (await window.MantoDibujo.recargar()) !== 'listo') throw new Error('no se pudo leer lo de «Dibujar parte»; sin eso el documento saldría incompleto');
        absorber();
        decir('Armando el documento…');
        var fs = filasCambios(p, function (mr) { var g = filas[mr], d = dibujosDe(mr); return { doc: docDe(mr), texto: !!g, editado: g || (d.length ? { quien: d[d.length - 1].quien, actualizado: d[d.length - 1].creado } : null) }; }, c);
        var { default: ExcelJS } = await import('exceljs');
        var blob = new Blob([await armarLibro(ExcelJS, fs).xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = nombreArchivo(c, hoy());
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        trabajando(false);
        decir('Listo: ' + fs.length.toLocaleString('es-CO') + ' filas, ' + fs.filter(function (x) { return x.editado; }).length + ' con cambios.');
    } catch (e) { trabajando(false); decir('No se pudo armar el documento: ' + motivo(e) + '.', true); }
}

function iniciar() {
    api = V.api;
    window.MantoEditor = { lista: function () { lista(); }, documento: documento, editar: editar, cargada: function (c) { traer(c).catch(function () { api.toast('No se pudo traer lo editado de la cuadrilla ' + c + ' (¿sin señal?): se ve el original.'); }); }, estado: function () { return estado; } };
    escuchar();
    cargar().catch(function () { estado = 'senal'; }).then(function () {
        window.dispatchEvent(new Event('ficha-datos'));
        var b = estado === 'listo' && leer(BORRADOR, null);
        if (b && b.usuario === usuario) api.toast('Quedaron cambios sin guardar en ' + nombre(b.mr) + '.', { texto: 'Seguir', fn: function () { editar(b.mr); } });
    });
}
if (V.api) iniciar(); else window.addEventListener('manto-listo', iniciar, { once: true });
