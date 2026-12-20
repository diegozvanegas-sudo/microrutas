// 📝 Revisión de descripciones de lotes en el Mapa rápido (tablas lotes_desc_oficial y lotes_desc_revision, 0040). Usa la ventana
// de acciones rápidas (rapido.js le pasa abrir, el, estado…). Solo para quien puede ver el contrato: la base no le devuelve
// nada a los demás y entonces ni la sección de la ficha ni el botón de Herramientas aparecen. Lo del lote llega al abrir:
// al empezar solo se baja una lista ligera (microrruta, cuadrilla, alerta) y las revisiones. Avisa con «revdesc-cambio».
import { filaRevision, inicial, cuentas, cuadrillas, filtrar, COLUMNAS, filasExcel } from './revdesc.js';
import * as H from './revdesc_html.js';

var LIGERA = 'mr, cuadrilla, lote, alerta, motivo, npol', PREF = 'rapido_revdesc_filtro', PAGINA = 1000;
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
    function valor(campo) { var i = x.el(campo).querySelector('input:checked'); return i ? i.value : ''; }

    // Formulario de una microrruta. volver: al guardar o cerrar, vuelve a la lista
    async function revisar(mr, volver) {
        mr = String(mr || '').toUpperCase();
        if (!(await x.usuario())) return x.sinSesion('📝 Revisión de la descripción');
        var ligera = porMr[mr];
        if (!ligera) return x.avisar('Esa microrruta no está en la descripción oficial cargada (o no tiene permiso de contrato).');
        var of;
        try { of = await completa(mr); } catch (e) { return x.avisar('No se pudo traer la descripción: ' + mensaje(e) + '.'); }
        var rev = revs[mr] || null, guardado = false;
        x.abrir({
            titulo: '📝 ' + nombre(of),
            sub: 'Compare la descripción oficial con el mapa (satélite y Street View) y califique. La alerta es una pista para priorizar, no el resultado.',
            html: H.htmlForm(of, inicial(of, rev), { rev: rev }), foco: false,
            acciones: (rev ? [{ texto: '🗑 Quitar', clase: 'peligro', izq: true, fn: function () { borrar(mr); } }] : [])
                .concat([{ texto: '💾 Guardar', clase: 'primario', id: 'ok', fn: enviar }]),
            alCerrar: function () { if (volver && !guardado) setTimeout(volver, 0); }
        });
        async function enviar() {
            var a = filaRevision({ mr: mr, dir_ok: valor('dir_ok'), area_ok: valor('area_ok'), mapa: valor('mapa'), claridad: valor('claridad'), estado: valor('estado'),
                obs: x.el('obs').value, propuesta: x.el('propuesta').value });
            if (a.error) {
                x.estado(a.error, 'error');
                var c = x.el(a.campo);
                if (c) { c.scrollIntoView({ block: 'center', behavior: 'smooth' }); (c.querySelector('input') || c).focus({ preventScroll: true }); }
                return;
            }
            x.trabajando(true); x.estado('Guardando…');
            try {
                await guardar(a.fila);
                guardado = true;
                x.trabajando(false); x.cerrar();
                x.avisar('📝 Revisión guardada · ' + nombre(of) + '.');
                if (volver) volver();
            } catch (e) { x.trabajando(false); x.estado('No se guardó: ' + mensaje(e) + '.', 'error'); }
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
                a.download = 'Revision descripciones' + (f.cuad ? ' Cuadrilla ' + f.cuad : '') + ' - ' + new Date().toISOString().slice(0, 10) + '.xlsx';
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
