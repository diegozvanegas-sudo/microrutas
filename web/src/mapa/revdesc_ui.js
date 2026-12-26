// 📝 Revisión de descripciones de lotes en el Mapa rápido (tablas lotes_desc_oficial y lotes_desc_revision, 0040). Usa la ventana
// de acciones rápidas (rapido.js le pasa abrir, el, estado…). Solo para quien puede ver el contrato: la base no le devuelve
// nada a los demás y entonces ni la sección de la ficha ni el botón de Herramientas aparecen. Lo del lote llega al abrir:
// al empezar solo se baja una lista ligera (microrruta, cuadrilla, alerta) y las revisiones. Avisa con «revdesc-cambio».
import { comoMover } from '../movimiento.js';
import { filaRevision, inicial, cuentas, cuadrillas, filtrar, COLUMNAS, filasExcel } from './revdesc.js';
import * as H from './revdesc_html.js';
import { esc } from './rapido_html.js';
import { esDeManto } from './manto_dibujo.js';
import { hoy } from '../subsanaciones/util.js';

var LIGERA = 'mr, cuadrilla, lote, alerta, motivo, npol', PREF = 'rapido_revdesc_filtro', PAGINA = 1000;
var OPCIONES = ['dir_ok', 'area_ok', 'mapa', 'claridad', 'estado'], BORRADOR = 'revdesc_borrador';   // borrador: lo escrito, al pasar a Manto Verde a dibujar
function leer(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
function guardarLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } }
function cambio() { window.dispatchEvent(new Event('revdesc-cambio')); }
function mensaje(e) {
    var m = (e && e.message) || String(e || 'error desconocido');
    return /lotes_desc_|relation|schema cache/i.test(m) ? 'falta crear las tablas de la revisión en la base (migración 0040)' : m;
}

