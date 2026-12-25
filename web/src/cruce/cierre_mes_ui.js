// Ventana 📄 Cierre del mes (#dlg-mes en cruce.html). La cuenta está en cierre_mes.js.
import { cierreMes, comparar, soloCuads, mesAnterior, nombreMes, textoDifMes, hojasCierre, textoCierreMes } from './cierre_mes.js';
import { descargarHojas } from '../subsanaciones/excel.js';
import { fijarItems } from '../subsanaciones/estado.js';
import { leerCopia } from '../visitas_copia.js';
import { crearApi } from '../api.js';
import { textoError } from '../errores.js';
import { porPartes } from '../delta.js';

function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
function num(n) { return Math.round(n).toLocaleString('es-CO'); }
// dep: { supabase, prog(): programación abierta, reportes(), cuads(): elegidas en el filtro, hoy(), toast, copiar(texto, aviso) }
export function iniciarCierreMes(dep) {
    var dlg = $('dlg-mes'), datos = null, cierre = null, vez = 0;
    async function programaciones(meses) {
        var out = {}, p = dep.prog();
        if (dep.supabase) {
            var r = await dep.supabase.from('programaciones').select('mes, datos').in('mes', meses);
            if (r.error) throw r.error;
            r.data.forEach(function (f) { out[f.mes] = f.datos; });
        }
        if (p) out[p.mes] = p;   // la abierta en la página puede tener lo último
        return out;
    }
    async function listaMeses() {
        var p = dep.prog(), meses = p ? [p.mes] : [];
        if (dep.supabase) { var r = await dep.supabase.from('programaciones').select('mes'); if (!r.error) r.data.forEach(function (f) { if (meses.indexOf(f.mes) === -1) meses.push(f.mes); }); }
        return meses.sort().reverse();
    }
    async function cargarDatos() {
        var v = null, avisos = [];
        try { v = dep.supabase ? await crearApi(dep.supabase).leer() : null; } catch (e) { avisos.push('Sin conexión: las visitas son las de la última vez que se abrió Subsanaciones en este equipo.'); }
        v = v || leerCopia() || {};
        fijarItems(v.items || [], v.itemsOperacion || []);
        var desc = [];
        try {
            if (dep.supabase) desc = await porPartes(async function (a, b) {
                var r = await dep.supabase.from('descuentos').select('id, tipo, fecha, filas').order('id').range(a, b);
                if (r.error) throw r.error;
                return r.data;
            });
        } catch (e) { avisos.push('No se pudieron leer los descuentos: ' + textoError(e) + '.'); desc = []; }
        return { visitas: v.registros || [], descuentos: desc, avisos: avisos };
    }
    function pintar(sinAntes, avisos) {
        var c = cierre, fila = function (x) {
            return '<tr' + (x.cuad === 'Total' ? ' class="total"' : '') + '><th>' + (x.cuad === 'Total' ? 'Total' : x.cuad ? 'C' + esc(x.cuad) : 'Sin cuadrilla') + '</th><td><b>' + (x.pct == null ? '—' : x.pct + ' %') + '</b></td>' +
                '<td class="' + (x.dif > 0 ? 'bien' : x.dif < 0 ? 'mal' : '') + '">' + textoDifMes(x) + '</td><td>' + x.hechos + ' de ' + x.debian + '</td><td>' + x.tarde + '</td><td>' + x.visitas + '</td><td>' + x.vencidas + '</td><td>' + (x.m2 ? num(x.m2) : '0') + '</td><td>' + (x.adicionado ? num(x.adicionado) : '0') + '</td></tr>';
        };
        var faltan = c.filas.filter(function (x) { return x.faltan.length; });
        $('ms-res').innerHTML = avisos.map(function (a) { return '<p class="cz-falta">⚠ ' + esc(a) + '</p>'; }).join('') +
            '<p class="sub">' + (c.abierto ? 'El mes sigue abierto: cuenta lo que ya debía ir hasta hoy.' : 'Mes cerrado, con los reportes de hasta una semana después.') + (sinAntes ? ' No hay programación del mes anterior para comparar.' : '') + '</p>' +
            '<div class="cz-ll-tabla-caja" tabindex="0"><table class="cz-ll-tabla cz-ms-tabla"><thead><tr><th>Cuadrilla</th><th>Cumple</th><th>Mes anterior</th><th>Lotes</th><th>Tarde</th><th>Visitas</th><th>Vencidas</th><th>Descontado m²</th><th>Adicionado m²</th></tr></thead><tbody>' +
            c.filas.concat([c.total]).map(fila).join('') + '</tbody></table></div>' +
            (faltan.length ? '<details class="cz-plegable"><summary>Lotes sin ejecutar (' + (c.total.debian - c.total.hechos) + ')</summary>' + faltan.map(function (x) { return '<p class="cz-ms-faltan"><b>' + (x.cuad ? 'C' + esc(x.cuad) : 'Sin cuadrilla') + '</b> · ' + esc(x.faltan.join(', ')) + '</p>'; }).join('') + '</details>' : '');
    }
    async function calcular() {
        var yo = ++vez, mes = $('ms-mes').value;
        botones(false);
        $('ms-res').innerHTML = '<p class="sub">Calculando…</p>';
        try {
            if (!datos) datos = await cargarDatos();
            var ps = await programaciones([mes, mesAnterior(mes)]);
            if (yo !== vez || !dlg.open) return;
            if (!ps[mes]) throw new Error('no está la programación de ' + nombreMes(mes));
            var hacer = function (p) { return p ? soloCuads(cierreMes({ prog: p, reportes: dep.reportes(), visitas: datos.visitas, descuentos: datos.descuentos, hoy: dep.hoy() }), dep.cuads()) : null; };
            var antes = hacer(ps[mesAnterior(mes)]);
            cierre = comparar(hacer(ps[mes]), antes);
            pintar(!antes, datos.avisos);
            botones(true);
        } catch (e) { if (yo === vez && dlg.open) $('ms-res').innerHTML = '<p class="cz-falta">No se pudo armar el cierre: ' + esc(textoError(e)) + '.</p>'; }
    }
    function botones(si) { $('ms-excel').disabled = $('ms-copiar').disabled = !si; }
    $('cz-mes').onclick = async function () {
        botones(false); $('ms-res').innerHTML = '<p class="sub">Leyendo…</p>'; $('ms-mes').innerHTML = '';
        dlg.showModal();
        var meses = [];
        try { meses = await listaMeses(); } catch (e) { meses = dep.prog() ? [dep.prog().mes] : []; }
        if (!dlg.open) return;
        $('ms-mes').innerHTML = meses.map(function (m) { return '<option value="' + esc(m) + '">' + esc(nombreMes(m)) + '</option>'; }).join('');
        if (dep.prog()) $('ms-mes').value = dep.prog().mes;
        calcular();
    };
    $('ms-mes').onchange = calcular;
    $('ms-cerrar').onclick = function () { dlg.close(); };
    dlg.addEventListener('click', function (ev) { if (ev.target === dlg) dlg.close(); });
    dlg.addEventListener('close', function () { vez++; datos = cierre = null; $('ms-res').innerHTML = ''; });
    $('ms-copiar').onclick = function () { if (cierre) dep.copiar(textoCierreMes(cierre), 'Cierre del mes copiado'); };
    $('ms-excel').onclick = async function () {
        if (!cierre) return;
        this.disabled = true;
        try { await descargarHojas(hojasCierre(cierre), 'cierre_' + cierre.mes + '.xlsx'); dep.toast('✓ Excel descargado.'); }
        catch (e) { dep.toast('No se pudo hacer el Excel: ' + textoError(e) + '.'); }
        finally { this.disabled = !cierre; }
    };
}
