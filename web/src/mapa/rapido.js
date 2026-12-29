// Acciones rápidas de la ficha del mapa (mapa_rapido.html), sin ir a otra página: ✅ sin novedad (uno o varios lotes),
// ➕ pre-ruta, ✓ subsanar con evidencia y ✅ sin novedad en rutas LV/RyT y tramos. Una sola ventana (<dialog class="mr-dlg">)
// que se arma en cada acción y se vacía al cerrarse. La página pone window.mapaToast(texto, { texto, fn }) para los avisos
// y escucha «subs-cambio» (visitas o pre-ruta) y «tramos-cambio» (detail: id) para repintar.
import { enlaceMapa } from '../enlace_mapa.js';
import { leerCopia, guardarCopia } from '../visitas_copia.js';
import { crearApi } from '../api.js';
import { fijarItems } from '../subsanaciones/estado.js';
import { MARCA, esLocal, idLocal, esErrorDeRed, idReal, enVuelo, opDe, quedaPorSubir, encolar, filaPendiente, fusionar, tomar, subirPendientes as subirCola, leerColaDe, guardarColaDe } from '../subsanaciones/cola_visitas.js';
import { resumenSubida } from './aviso_mapa.js';
import { atajarEsc } from '../subsanaciones/bloqueo.js';
import { registroSinNovedad, visitaDeHoy, fechaEscrita, clasificarVarios, cuentaVarios } from './sinnovedad.js';
import { mezclarParadas, porCuadrilla, aCopia, cuadDe, quitarParadas, cuadrillasConLote } from './preruta.js';
import { planSubsanar, cambioSubsanar, nombrePdf } from './subsanar.js';
import { revisionSinNovedad, repetidaDe, filaRevision, mensajeRevision, tramoSinNovedad } from './revisar.js';
import { aFilaTramo } from '../tramos/tramos.js';
import { ponerSN, quitarSN, filasSN, enSN, subirSN } from './cola_sn.js';
import { nombreRevision } from '../revision/comun.js';
import { dejarEvidencia, pasarEvidencias } from '../evidencia_cola.js';
import { respaldoGuardar, respaldoBorrar } from '../almacen.js';
import { conectado as driveConectado, conectar as driveConectar, subirPdf, nombreCarpeta, idCliente as driveId } from '../drive.js';
import { filaNueva, cambioHecho, REABRIR, ordenar, cuentas, pendientesDe, textoMotivo, resumen, plazo } from './recordatorios.js';
import * as H from './rapido_html.js';
import { crearRevDesc } from './revdesc_ui.js';