// x: { supabase, usuario, abrir, el, boton, estado, trabajando, cerrar, abierta(cont), avisar, sinSesion }
export function crearRevDesc(x) {
    var sb = x.supabase, lista = [], porMr = {}, revs = {}, listos = false, completas = {};

    // Supabase devuelve como mucho 1.000 filas por pedido: se pide por partes
    async function todas(tabla, columnas, filtro) {
        var out = [];
        for (var desde = 0; ; desde += PAGINA) {
            var q = sb.from(tabla).select(columnas).order('mr').range(desde, desde + PAGINA - 1);
            if (filtro) q = filtro(q);
            var r = await q;
            if (r.error) throw r.error;
            out = out.concat(r.data || []);
            if (!r.data || r.data.length < PAGINA) return out;
        }
    }
    async function cargar() {
        if (!sb || !(await x.usuario())) { listos = true; return; }
        try {
            var res = await Promise.all([todas('lotes_desc_oficial', LIGERA), todas('lotes_desc_revision', '*')]);
            lista = res[0]; porMr = {}; revs = {};
            lista.forEach(function (o) { porMr[o.mr] = o; });
            res[1].forEach(function (r) { revs[r.mr] = r; });
        } catch (e) { lista = []; porMr = {}; }   // sin la 0040, sin permiso de contrato o sin señal: no aparece
        listos = true;
        cambio();
        llegaDelMapa();
    }
    // Manto Verde abierto desde la revisión del Mapa rápido (?revisar=): la misma ventana, con lo que ya estaba escrito
    // El borrador se borra solo cuando la ventana ya abrió: sin señal, al recargar sigue ahí
    async function llegaDelMapa() {
        var u = new URL(location.href), mr = String(u.searchParams.get('revisar') || '').toUpperCase(), b = leer(BORRADOR, null);
        if (!mr) return;
        if (!porMr[mr]) return setTimeout(function () {   // la página pone su aviso después de este archivo
            x.avisar('No se pudo abrir la revisión de ' + mr + ' (¿sin señal?). Lo que escribió sigue guardado en este equipo: recargue la página.');
        }, 1000);
        if (!(await revisar(mr, null, b && b.mr === mr ? b.valores : null))) return;
        u.searchParams.delete('revisar');
        history.replaceState(history.state, '', u);
        try { localStorage.removeItem(BORRADOR); } catch (e) { /* nada */ }
    }
    cargar();

    async function completa(mr) {
        if (completas[mr]) return completas[mr];
        var r = await sb.from('lotes_desc_oficial').select('*').eq('mr', mr).maybeSingle();
        if (r.error) throw r.error;
        if (!r.data) throw new Error('esa microrruta no está en la descripción oficial cargada');
        return (completas[mr] = r.data);
    }
    async function guardar(fila) {
        var r = await sb.from('lotes_desc_revision').upsert(fila, { onConflict: 'mr' }).select().single();
        if (r.error) throw r.error;
        revs[r.data.mr] = r.data;
        cambio();
        return r.data;
    }
    async function quitar(mr) {
        var r = await sb.from('lotes_desc_revision').delete().eq('mr', mr);
        if (r.error) throw r.error;
        delete revs[mr];
        cambio();
    }
    function nombre(of) { return of.lote && of.lote !== 'NA' ? 'Lote ' + of.lote + ' · ' + of.mr : of.mr; }
    function valor(campo) { var i = x.el('rd-' + campo).querySelector('input:checked'); return i ? i.value : ''; }

    function leerForm() {
        var o = { obs: x.el('obs').value, propuesta: x.el('propuesta').value };
        OPCIONES.forEach(function (k) { o[k] = valor(k); });
        return o;
    }
    // El error va debajo de la pregunta que falta, no al final de la ventana
    function quitarError() {
        x.el('cont').querySelectorAll('.rd-error').forEach(function (n) { n.remove(); });
        x.el('cont').querySelectorAll('[aria-describedby="rd-error"]').forEach(function (n) { n.removeAttribute('aria-describedby'); });
    }
    function ponerError(campo, texto) {
        quitarError(); x.estado('');
        var c = x.el(OPCIONES.indexOf(campo) === -1 ? campo : 'rd-' + campo), n = document.createElement('span'), foco = c.querySelector('input:checked') || c.querySelector('input') || c;
        n.className = 'rd-error'; n.id = 'rd-error'; n.setAttribute('role', 'alert'); n.textContent = texto;
        c.insertAdjacentElement('afterend', n);
        foco.setAttribute('aria-describedby', 'rd-error');
        c.scrollIntoView({ block: 'center', behavior: comoMover() });
        foco.focus({ preventScroll: true });
    }
    function ponerForm(o) {
        quitarError();
        x.el('obs').value = o.obs || ''; x.el('propuesta').value = o.propuesta || '';
        OPCIONES.forEach(function (k) { x.el('rd-' + k).querySelectorAll('input').forEach(function (i) { marcar(i, i.value === o[k]); }); });
    }
    function marcar(i, si) { i.checked = si; if (si) i.dataset.puesta = '1'; else delete i.dataset.puesta; }
    // Borrar, copiar la oficial, limpiar y desmarcar. Deshacer vale hasta que se vuelva a escribir o marcar algo
    function herramientas(cont, of) {
        var antes = null;
        function deshacer(o) { antes = o; cont.querySelectorAll('[data-rd-deshacer]').forEach(function (b) { b.hidden = !o; }); }
        function cambiar(nuevo) { var a = leerForm(); ponerForm(Object.assign({}, a, nuevo)); deshacer(a); x.estado(''); }
        cont.addEventListener('input', function () { deshacer(null); quitarError(); });
        cont.addEventListener('click', function (ev) {
            var i = ev.target;
            if (i.matches('.rd-opc input')) {   // tocar la que ya estaba marcada la desmarca
                var ya = i.dataset.puesta === '1';
                i.closest('.rd-opc').querySelectorAll('input').forEach(function (r) { marcar(r, r === i && !ya); });
                if (ya) deshacer(null);
                return;
            }
            var b = i.closest('[data-rd-txt],[data-rd-limpiar],[data-rd-deshacer],[data-rd-manto]');
            if (!b) return;
            if (b.hasAttribute('data-rd-manto')) return guardarLS(BORRADOR, { mr: of.mr, valores: leerForm() });
            if (b.hasAttribute('data-rd-deshacer')) { var a = antes; deshacer(null); return ponerForm(a); }
            if (b.hasAttribute('data-rd-limpiar')) return cambiar({ dir_ok: '', area_ok: '', mapa: '', claridad: '', estado: '', obs: '', propuesta: '' });
            cambiar({ propuesta: b.dataset.rdTxt === 'copiar' ? of.descripcion : '' });
            x.el('propuesta').focus();
        });
    }

    // Formulario de una microrruta. volver: al guardar o cerrar, vuelve a la lista. escrito: lo que se llevaba al salir a dibujar
    async function revisar(mr, volver, escrito, nota) {
        if (window.MantoDibujo && window.MantoDibujo.ocupado()) return x.avisar('Hay un dibujo abierto: guárdelo o cancélelo primero.');
        mr = String(mr || '').toUpperCase();
        if (!(await x.usuario())) return x.sinSesion('📝 Revisión de la descripción');
        var ligera = porMr[mr];
        if (!ligera) return x.avisar('Esa microrruta no está en la descripción oficial cargada (o no tiene permiso de contrato).');
        var of;
        try { of = await completa(mr); } catch (e) { return x.avisar('No se pudo traer la descripción: ' + mensaje(e) + '.'); }
        var rev = revs[mr] || null, guardado = false, enManto = !window.MantoVerde && esDeManto(of.cuadrilla);
        x.abrir({
            titulo: '📝 ' + nombre(of),
            sub: 'Compare la descripción oficial con el mapa (satélite y Street View) y califique. La alerta es una pista para priorizar, no el resultado.',
            html: H.htmlForm(of, escrito || inicial(of, rev), { rev: rev, enManto: enManto }), foco: false,
            acciones: (rev ? [{ texto: '🗑 Quitar', clase: 'peligro', izq: true, fn: function () { borrar(mr); } }] : [])
                .concat([{ texto: '💾 Guardar', clase: 'primario', id: 'ok', fn: enviar }]),
            alCerrar: function () { if (volver && !guardado) setTimeout(volver, 0); }
        });
        herramientas(x.el('cont'), of);
        if (!enManto) ponerDibujo(x.el('dibujo'));
        return true;   // abrió
        // ✏️ Dibujar o borrar pedazos: la ventana se cierra, se dibuja en el mapa y vuelve con lo escrito
        async function ponerDibujo(nodo) {
            try { if (!window.MantoDibujo) { nodo.textContent = 'Cargando el dibujo del lote…'; await import('./manto_dibujo_ui.js'); } }
            catch (e) { nodo.textContent = 'No se pudo cargar la herramienta de dibujo (¿sin señal?). Cierre y vuelva a abrir la revisión.'; return; }
            if (!nodo.isConnected || !window.MantoDibujo) return;
            var lleva = null;
            window.MantoDibujo.enlazar({ nodo: nodo, mr: mr, cuad: /^\d+$/.test(of.cuadrilla) ? of.cuadrilla : '', area: of.area, esc: esc, nota: nota || '',
                salir: function () { lleva = leerForm(); guardado = true; x.cerrar(); },
                volver: function (n) { revisar(mr, volver, lleva, n); } });
        }
        async function enviar() {
            var a = filaRevision(Object.assign({ mr: mr, oficial: of.descripcion }, leerForm()));
            if (a.error) return ponerError(a.campo, a.error);
            quitarError();
            x.trabajando(true); x.estado('Guardando…');
            try {
                await guardar(a.fila);
                guardado = true;
                x.trabajando(false); x.cerrar();
                x.avisar('📝 Revisión guardada · ' + nombre(of) + '.');
                if (volver) volver();
            } catch (e) { x.trabajando(false); x.estado('No se guardó: ' + mensaje(e) + '.', 'error'); x.el('estado').scrollIntoView({ block: 'nearest', behavior: comoMover() }); }
        }
    }
    // Al cerrar el formulario, su alCerrar ya vuelve a la lista si venía de ella
    async function borrar(mr) {
        var antes = revs[mr];
        if (!antes) return;
        x.cerrar();
        try { await quitar(mr); } catch (e) { return x.avisar('No se quitó: ' + mensaje(e) + '.'); }
        x.avisar('🗑 Se quitó la revisión de ' + mr + '.', { texto: '↶ Deshacer', fn: async function () {
            var copia = {};
            ['mr', 'dir_ok', 'area_ok', 'mapa', 'claridad', 'estado', 'obs', 'propuesta'].forEach(function (k) { copia[k] = antes[k]; });
            try { await guardar(copia); x.avisar('↶ Revisión recuperada.'); } catch (e) { x.avisar('No se recuperó: ' + mensaje(e) + '.'); }
        } });
    }

    // Lista para trabajar por cuadrilla. irA(mr): la página lleva el mapa al lote (la ventana se cierra antes).
    // Se guarda en el equipo solo la cuadrilla y el filtro (preferencias); la búsqueda empieza vacía
    async function verLista(irA) {
        if (!(await x.usuario())) return x.sinSesion('📝 Revisión de descripciones');
        var pref = leer(PREF, {}), f = { cuad: pref.cuad || '', ver: pref.ver || 'pendientes', texto: '' }, cuads = cuadrillas(lista);
        if (f.cuad && cuads.indexOf(f.cuad) === -1) f.cuad = '';
        x.abrir({
            titulo: '📝 Revisión de descripciones',
            sub: 'Cada microrruta contra la descripción oficial (BD de programaciones). Primero las 🔴, luego las 🟡. Lo que se propone no cambia nada hasta que EMVARIAS lo avale.',
            html: H.htmlListaFiltros({ cuads: cuads, cuad: f.cuad, ver: f.ver, texto: '' }), foco: false,
            acciones: [{ texto: '⬇️ Excel', clase: 'secundario', id: 'excel', fn: excel }],
            alCerrar: function () { window.removeEventListener('revdesc-cambio', repintar); }
        });
        var cont = x.el('cont');
        function pintar() {
            x.el('lista-cont').innerHTML = H.htmlLista(filtrar(lista, revs, f), cuentas(lista, revs, f.cuad), { revs: revs, ver: f.ver });
        }
        function repintar() { if (x.abierta(cont)) pintar(); else window.removeEventListener('revdesc-cambio', repintar); }
        window.addEventListener('revdesc-cambio', repintar);
        pintar();
        cont.addEventListener('change', function (ev) {
            var k = ev.target.dataset.mr;
            if (k !== 'cuad' && k !== 'ver') return;
            f[k] = ev.target.value;
            guardarLS(PREF, { cuad: f.cuad, ver: f.ver });
            pintar();
        });
        cont.addEventListener('input', function (ev) { if (ev.target.dataset.mr === 'texto') { f.texto = ev.target.value; pintar(); } });
        cont.addEventListener('click', function (ev) {
            var b = ev.target.closest('[data-rd-ir],[data-rd-revisar]');
            if (!b) return;
            if (b.dataset.rdIr) { var m = b.dataset.rdIr; x.cerrar(); if (irA) irA(m); }
            else revisar(b.dataset.rdRevisar, function () { verLista(irA); });
        });
        async function excel() {
            var b = x.boton('excel');
            x.trabajando(true); b.textContent = '⏳ Armando…'; x.estado('Trayendo las descripciones' + (f.cuad ? ' de la cuadrilla ' + f.cuad : '') + '…');
            try {
                var filas = filasExcel(await todas('lotes_desc_oficial', '*', f.cuad ? function (q) { return q.eq('cuadrilla', f.cuad); } : null), revs);
                var { default: ExcelJS } = await import('exceljs');
                var wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Revisión');
                ws.columns = COLUMNAS.map(function (c) { return { header: c[0], width: c[1] }; });
                filas.forEach(function (fl) { ws.addRow(fl).alignment = { vertical: 'top', wrapText: true }; });
                ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
                ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF167A55' } };
                ws.getRow(1).alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
                ws.views = [{ state: 'frozen', ySplit: 1, xSplit: 4 }];
                ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLUMNAS.length } };
                var blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
                var a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = 'Revision descripciones' + (f.cuad ? ' Cuadrilla ' + f.cuad : '') + ' - ' + hoy() + '.xlsx';
                document.body.appendChild(a); a.click(); a.remove();
                setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
                x.estado('Excel listo: ' + filas.length + ' microrrutas.', 'ok');
            } catch (e) { x.estado('No se pudo armar el Excel: ' + mensaje(e) + '. Vuelva a intentar.', 'error'); }
            x.trabajando(false); b.textContent = '⬇️ Excel';
        }
    }

    return {
        listos: function () { return listos; },
        disponible: function () { return lista.length > 0; },
        // Bloque de la ficha del lote (vacío si no hay datos de esa microrruta o no hay permiso)
        htmlLote: function (mr) { var of = porMr[String(mr || '').toUpperCase()]; return of ? H.htmlFicha(of, revs[of.mr] || null) : ''; },
        resumenLote: function (mr) { var of = porMr[String(mr || '').toUpperCase()]; return of ? H.resumenFicha(of, revs[of.mr] || null) : ''; },
        revisar: function (mr) { return revisar(mr); },
        lista: verLista
    };
}