function leer(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
function guardarLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
function hoy() { var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
function avisar(msg, accion) { if (window.mapaToast) window.mapaToast(msg, accion); }
function publicarCola(aviso) { if (window.mapaAvisoCola) window.mapaAvisoCola(aviso); }
function cambio(nombre, detalle) { window.dispatchEvent(new CustomEvent(nombre, { detail: detalle })); }
function mensajeError(e) { return (e && e.message) || String(e || 'error desconocido'); }

export function crearRapido(supabase, configurado) {
    var api = configurado && supabase ? crearApi(supabase) : null;

    // ---------- Sesión y copia de Subsanaciones ----------
    var cuenta = '';   // la última con sesión: firma lo que queda sin subir
    async function usuario() {
        if (!api) return null;
        try {
            var s = await supabase.auth.getSession(), u = s.data && s.data.session ? s.data.session.user : null;
            if (u) cuenta = u.id;
            return u;
        } catch (e) { return null; }
    }
    // Visitas sin subir, solo las de esta cuenta
    function miCola() { return leerColaDe(localStorage, cuenta); }
    function guardarMiCola(cola) { try { guardarColaDe(localStorage, cuenta, cola); return true; } catch (e) { return false; } }
    function copia() { return leerCopia() || {}; }
    function ponerEnCopia(nuevos, quitar) {
        var c = copia(), ids = (nuevos || []).map(function (r) { return r.ID; }).concat(quitar || []);
        c.registros = (nuevos || []).concat((c.registros || []).filter(function (r) { return ids.indexOf(r.ID) === -1; }));
        guardarCopia(c);
        cambio('subs-cambio');
    }
    function reemplazarEnCopia(r) {
        var c = copia();
        c.registros = (c.registros || []).map(function (x) { return x.ID === r.ID ? r : x; });
        guardarCopia(c);
        cambio('subs-cambio');
    }
    function interventor() {
        var u = (copia().registros || []).filter(function (r) { return String(r.INTERVENTOR || '').trim(); })[0];
        try { return localStorage.getItem('subsanaciones_interventor') || (u ? u.INTERVENTOR : ''); } catch (e) { return u ? u.INTERVENTOR : ''; }
    }
    function recordarInterventor(v) { try { if (String(v || '').trim()) localStorage.setItem('subsanaciones_interventor', String(v).trim()); } catch (e) { /* sin almacenamiento */ } }
    async function itemsEjecucion() {
        var r = await supabase.from('items').select('nombre').eq('tipo', 'EJECUCION').eq('activo', true).order('orden');
        return r.error ? copia().items || [] : r.data.map(function (i) { return i.nombre; });
    }
    function datosFijos() { return { usuario: (function () { try { return localStorage.getItem('subsanaciones_usuario') || ''; } catch (e) { return ''; } })() }; }
    function dejarEnCola(op) {
        var cola = encolar(miCola(), op);
        if (!guardarMiCola(cola)) throw new Error('el almacenamiento del equipo está lleno');
        return cola;
    }
    async function crearVisita(registro) {
        try {
            return (await api.enviar('crear', { registro: registro, tipo: 'EJECUCIÓN' })).registro;
        } catch (e) {
            if (!esErrorDeRed(e)) throw e;
            var t = Date.now();
            var op = { accion: 'crear', id: idLocal(t), registro: Object.assign({}, registro, { TIPO: 'EJECUCIÓN' }), tipo: 'EJECUCIÓN', t: t };
            dejarEnCola(op);
            fijarItems(copia().items || [], copia().itemsOperacion || []);
            return filaPendiente(op, '');
        }
    }
    async function borrarVisitas(ids) {
        var hechos = [], mal = [], enPantalla = [];
        for (var i = 0; i < ids.length; i++) {
            var real = idReal(miCola(), ids[i]);   // el LOCAL- que ya subió se borra con su número
            if (real !== ids[i]) { enPantalla.push(ids[i]); ids[i] = real; }
            if (esLocal(ids[i])) {
                try { dejarEnCola({ accion: 'eliminar', id: ids[i], t: Date.now() }); hechos.push(ids[i]); }
                catch (e) { mal.push(ids[i] + ' (' + mensajeError(e) + ')'); }
                continue;
            }
            try { await api.enviar('eliminar', { id: ids[i] }); hechos.push(ids[i]); }
            catch (e) {
                if (!esErrorDeRed(e)) { mal.push(ids[i] + ' (' + mensajeError(e) + ')'); continue; }
                try { dejarEnCola({ accion: 'eliminar', id: ids[i], t: Date.now() }); hechos.push(ids[i]); }
                catch (err) { mal.push(ids[i] + ' (' + mensajeError(err) + ')'); }
            }
        }
        if (hechos.length) ponerEnCopia([], hechos.concat(enPantalla));
        avisar(mal.length ? 'No se pudieron borrar: ' + mal.join(', ') + '. Bórrelas en Subsanaciones.' : '↶ Deshecho: ' + (hechos.length === 1 ? 'se borró ' + hechos[0] : 'se borraron ' + hechos.length + ' visitas') + '.');
    }

    // ---------- La ventana ----------
    var dlg = null, ocupado = false, alCerrar = null;
    function ventana() {
        if (dlg) return dlg;
        dlg = document.createElement('dialog');
        dlg.className = 'mr-dlg';
        dlg.setAttribute('aria-labelledby', 'mr-titulo');
        dlg.innerHTML = '<div class="cuerpo"><h2 id="mr-titulo"></h2><p class="sub" data-mr="sub"></p><div class="mr-cont" data-mr="cont"></div>' +
            '<div class="mr-estado" data-mr="estado" role="status" aria-live="polite"></div></div><div class="pie" data-mr="pie"></div>';
        document.body.appendChild(dlg);
        // Mientras guarda no se cierra (Esc, tocar afuera ni Cerrar): al volver a abrir no queda nada a medias
        dlg.addEventListener('cancel', function (ev) { if (ocupado) ev.preventDefault(); });
        atajarEsc(document, function () { return ocupado && dlg.open; });
        dlg.addEventListener('click', function (ev) { if (ev.target === dlg && !ocupado) dlg.close(); });
        dlg.addEventListener('close', function () {
            // El navegador avisa del cierre un momento después: si ya se abrió otra encima, ese aviso es de la anterior y la vaciaría
            if (dlg.open) return;
            var f = alCerrar;
            alCerrar = null; ocupado = false;
            el('cont').innerHTML = ''; el('pie').innerHTML = ''; el('sub').textContent = ''; estado('');
            if (f) f();
        });
        return dlg;
    }
    function el(k) { return dlg.querySelector('[data-mr="' + k + '"]'); }
    function estado(msg, tipo) { var e = el('estado'); e.textContent = msg || ''; e.className = 'mr-estado' + (tipo ? ' ' + tipo : ''); }
    function trabajando(si) {
        ocupado = si;
        dlg.querySelectorAll('.pie button, .cuerpo button, .cuerpo input, .cuerpo textarea').forEach(function (b) {
            if (si) { b.dataset.mrAntes = b.disabled ? '1' : ''; b.disabled = true; } else if ('mrAntes' in b.dataset) { b.disabled = b.dataset.mrAntes === '1'; delete b.dataset.mrAntes; }
        });
    }
    // o: { titulo, sub, html, acciones: [{ texto, clase, fn, izq, enlace }], alCerrar }. Cerrar va antes de la acción principal
    function abrir(o) {
        ventana();
        if (dlg.open) { alCerrar = null; dlg.close(); }
        else if (alCerrar) { var f = alCerrar; alCerrar = null; f(); }   // la anterior se acaba de cerrar y su aviso no ha llegado
        ocupado = false; estado('');
        dlg.querySelector('h2').textContent = o.titulo;
        el('sub').textContent = o.sub || '';
        el('sub').hidden = !o.sub;
        // Contenido nuevo en cada apertura: los eventos que puso la acción anterior no quedan pegados
        var viejo = el('cont'), cont = viejo.cloneNode(false);
        viejo.replaceWith(cont);
        cont.innerHTML = o.html || '';
        var pie = el('pie');
        pie.innerHTML = '';
        var izq = (o.acciones || []).filter(function (a) { return a.izq; }), der = (o.acciones || []).filter(function (a) { return !a.izq; });
        izq.concat([{ texto: 'Cerrar', clase: 'secundario', fn: function () { if (!ocupado) dlg.close(); } }], der).forEach(function (a, i) {
            var b = document.createElement(a.enlace ? 'a' : 'button');
            if (a.enlace) { b.href = a.enlace; b.target = '_blank'; b.rel = 'noopener'; b.className = 'boton ' + (a.clase || 'secundario'); }
            else { b.type = 'button'; b.className = a.clase || 'secundario'; }
            if (a.izq && i === 0) b.classList.add('mr-izq');
            if (a.id) b.dataset.mrAcc = a.id;
            b.textContent = a.texto;
            if (a.fn) b.addEventListener('click', a.fn);
            pie.appendChild(b);
        });
        alCerrar = o.alCerrar || null;
        dlg.showModal();
        var foco = dlg.querySelector('.cuerpo input:not([type=checkbox]):not([disabled]), .cuerpo textarea');
        if (foco && o.foco !== false) setTimeout(function () { try { foco.focus(); } catch (e) { /* nada */ } }, 30);
        return dlg;
    }
    function boton(id) { return dlg.querySelector('[data-mr-acc="' + id + '"]'); }
    function sinSesion(titulo, enlace) {
        abrir({ titulo: titulo, html: H.htmlSinSesion(enlace || 'subsanaciones.html'), foco: false });
    }
    // Copiar y mandar por WhatsApp el mensaje de la ventana
    function accionesMensaje(deshacer) {
        var acc = [];
        if (deshacer) acc.push({ texto: '↶ Deshacer', clase: 'peligro', izq: true, fn: deshacer });
        acc.push({ texto: '📋 Copiar', clase: 'secundario', fn: async function () {
            var t = el('mensaje');
            try { await navigator.clipboard.writeText(t.value); estado('Mensaje copiado. Péguelo en el grupo.', 'ok'); }
            catch (e) { t.select(); estado('No se pudo copiar solo: el texto quedó seleccionado, cópielo con Ctrl+C o manteniendo presionado.', 'aviso'); }
        } });
        acc.push({ texto: '💬 WhatsApp', clase: 'wa', fn: function () { window.open('https://wa.me/?text=' + encodeURIComponent(el('mensaje').value), '_blank', 'noopener'); } });
        return acc;
    }

    // ---------- 1. ✅ Revisado sin novedad (un lote) ----------
    // d: { mr, lote, nombre, cuad, area, ejec } -> { registro } guardada · { abrir: true } (que la página abra Subsanaciones)
    // · { cancelado: true } (cerró la ventana sin guardar)
    async function sinNovedad(d) {
        if (!(await usuario())) return { abrir: true };
        var items = await itemsEjecucion();
        if (!items.length) return { abrir: true };
        var base = Object.assign({}, d, datosFijos(), { interventor: interventor(), items: items, hoy: hoy() });
        var armado = registroSinNovedad(base);
        if (!armado.falta) return guardarUna(armado.registro, d.nombre);
        if (armado.falta.some(function (f) { return f !== 'el interventor' && f !== 'la fecha de ejecución'; })) return { abrir: true };
        // Falta el interventor o la fecha: se piden aquí mismo
        return new Promise(function (listo) {
            var hecho = null;
            abrir({
                titulo: '✅ Revisado sin novedad · ' + d.nombre,
                html: H.htmlFaltaDato({ nombre: d.nombre, interventor: base.interventor, ejec: fechaEscrita(d.ejec, base.hoy), ejecVieja: d.ejec, hoy: base.hoy, falta: armado.falta }),
                acciones: [{ texto: '✅ Guardar sin novedad', clase: 'primario', id: 'ok', fn: async function () {
                    var i = el('interventor'), f = el('ejec');
                    var datos = Object.assign({}, base, { interventor: i ? i.value : base.interventor });
                    if (f) { datos.ejec = f.value; datos.ejecLibre = true; }
                    var a = registroSinNovedad(datos);
                    if (a.falta) { estado('Falta ' + a.falta.join(' y ') + (f && f.value ? ' (no puede ser una fecha futura)' : '') + '.', 'error'); (a.falta[0] === 'el interventor' ? i : f).focus(); return; }
                    if (i) recordarInterventor(i.value);
                    trabajando(true); estado('Guardando…');
                    try { hecho = await guardarUna(a.registro, d.nombre); trabajando(false); dlg.close(); }
                    catch (e) { trabajando(false); estado('No se guardó: ' + mensajeError(e) + '. Intente de nuevo.', 'error'); }
                } }],
                alCerrar: function () { listo(hecho || { cancelado: true }); }
            });
        });
    }
    async function guardarUna(registro, nombre) {
        var nuevo = await crearVisita(registro);
        ponerEnCopia([nuevo]);
        avisar(esLocal(nuevo.ID) ? MARCA + ' ' + nombre + '.' : '✅ Guardado ' + nuevo.ID + ' · ' + nombre + ' sin novedad (ejecutado el ' + nuevo['FECHA DE EJECUCIÓN'] + ').',
            { texto: '↶ Deshacer', fn: function () { borrarVisitas([nuevo.ID]); } });
        return { registro: nuevo };
    }

    // ---------- 5. ☑ Varios lotes sin novedad ----------
    // lotes: [{ id, mr, lote, nombre, cuad, area, ejec, pendiente }] · listo(): se llama si se guardó al menos uno
    async function varios(lotes, listo) {
        if (!(await usuario())) return sinSesion('✅ Sin novedad a varios lotes');
        var h = hoy(), filas = clasificarVarios(lotes, copia().registros, h), solo = false, items = null, guardados = [];
        function repintar() {
            el('cuenta').innerHTML = H.htmlCuenta(cuentaVarios(filas));
            el('lista').innerHTML = H.htmlFilasVarios(filas, { hoy: h, solo: solo });
            var n = filas.filter(function (f) { return f.marcado; }).length, b = boton('ok');
            if (b) { b.textContent = '✅ Guardar ' + n + ' sin novedad'; b.disabled = !n; }
        }
        abrir({
            titulo: '✅ Sin novedad a varios lotes',
            sub: 'Cada lote elegido queda con una visita de lote ejecutado, todos los ítems en SI y sin observaciones. Los que tienen novedades por subsanar no se pueden marcar.',
            html: H.htmlVarios(filas, cuentaVarios(filas), { interventor: interventor(), hoy: h, solo: solo }),
            foco: false,
            acciones: [{ texto: '✅ Guardar', clase: 'primario', id: 'ok', fn: guardar }],
            alCerrar: function () { if (guardados.length && listo) listo(); }
        });
        repintar();
        el('cont').addEventListener('change', function (ev) {
            var t = ev.target;
            if (t.dataset.mrI != null) filas[+t.dataset.mrI].marcado = t.checked;
            else if (t.dataset.mrF != null) {
                var f = filas[+t.dataset.mrF];
                f.fecha = fechaEscrita(t.value, h);
                if (f.estado === 'sinfecha' && f.fecha) f.estado = 'listo';
                else if (f.estado === 'listo' && !f.fecha) f.estado = 'sinfecha';
                if (f.estado === 'error') f.estado = f.fecha ? 'listo' : 'sinfecha';
            } else if (t.dataset.mr === 'solo') solo = t.checked;
            else return;
            repintar();
        });
        el('cont').addEventListener('click', function (ev) {
            if (!ev.target.closest('[data-mr="poner-fecha"]')) return;
            var v = fechaEscrita(el('fecha-todos').value, h);
            if (!v) { estado('Elija una fecha de ejecución (no puede ser futura).', 'error'); return el('fecha-todos').focus(); }
            var n = 0;
            filas.forEach(function (f) { if (f.estado === 'sinfecha') { f.fecha = v; f.estado = 'listo'; n++; } });
            estado(n ? 'Fecha puesta a ' + n + (n === 1 ? ' lote.' : ' lotes.') : 'No quedaban lotes sin fecha.', 'ok');
            repintar();
        });
        async function guardar() {
            var iv = el('interventor').value.trim(), elegidas = filas.filter(function (f) { return f.marcado; });
            if (!iv) { estado('Escriba el interventor (iniciales).', 'error'); return el('interventor').focus(); }
            var sinF = elegidas.filter(function (f) { return !f.fecha; });
            if (sinF.length) { estado('Falta la fecha de ejecución de: ' + sinF.map(function (f) { return f.nombre; }).join(', ') + '. Escríbala o use «Poner a los…».', 'error'); return; }
            recordarInterventor(iv);
            trabajando(true);
            try { if (!items) items = await itemsEjecucion(); } catch (e) { items = copia().items || []; }
            var mal = 0, nuevos = [];
            for (var i = 0; i < elegidas.length; i++) {
                var f = elegidas[i];
                estado('Guardando ' + (i + 1) + ' de ' + elegidas.length + '…');
                var a = registroSinNovedad(Object.assign({}, f, datosFijos(), { ejec: f.fecha, ejecLibre: true, interventor: iv, items: items, hoy: h }));
                if (a.falta) { f.estado = 'error'; f.error = 'falta ' + a.falta.join(' y '); mal++; continue; }
                try {
                    var nuevo = await crearVisita(a.registro);
                    nuevos.push(nuevo); guardados.push(nuevo.ID);
                    f.estado = 'guardado'; f.guardadoId = nuevo.ID; f.marcado = false;
                } catch (e) { f.estado = 'error'; f.error = 'no se guardó: ' + mensajeError(e); mal++; }
                repintar();
            }
            if (nuevos.length) ponerEnCopia(nuevos);
            trabajando(false);
            repintar();
            if (!mal) {
                var ids = guardados.slice(), locales = ids.filter(esLocal);
                dlg.close();
                avisar(locales.length === ids.length ? MARCA + ' ' + ids.length + (ids.length === 1 ? ' visita.' : ' visitas.')
                    : '✅ ' + ids.length + (ids.length === 1 ? ' visita guardada' : ' visitas guardadas') + ' sin novedad.',
                    { texto: '↶ Deshacer', fn: function () { borrarVisitas(ids); } });
            } else estado(nuevos.length + ' guardadas. ' + mal + (mal === 1 ? ' no se pudo' : ' no se pudieron') + ': siguen elegidas, toque Guardar para intentar de nuevo.', 'error');
        }
    }

    // ---------- 2. ➕ Pre-ruta ----------
    // lotes: [{ id, nombre, cuad, ejec }] · listo(): se llama al guardar
    async function preruta(lotes, listo) {
        var enlace = enlaceMapa('subsanaciones.html?preruta=' + encodeURIComponent(lotes.map(function (l) { return l.id; }).join(',')));
        var u = await usuario();
        if (!u) return sinSesion('➕ Pre-ruta', enlace);
        var h = hoy(), filas = lotes.map(function (l) { return Object.assign({}, l, { cuad: cuadDe(l.cuad), fecha: fechaEscrita(l.ejec, h) || h }); });
        abrir({
            titulo: '➕ Pre-ruta · ' + (filas.length === 1 ? filas[0].nombre : filas.length + ' lotes'),
            sub: 'Cuadrilla y fecha de ejecución de cada lote (la del último reporte o hoy; se pueden cambiar).',
            html: H.htmlPreruta(filas, { hoy: h, enlace: enlace }),
            foco: false,
            acciones: [{ texto: '➕ Agregar a la pre-ruta', clase: 'primario', id: 'ok', fn: guardar }]
        });
        async function guardar() {
            filas.forEach(function (f, i) {
                f.cuad = cuadDe(dlg.querySelector('[data-mr-c="' + i + '"]').value);
                f.fecha = fechaEscrita(dlg.querySelector('[data-mr-f="' + i + '"]').value, h);
            });
            var malC = filas.filter(function (f) { return !/^\d{1,2}$/.test(f.cuad); }), malF = filas.filter(function (f) { return !f.fecha; });
            if (malC.length) return estado('Falta la cuadrilla (número) de: ' + malC.map(function (f) { return f.nombre; }).join(', ') + '.', 'error');
            if (malF.length) return estado('Falta la fecha de ejecución (no futura) de: ' + malF.map(function (f) { return f.nombre; }).join(', ') + '.', 'error');
            trabajando(true);
            var hechos = [], error = '';
            for (var g of porCuadrilla(filas)) {
                estado('Guardando la pre-ruta de la cuadrilla ' + g.cuad + '…');
                try {
                    // Lo de la base justo antes: así no se pisa lo que se agregó desde otro equipo
                    var r = await supabase.from('rutas').select('*').eq('cuadrilla', g.cuad).eq('usuario', u.id);
                    if (r.error) throw r.error;
                    var m = mezclarParadas(r.data, g.lotes, new Date().toISOString());
                    var res = await supabase.rpc('guardar_ruta', { cuadrilla: g.cuad, paradas: m.paradas });
                    if (res.error) throw res.error;
                    var c = copia();
                    c.rutas = (c.rutas || []).filter(function (x) { return String(x.cuadrilla) !== g.cuad; }).concat(aCopia(res.data || []));
                    guardarCopia(c);
                    hechos.push('C' + g.cuad + ': ' + [m.agregados.length && m.agregados.length + ' agregado' + (m.agregados.length === 1 ? '' : 's'),
                        m.actualizados.length && m.actualizados.length + ' con fecha nueva', m.iguales.length && m.iguales.length + ' ya estaba' + (m.iguales.length === 1 ? '' : 'n')].filter(Boolean).join(', ') +
                        ' (' + m.paradas.length + ' en total)');
                } catch (e) { error = 'Cuadrilla ' + g.cuad + ': ' + mensajeError(e); break; }
            }
            trabajando(false);
            if (hechos.length) cambio('subs-cambio');
            if (error) return estado((hechos.length ? 'Guardado ' + hechos.join(' · ') + '. ' : '') + 'No se guardó: ' + error + '. Intente de nuevo.', 'error');
            dlg.close();
            if (listo) listo();
            avisar('➕ Pre-ruta ' + hechos.join(' · ') + '.', { texto: 'Ver', fn: function () { location.href = 'subsanaciones.html'; } });
        }
    }

    // ---------- 2b. ✕ Quitar de la pre-ruta ----------
    // d: { id, nombre }. Se lee la pre-ruta de la base justo antes y se guarda sin ese lote (las visitas no se tocan);
    // ↶ Deshacer vuelve a guardar la lista como estaba
    function cuadrillasDe(id) { return cuadrillasConLote(copia().rutas, id); }
    async function guardarParadas(cuad, paradas) {
        var res = await supabase.rpc('guardar_ruta', { cuadrilla: cuad, paradas: paradas });
        if (res.error) throw res.error;
        var c = copia();
        c.rutas = (c.rutas || []).filter(function (x) { return cuadDe(x.cuadrilla) !== cuad; }).concat(aCopia(res.data || []));
        guardarCopia(c);
    }
    async function quitarPreruta(d) {
        var u = await usuario();
        if (!u) return sinSesion('✕ Quitar de la pre-ruta', 'subsanaciones.html');
        var cuads = cuadrillasDe(d.id);
        if (!cuads.length) return avisar(d.nombre + ' no está en ninguna pre-ruta.');
        abrir({
            titulo: '✕ Quitar de la pre-ruta · ' + d.nombre,
            sub: 'Sale de la pre-ruta de la ' + (cuads.length === 1 ? 'cuadrilla ' : 'cuadrillas ') + cuads.join(', ') + '. Los demás lotes siguen igual y las visitas registradas no se borran.',
            foco: false,
            acciones: [{ texto: '✕ Quitar', clase: 'peligro', id: 'ok', fn: quitar }]
        });
        async function quitar() {
            trabajando(true);
            var hechos = [], antes = {}, error = '';
            for (var cuad of cuads) {
                estado('Quitando de la pre-ruta de la cuadrilla ' + cuad + '…');
                try {
                    var r = await supabase.from('rutas').select('*').eq('cuadrilla', cuad).eq('usuario', u.id);
                    if (r.error) throw r.error;
                    var q = quitarParadas(r.data, d.id);
                    if (!q.quitado) { var c = copia(); c.rutas = (c.rutas || []).filter(function (x) { return !(cuadDe(x.cuadrilla) === cuad && cuadrillasConLote([x], d.id).length); }); guardarCopia(c); continue; }
                    await guardarParadas(cuad, q.paradas);
                    antes[cuad] = q.antes;
                    hechos.push('C' + cuad + (q.paradas.length ? ' (quedan ' + q.paradas.length + ')' : ' (quedó vacía)'));
                } catch (e) { error = 'Cuadrilla ' + cuad + ': ' + mensajeError(e); break; }
            }
            trabajando(false);
            cambio('subs-cambio');
            if (error) return estado((hechos.length ? 'Quitado de ' + hechos.join(', ') + '. ' : '') + 'No se pudo: ' + error + '. Intente de nuevo.', 'error');
            dlg.close();
            cambio('preruta-quitado', { id: d.id });   // el mapa lo saca también de la ruta que está mostrando
            if (!hechos.length) return avisar(d.nombre + ' ya no estaba en la pre-ruta (otro equipo lo quitó).');
            avisar('✕ ' + d.nombre + ' quitado de la pre-ruta ' + hechos.join(', ') + '.', { texto: '↶ Deshacer', fn: async function () {
                try {
                    for (var k of Object.keys(antes)) await guardarParadas(k, antes[k]);
                    cambio('subs-cambio');
                    cambio('preruta-quitado', { id: d.id, volver: true });
                    avisar('↶ Deshecho: ' + d.nombre + ' volvió a la pre-ruta.');
                } catch (e) { avisar('No se deshizo: ' + mensajeError(e) + '. Agréguelo de nuevo con ➕ Pre-ruta.'); }
            } });
        }
    }

    // ---------- 3. ✓ Subsanar con evidencia ----------
    // d: { id, nombre } -> { abrir: true } si no se puede aquí (sin sesión o la visita no está en la copia)
    async function subsanar(d) {
        if (!(await usuario())) return { abrir: true };
        var c = copia(), r = (c.registros || []).filter(function (x) { return x.ID === d.id; })[0];
        if (!r || r.ESTADO !== 'PENDIENTE') return { abrir: true };
        var plan = planSubsanar(r, c.items, c.itemsOperacion), h = hoy(), subiendo = false, avisadoSin = false, fotos = null;   // fotos: el PDF que no se pudo subir por falta de señal
        var carpeta = (function () { var x = leer('subs_drive_carpeta', null); return x && x.id ? x : null; })();
        function textoBoton() { return driveConectado() ? '📷 Fotos → PDF → Drive' : '☁️ Conectar Drive para subir fotos'; }
        abrir({
            titulo: '✓ Subsanar · ' + d.nombre + ' · ' + d.id,
            html: H.htmlSubsanar({ nombre: d.nombre, pasan: plan.pasan, quedan: plan.quedan, hoy: h, evidencia: '', driveBoton: textoBoton(), driveOff: !driveId(),
                driveTxt: driveId() ? (driveConectado() ? 'Elija las fotos: se arma el PDF, se sube a ' + (carpeta ? '📁 ' + carpeta.nombre : 'Mi unidad › Subsanaciones') + ' › carpeta del día y el enlace queda abajo.' : 'Conecte su Drive (cuenta institucional) y luego elija las fotos.') : 'Drive no está configurado en este equipo: pegue el enlace de la evidencia.' }),
            foco: false,
            acciones: [{ texto: 'Subsanar sin evidencia', clase: 'primario', id: 'ok', fn: guardar }]
        });
        var ev = el('evidencia');
        function pintarOk() { boton('ok').textContent = ev.value.trim() ? '✓ Subsanar' : fotos ? '✓ Subsanar (fotos después)' : 'Subsanar sin evidencia'; }
        // Las fotos quedan con la visita en este equipo; se suben a Drive desde Subsanaciones
        async function dejarFotos(id) {
            if (!fotos || ev.value.trim()) return '';
            var f = fotos; fotos = null;
            try { await dejarEvidencia({ almacen: localStorage, cuenta: cuenta, guardarPdf: respaldoGuardar, borrarPdf: respaldoBorrar }, Object.assign({ visita: id, antes: r.EVIDENCIA }, f), Date.now()); return ' 📷 Las fotos quedaron en este equipo: con señal, súbalas en Subsanaciones.'; }
            catch (e) { (await import('../subsanaciones/zippdf.js')).descargar(f.bytes, f.nombre, 'application/pdf'); return ' ⚠ No hubo espacio para las fotos: se descargó el PDF.'; }
        }
        ev.addEventListener('input', function () { avisadoSin = false; pintarOk(); });
        el('fotos').addEventListener('click', function () {
            if (driveConectado() || !navigator.onLine) { el('archivos').value = ''; return el('archivos').click(); }   // sin señal: quedan en el equipo
            // El permiso de Google se pide en este mismo toque (si no, el navegador bloquea la ventana)
            el('drive-txt').textContent = 'Abriendo la ventana de Google…';
            driveConectar(false).then(function () { el('fotos').textContent = textoBoton(); el('drive-txt').textContent = '✓ Drive conectado. Ahora toque «📷 Fotos → PDF → Drive».'; },
                function (e) { el('drive-txt').textContent = '⚠ ' + mensajeError(e); });
        });
        el('archivos').addEventListener('change', async function () {
            var archivos = Array.from(this.files || []);
            if (!archivos.length) return;
            var f = fechaEscrita(el('fecha').value, h) || h, nombre = nombrePdf(r, f), txt = el('drive-txt');
            subiendo = true; trabajando(true);
            txt.textContent = 'Armando el PDF con ' + archivos.length + (archivos.length === 1 ? ' foto…' : ' fotos…');
            var pdf = null;
            try {
                var fp = await import('../subsanaciones/fotospdf.js');
                pdf = await fp.fotosAPdf(fp.ordenar(await fp.examinar(archivos), 'fecha'), { diseno: 'carta4', reducir: true, nombre: nombre, devolver: true }, function () {});
                if (!pdf.bytes) throw new Error('ninguna foto se pudo poner en el PDF');
                txt.textContent = 'Subiendo a Drive…';
                var destino = carpeta || 'Subsanaciones', sub = await subirPdf(pdf.bytes, pdf.nombre, f, destino);
                ev.value = sub.enlace; fotos = null;
                txt.textContent = '✓ Subido a ' + (carpeta ? '📁 ' : 'Mi unidad › ') + nombreCarpeta(f, destino) + ' (' + sub.compartido + '). Falta tocar «✓ Subsanar».';
            } catch (e) {
                if (pdf && pdf.bytes && (!navigator.onLine || esErrorDeRed(e))) {
                    fotos = { bytes: pdf.bytes, nombre: pdf.nombre, fecha: f, destino: carpeta || 'Subsanaciones' };
                    txt.textContent = '📴 Sin señal: las fotos quedan en este equipo al tocar «✓ Subsanar», y se suben a Drive después.';
                } else if (pdf && pdf.bytes) {
                    var zp = await import('../subsanaciones/zippdf.js');
                    zp.descargar(pdf.bytes, pdf.nombre, 'application/pdf');
                    txt.textContent = '⚠ No se pudo subir (' + mensajeError(e) + '). Se descargó el PDF: súbalo y pegue el enlace.';
                } else txt.textContent = '⚠ No se pudo armar el PDF: ' + mensajeError(e);
            }
            subiendo = false; trabajando(false); pintarOk();
        });
        async function guardar() {
            if (subiendo) return;
            var f = fechaEscrita(el('fecha').value, h);
            if (!f) { estado('Elija la fecha de subsanación (no puede ser futura).', 'error'); return el('fecha').focus(); }
            if (!ev.value.trim() && !fotos && !avisadoSin) {
                avisadoSin = true;
                return estado('No hay evidencia: la interventoría la pide al momento de subsanar. Toque otra vez «Subsanar sin evidencia» para seguir igual.', 'aviso');
            }
            trabajando(true); estado('Guardando…');
            var cambio = cambioSubsanar(plan.pasan, { fecha: f, obs: el('obs').value, evidencia: ev.value });
            // La ventana puede tener el LOCAL- de una visita que la cola ya subió
            var cola = miCola(), id = idReal(cola, r.ID);
            if (id !== r.ID) { var antes = r.ID; r = (copia().registros || []).filter(function (x) { return x.ID === id; })[0] || Object.assign({}, r, { ID: id }); ponerEnCopia([r], [antes]); }
            try {
                // Un id LOCAL- no existe en la base: el cambio reemplaza el alta de este equipo y se sube como una sola visita.
                if (esLocal(r.ID) || enVuelo(opDe(cola, r.ID), Date.now())) { await dejarSubsanacionEnEquipo(cambio); return; }
                var res = await api.enviar('actualizar', { id: r.ID, registro: cambio });
                reemplazarEnCopia(res.registro);
                var nota = await dejarFotos(res.registro.ID);
                trabajando(false); dlg.close();
                avisar('✓ ' + d.nombre + ' · ' + res.registro.ID + ' · ' + res.registro.ESTADO + (ev.value.trim() || nota ? '' : ' (sin evidencia)') + '.' + nota);
            } catch (e) {
                if (!esErrorDeRed(e)) { trabajando(false); estado('No se subsanó: ' + mensajeError(e) + '. Intente de nuevo.', 'error'); return; }
                try { await dejarSubsanacionEnEquipo(cambio); }
                catch (err) { trabajando(false); estado('No se guardó: ' + mensajeError(err) + '.', 'error'); }
            }
            async function dejarSubsanacionEnEquipo(cambio) {
                var completo = Object.assign({}, r, cambio);
                var op = { accion: esLocal(r.ID) ? 'crear' : 'actualizar', id: r.ID, registro: completo, tipo: r.TIPO || 'EJECUCIÓN', t: Date.now() };
                dejarEnCola(op);
                reemplazarEnCopia(filaPendiente(op, r.ESTADO));
                var nota = await dejarFotos(r.ID);
                var sub = await subirColaMapa();
                var hecha = sub && (sub.subidas || []).filter(function (s) { return s.ok && s.id === r.ID && s.registro; })[0];
                trabajando(false); dlg.close();
                if (hecha) avisar('✓ ' + d.nombre + ' · ' + hecha.registro.ID + ' · ' + hecha.registro.ESTADO + (ev.value.trim() || nota ? '' : ' (sin evidencia)') + '.' + nota);
                else avisar(MARCA + ' ' + d.nombre + '.' + nota);
            }
        }
        return { abierta: true };
    }

    // ---------- 4. ✅ Sin novedad en rutas LV/RyT ----------
    // d: { tipo: 'lv' | 'ryt', ruta } -> { abrir: true } sin sesión (la página abre ✅ Revisión)
    async function revisionSN(d) {
        if (!(await usuario())) return { abrir: true };
        var h = hoy(), hora = new Date().getHours();
        var r = revisionSinNovedad({ id: crypto.randomUUID(), tipo: d.tipo, ruta: d.ruta, hoy: h, hora: hora, turno: leer('revision_turno_' + h, '') });
        var cola = leer('revisiones_cola', {}), lista = leer('revisiones_cache', []).concat(Object.keys(cola).map(function (k) { return cola[k]; }), filasSN(localStorage, 'rev'));
        var rep = repetidaDe(lista, r), titulo = '✅ ' + (r.tipo === 'ryt' ? 'RyT' : 'LV') + ' sin novedad · ' + nombreRevision(r);
        if (!rep) return guardarRevision(r, titulo);
        abrir({
            titulo: titulo,
            html: '<p class="mr-txt">Ya hay una revisión de hoy de esta ruta' + (rep.turno ? ' (turno ' + H.esc(rep.turno) + ')' : '') + '. ¿Registrar otra igual, con todo en OK?</p>',
            foco: false,
            acciones: [{ texto: '✅ Registrar otra', clase: 'primario', fn: function () { guardarRevision(r, titulo); } }]
        });
        return { abierta: true };
    }
    async function guardarRevision(r, titulo) {
        var res, enCola = false;
        try {
            res = await supabase.from('revisiones').upsert(filaRevision(r)).select().single();
            if (res.error) throw res.error;
        } catch (e) {
            enCola = esErrorDeRed(e) && ponerSN(localStorage, 'rev', filaRevision(r));
            if (enCola) res = { data: r };
            else { avisar('No se guardó la revisión: ' + mensajeError(e) + '. Intente de nuevo o regístrela en ✅ Revisión.'); if (dlg && dlg.open) dlg.close(); return { error: true }; }
        }
        var hecha = res.data;
        if (!enCola) guardarLS('revisiones_cache', leer('revisiones_cache', []).filter(function (x) { return x.id !== hecha.id; }).concat(hecha));
        var hora = new Date().getHours();
        abrir({
            titulo: titulo,
            html: H.htmlMensaje({ aviso: (enCola ? '📴 Sin señal: quedó en este equipo y se sube sola al volver. ' : '✓ Revisión guardada con todo en OK ') + '(verificación en operación, turno ' + H.esc(hecha.turno || r.turno) + ').', texto: mensajeRevision(hecha, leer('revision_msg_formato_' + r.tipo, ''), hora) }),
            foco: false,
            acciones: accionesMensaje(async function () {
                if (enSN(localStorage, 'rev', hecha.id)) { quitarSN(localStorage, 'rev', hecha.id); dlg.close(); return avisar('↶ Deshecho: esa revisión no se sube.'); }
                trabajando(true);
                var b = await supabase.from('revisiones').delete().eq('id', hecha.id);
                trabajando(false);
                if (b.error) return estado('No se borró: ' + mensajeError(b.error) + '.', 'error');
                guardarLS('revisiones_cache', leer('revisiones_cache', []).filter(function (x) { return x.id !== hecha.id; }));
                dlg.close();
                avisar('↶ Deshecho: se borró la revisión de ' + nombreRevision(hecha) + '.');
            })
        });
        return { registro: hecha };
    }

    // ---------- 4. ✅ Tramo sin novedades ----------
    // t: el tramo como lo tiene el mapa -> { abrir: true } sin sesión (la página abre 🚶 Tramos)
    async function tramoSN(t) {
        var u = await usuario();
        if (!u) return { abrir: true };
        var antes = Object.assign({}, t), n = tramoSinNovedad(t, leer('tramos_pref', {}), hoy(), new Date().getHours());
        var r, enCola = false;
        try { r = await supabase.from('tramos_revisar').upsert(Object.assign(aFilaTramo(n), { usuario: u.id }), { onConflict: 'id' }); } catch (e) { r = { error: e }; }
        if (r.error) enCola = esErrorDeRed(r.error) && ponerSN(localStorage, 'tramo', aFilaTramo(n));
        if (r.error && !enCola) { avisar('No se guardó el tramo: ' + mensajeError(r.error) + '. Intente de nuevo o regístrelo en 🚶 Tramos.'); return { error: true }; }
        cambio('tramos-cambio', n.id);
        abrir({
            titulo: '✅ Tramo revisado sin novedades',
            html: H.htmlMensaje({ aviso: (enCola ? '📴 Sin señal: ' : '✓ ') + H.esc(n.tramo || 'Tramo') + ' quedó revisado, sin novedades' + (enCola ? ', en este equipo. Se sube solo al volver la señal.' : '.'), texto: n.mensaje }),
            foco: false,
            acciones: accionesMensaje(async function () {
                if (enSN(localStorage, 'tramo', n.id)) { quitarSN(localStorage, 'tramo', n.id); cambio('tramo-devuelto', antes); dlg.close(); return avisar('↶ Deshecho: el tramo vuelve a estar pendiente.'); }
                trabajando(true);
                var b = await supabase.from('tramos_revisar').upsert(Object.assign(aFilaTramo(Object.assign({}, antes, { hora: Date.now() })), { usuario: u.id }), { onConflict: 'id' });
                trabajando(false);
                if (b.error) return estado('No se deshizo: ' + mensajeError(b.error) + '.', 'error');
                cambio('tramos-cambio', n.id);
                dlg.close();
                avisar('↶ Deshecho: el tramo vuelve a estar pendiente.');
            })
        });
        return { tramo: n };
    }

    // ---------- 6. 🔔 Recordatorios de lote (tabla lotes_recordatorios, 0036) ----------
    // Solo los de quien tiene la sesión. Copia en el equipo (con el usuario, para no mostrar los de otro) para pintar rápido y
    // sin señal; al cambiar avisa con «recordatorios-cambio» (la página repinta la 🔔 del mapa, la ficha y la cuenta).
    var CLAVE_REC = 'lotes_recordatorios_cache', recs = [], recsUsuario = '', recsListos = false;
    function ponerRecs(filas, uid) {
        recs = filas || []; recsUsuario = uid || ''; recsListos = true;
        guardarLS(CLAVE_REC, { u: recsUsuario, filas: recs });
        cambio('recordatorios-cambio');
    }
    async function cargarRecs() {
        var u = await usuario();
        if (!u) { recs = []; recsListos = true; return cambio('recordatorios-cambio'); }
        var c = leer(CLAVE_REC, null);
        if (c && c.u === u.id && Array.isArray(c.filas)) { recs = c.filas; recsUsuario = u.id; cambio('recordatorios-cambio'); }
        var r = await supabase.from('lotes_recordatorios').select('*').order('creado', { ascending: true }).limit(1000);
        if (r.error) { recsListos = true; return; }   // base sin la 0036 o sin señal: queda la copia
        ponerRecs(r.data, u.id);
    }
    if (api) cargarRecs().catch(function () { /* sin señal: queda la copia */ });
    function recDe(id) { return recs.filter(function (r) { return r.id === id; })[0] || null; }
    function cambiarRec(fila, quitar) {
        var otras = recs.filter(function (r) { return r.id !== (fila ? fila.id : quitar); });
        ponerRecs(fila ? otras.concat(fila) : otras, recsUsuario);
    }
    async function guardarRec(id, datos) {
        var q = id ? supabase.from('lotes_recordatorios').update(datos).eq('id', id) : supabase.from('lotes_recordatorios').insert(datos);
        var r = await q.select().single();
        if (r.error) throw r.error;
        cambiarRec(r.data);
        return r.data;
    }
    function errorTabla(e) {
        var m = mensajeError(e);
        return /lotes_recordatorios|relation|schema cache/i.test(m) ? 'falta crear la tabla de recordatorios en la base (migración 0036)' : m;
    }

    // d: { id, mr, lote, nombre, lat, lon } del lote de la ficha
    async function recNuevo(d) {
        if (!(await usuario())) return sinSesion('🔔 Recordatorio · ' + d.nombre);
        var h = hoy();
        abrir({
            titulo: '🔔 Recordatorio · ' + d.nombre,
            sub: 'Para acordarse de volver a este lote. Solo usted lo ve; queda marcado con 🔔 en el mapa y aparece al registrar la visita del lote en Subsanaciones.',
            html: H.htmlRecForm({ motivo: 'agrandar', texto: '', fecha_limite: '', hoy: h, nuevo: true }),
            acciones: [{ texto: '🔔 Guardar recordatorio', clase: 'primario', id: 'ok', fn: async function () {
                var a = filaNueva({ lote_id: d.id, mr: d.mr, lote: d.lote, lat: d.lat, lon: d.lon, motivo: el('motivo').value, texto: el('texto').value, fecha_limite: el('fecha').value });
                if (a.error) return estado(a.error, 'error');
                if (a.fila.fecha_limite && a.fila.fecha_limite < h) return estado('La fecha límite no puede ser anterior a hoy.', 'error');
                trabajando(true); estado('Guardando…');
                try {
                    var nuevo = await guardarRec(null, a.fila);
                    trabajando(false); dlg.close();
                    avisar('🔔 Recordatorio guardado · ' + d.nombre + ' · ' + textoMotivo(nuevo.motivo) + '.', { texto: '↶ Deshacer', fn: function () { borrarRec(nuevo.id, true); } });
                } catch (e) { trabajando(false); estado('No se guardó: ' + errorTabla(e) + '.', 'error'); }
            } }]
        });
    }
    async function recEditar(id) {
        var r = recDe(id);
        if (!r) return avisar('Ese recordatorio ya no está (se borró o es de otra sesión).');
        var nombre = r.lote ? 'Lote ' + r.lote : r.lote_id;
        abrir({
            titulo: '✏️ Recordatorio · ' + nombre,
            html: H.htmlRecForm({ motivo: r.motivo, texto: r.texto, fecha_limite: r.fecha_limite || '', hoy: hoy(), nuevo: false }),
            acciones: [
                { texto: '🗑 Borrar', clase: 'peligro', izq: true, fn: function () { dlg.close(); borrarRec(r.id); } },
                { texto: 'Guardar cambios', clase: 'primario', id: 'ok', fn: async function () {
                    var a = filaNueva({ lote_id: r.lote_id, mr: r.mr, lote: r.lote, motivo: el('motivo').value, texto: el('texto').value, fecha_limite: el('fecha').value });
                    if (a.error) return estado(a.error, 'error');
                    trabajando(true); estado('Guardando…');
                    try {
                        await guardarRec(r.id, { motivo: a.fila.motivo, texto: a.fila.texto, fecha_limite: a.fila.fecha_limite });
                        trabajando(false); dlg.close(); avisar('✏️ Recordatorio actualizado · ' + nombre + '.');
                    } catch (e) { trabajando(false); estado('No se guardó: ' + errorTabla(e) + '.', 'error'); }
                } }]
        });
    }
    // callado: el ↶ Deshacer de uno recién creado (no se ofrece volver a crearlo)
    async function borrarRec(id, callado) {
        var r = recDe(id);
        if (!r) return;
        var b = await supabase.from('lotes_recordatorios').delete().eq('id', id);
        if (b.error) return avisar('No se borró: ' + errorTabla(b.error) + '.');
        cambiarRec(null, id);
        if (callado) return avisar('↶ Deshecho: se borró el recordatorio.');
        avisar('🗑 Recordatorio borrado.', { texto: '↶ Deshacer', fn: async function () {
            var copiaR = {};
            ['id', 'lote_id', 'mr', 'lote', 'lat', 'lon', 'motivo', 'texto', 'fecha_limite', 'estado', 'resultado', 'evidencia', 'cerrado'].forEach(function (k) { copiaR[k] = r[k]; });
            try { await guardarRec(null, copiaR); avisar('↶ Recordatorio recuperado.'); } catch (e) { avisar('No se recuperó: ' + errorTabla(e) + '.'); }
        } });
    }
    async function recHecho(id) {
        if (!(await usuario())) return sinSesion('✓ Recordatorio hecho');
        var r = recDe(id);
        if (!r) return avisar('Ese recordatorio ya no está (se borró o es de otra sesión).');
        var nombre = r.lote ? 'Lote ' + r.lote : r.lote_id, h = hoy(), subiendo = false;
        function textoBoton() { return driveConectado() ? '📷 Fotos → PDF → Drive' : '☁️ Conectar Drive para subir fotos'; }
        abrir({
            titulo: '✓ Hecho · ' + nombre,
            sub: 'Escriba qué encontró. Las fotos se arman en un PDF y se suben a Drive (Mi unidad › Recordatorios › carpeta del día).',
            html: H.htmlRecHecho({ resumen: resumen(r, h), driveBoton: textoBoton(), driveOff: !driveId(),
                driveTxt: driveId() ? (driveConectado() ? 'Elija las fotos de la visita.' : 'Conecte su Drive (cuenta institucional) y luego elija las fotos.') : 'Drive no está configurado en este equipo: pegue el enlace de las fotos si las tiene.' }),
            acciones: [{ texto: '✓ Marcar hecho', clase: 'primario', id: 'ok', fn: guardar }]
        });
        el('fotos').addEventListener('click', function () {
            if (driveConectado()) { el('archivos').value = ''; return el('archivos').click(); }
            el('drive-txt').textContent = 'Abriendo la ventana de Google…';
            driveConectar(false).then(function () { el('fotos').textContent = textoBoton(); el('drive-txt').textContent = '✓ Drive conectado. Ahora toque «📷 Fotos → PDF → Drive».'; },
                function (e) { el('drive-txt').textContent = '⚠ ' + mensajeError(e); });
        });
        el('archivos').addEventListener('change', async function () {
            var archivos = Array.from(this.files || []);
            if (!archivos.length) return;
            var txt = el('drive-txt'), p = h.split('-'), nom = [r.mr || '', r.lote ? 'Lote' + r.lote : '', 'recordatorio', p[2] + '-' + p[1] + '-' + p[0]].filter(Boolean).join('_');
            subiendo = true; trabajando(true);
            txt.textContent = 'Armando el PDF con ' + archivos.length + (archivos.length === 1 ? ' foto…' : ' fotos…');
            var pdf = null;
            try {
                var fp = await import('../subsanaciones/fotospdf.js');
                pdf = await fp.fotosAPdf(fp.ordenar(await fp.examinar(archivos), 'fecha'), { diseno: 'carta4', reducir: true, nombre: nom, devolver: true }, function () {});
                if (!pdf.bytes) throw new Error('ninguna foto se pudo poner en el PDF');
                txt.textContent = 'Subiendo a Drive…';
                var sub = await subirPdf(pdf.bytes, pdf.nombre, h, 'Recordatorios');
                el('evidencia').value = sub.enlace;
                txt.textContent = '✓ Subido a Mi unidad › ' + nombreCarpeta(h, 'Recordatorios') + ' (' + sub.compartido + '). Falta tocar «✓ Marcar hecho».';
            } catch (e) {
                if (pdf && pdf.bytes) {
                    var zp = await import('../subsanaciones/zippdf.js');
                    zp.descargar(pdf.bytes, pdf.nombre, 'application/pdf');
                    txt.textContent = '⚠ No se pudo subir (' + mensajeError(e) + '). Se descargó el PDF: súbalo y pegue el enlace.';
                } else txt.textContent = '⚠ No se pudo armar el PDF: ' + mensajeError(e);
            }
            subiendo = false; trabajando(false);
        });
        async function guardar() {
            if (subiendo) return;
            var a = cambioHecho({ resultado: el('resultado').value, evidencia: el('evidencia').value });
            if (a.error) { estado(a.error, 'error'); return el(/enlace/.test(a.error) ? 'evidencia' : 'resultado').focus(); }
            trabajando(true); estado('Guardando…');
            try {
                await guardarRec(r.id, a.cambio);
                trabajando(false); dlg.close();
                avisar('✓ Recordatorio hecho · ' + nombre + '.', { texto: '↶ Deshacer', fn: function () { reabrirRec(r.id); } });
            } catch (e) { trabajando(false); estado('No se guardó: ' + errorTabla(e) + '.', 'error'); }
        }
    }
    async function reabrirRec(id) {
        try { await guardarRec(id, REABRIR); avisar('↺ El recordatorio vuelve a estar pendiente.'); } catch (e) { avisar('No se pudo: ' + errorTabla(e) + '.'); }
    }
    // Lista de todos. irA(r): la página lleva el mapa al lote (la ventana se cierra antes)
    async function recLista(irA) {
        if (!(await usuario())) return sinSesion('🔔 Mis recordatorios');
        var verHechos = false;
        function pintar() { el('cont').innerHTML = H.htmlRecLista(ordenar(recs, hoy()), { hoy: hoy(), hechos: verHechos }); }
        abrir({ titulo: '🔔 Mis recordatorios', sub: 'Los lotes que tiene que volver a visitar. Solo usted los ve.', foco: false,
            alCerrar: function () { window.removeEventListener('recordatorios-cambio', repintar); } });
        // Si desde la lista se abre «✓ Hecho», la ventana pasa a ser otra: deja de repintarse
        var miCont = el('cont');
        function repintar() { if (dlg.open && el('cont') === miCont) pintar(); else window.removeEventListener('recordatorios-cambio', repintar); }
        window.addEventListener('recordatorios-cambio', repintar);
        pintar();
        el('cont').addEventListener('change', function (ev) { if (ev.target.dataset.mr === 'ver-hechos') { verHechos = ev.target.checked; pintar(); } });
        el('cont').addEventListener('click', function (ev) {
            var b = ev.target.closest('[data-rec-ir],[data-rec-hecho],[data-rec-reabrir]');
            if (!b) return;
            if (b.dataset.recIr) { var r = recDe(b.dataset.recIr); dlg.close(); if (r && irA) irA(r); }
            else if (b.dataset.recHecho) recHecho(b.dataset.recHecho);
            else reabrirRec(b.dataset.recReabrir);
        });
    }
    var recordatorios = {
        listos: function () { return recsListos; },
        todos: function () { return recs.slice(); },
        deLote: function (id) { return pendientesDe(recs, id); },
        cuentas: function () { return cuentas(recs, hoy()); },
        plazo: function (r) { return plazo(r, hoy()); },
        htmlLote: function (id) { return H.htmlRecLote(pendientesDe(recs, id), hoy()); },
        nuevo: recNuevo, editar: recEditar, hecho: recHecho, lista: recLista
    };

    // ---------- 7. 📝 Revisión de descripciones (tablas lotes_desc_oficial y lotes_desc_revision, 0040; revdesc_ui.js) ----------
    var revdesc = crearRevDesc({ supabase: api ? supabase : null, usuario: usuario, abrir: abrir, el: el, boton: boton, estado: estado, trabajando: trabajando,
        cerrar: function () { if (dlg && dlg.open) dlg.close(); }, abierta: function (cont) { return !!(dlg && dlg.open && el('cont') === cont); },
        avisar: avisar, sinSesion: sinSesion });

    var subiendoCola = false;
    function enviarOp(op) {
        if (op.accion === 'eliminar') return api.enviar('eliminar', { id: op.id }).then(function () { return {}; });
        if (op.accion === 'actualizar') return api.enviar('actualizar', { id: op.id, registro: op.registro });
        return api.enviar('crear', { registro: op.registro, tipo: op.tipo || 'EJECUCIÓN', unaVez: true });
    }
    async function subirColaMapa() {
        if (!api || subiendoCola) return;
        subiendoCola = true;
        // Sin sesión no se sabe de quién es: espera
        var cola = await usuario() ? miCola() : [];
        if (!cola.some(function (op) { return op.pendiente; })) { subiendoCola = false; publicarCola(null); return; }
        var marca = Date.now(), tomada = tomar(cola, marca);
        if (!guardarMiCola(tomada)) { subiendoCola = false; return; }
        try {
            var res = await subirCola(tomada, marca, enviarOp);
            var queda = fusionar(miCola(), tomada, res.subidas);
            guardarMiCola(queda);
            pasarEvidencias(localStorage, res.subidas);
            var nuevos = [], quitar = [];
            res.subidas.forEach(function (s) {
                if (!s.ok) return;
                quitar.push(s.id);
                if (s.registro) nuevos.push(s.registro);
            });
            if (nuevos.length || quitar.length) ponerEnCopia(nuevos, quitar);
            publicarCola(resumenSubida(res.subidas, queda));
            subiendoCola = false;
            if (quedaPorSubir(queda, res.subidas)) setTimeout(subirColaMapa, 0);
            return res;
        } catch (e) {
            publicarCola(resumenSubida([{ ok: false, red: esErrorDeRed(e), error: e }], miCola()));
        }
        subiendoCola = false;
    }
    window.addEventListener('online', subirColaMapa);
    subirColaMapa();
    // ✅ Sin novedad de LV/RyT y tramos guardados sin señal (cola_sn.js)
    async function subirSinNovedad() {
        var u = await usuario();
        if (!u) return;
        var r = await subirSN(localStorage, supabase, u.id);
        r.subidas.forEach(function (s) {
            if (s.que === 'rev') guardarLS('revisiones_cache', leer('revisiones_cache', []).filter(function (x) { return x.id !== s.fila.id; }).concat(s.fila));
        });
        if (r.subidas.length) avisar('✓ Se ' + (r.subidas.length === 1 ? 'subió 1 «Sin novedad»' : 'subieron ' + r.subidas.length + ' «Sin novedad»') + ' que estaba' + (r.subidas.length === 1 ? '' : 'n') + ' en este equipo.');
        if (r.error) avisar('⚠ Un «Sin novedad» guardado en este equipo no se pudo subir: ' + r.error);
    }
    window.addEventListener('online', subirSinNovedad);
    subirSinNovedad();

    return { sinNovedad: sinNovedad, varios: varios, preruta: preruta, quitarPreruta: quitarPreruta, cuadrillasDe: cuadrillasDe, subsanar: subsanar, revisionSN: revisionSN, tramoSN: tramoSN,
        recordatorios: recordatorios, revdesc: revdesc, reintentarCola: subirColaMapa,
        visitaDeHoy: function (mr, lote) { return visitaDeHoy(copia().registros, mr, lote, hoy()); } };
}
