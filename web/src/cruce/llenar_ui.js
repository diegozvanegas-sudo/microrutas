// Ventana 📥 Llenar el Excel de programación (📊 Cruce). La lógica está en llenar_excel.js.
// Abre vacía; al cerrarla (Cerrar, Esc o tocando afuera) se suelta el Excel y lo calculado. No guarda nada: descarga una copia.
import { $, toast } from '../subsanaciones/ui.js';
import { esc } from '../subsanaciones/util.js';
import { filasHoja } from '../subsanaciones/programacion.js';
import { diaCorto } from './cruce.js';
import { leerDestinos, ejecuciones, planLlenado, aplicar, nombreLleno } from './llenar_excel.js';
import { textoError } from '../errores.js';

var turno = 0, libro = null, archivo = '', plan = null;

function fechaCorta(f) { return f ? diaCorto(f) : ''; }
function plural(n, uno, varios) { return n + ' ' + (n === 1 ? uno : varios); }
function rotulo(x) { return x.lote && !/^N\/?A$/i.test(x.lote) ? 'lote ' + x.lote + ' (' + x.codigo + ')' : x.codigo; }
function donde(s) { return s.hoja + (s.sif ? ' Q' + s.q : '') + ' · fila ' + s.fila; }

function limpiar() {
    turno++;
    libro = null; plan = null; archivo = '';
    $('ll-archivo').value = '';
    $('ll-estado').textContent = '';
    $('ll-res').innerHTML = '';
    $('ll-bajar').disabled = true;
    $('ll-bajar').textContent = '⬇️ Descargar el Excel lleno';
    $('ll-elegir').disabled = false;
}

// Supabase entrega de a 1.000 filas
async function paginar(pedir) {
    var out = [];
    for (var desde = 0; ; desde += 1000) {
        var r = await pedir(desde, desde + 999);
        if (r.error) throw new Error(r.error.message);
        out = out.concat(r.data || []);
        if (!r.data || r.data.length < 1000) return out;
    }
}

async function fuentes(op, d) {
    var out = { reportes: [], visitas: [], rutas: [], avisos: [] };
    try { out.reportes = await op.reportes(); } catch (e) { out.avisos.push('No se pudieron leer los reportes del Cruce (' + textoError(e) + ').'); }
    if (!op.supabase) { out.avisos.push('Sin conexión a la base: solo se usaron los reportes guardados en este equipo (faltan revisiones y pre-ruta).'); return out; }
    try {
        out.visitas = await paginar(function (a, b) {
            return op.supabase.from('visitas').select('microrruta, lote, cuadrilla, fecha_ejecucion').eq('tipo', 'EJECUCION')
                .gte('fecha_ejecucion', d.desde).lte('fecha_ejecucion', d.hasta).order('creado').range(a, b);
        });
    } catch (e) { out.avisos.push('No se pudieron leer las revisiones (' + textoError(e) + '): faltan sus fechas.'); }
    try {
        out.rutas = await paginar(function (a, b) {
            return op.supabase.from('rutas').select('lote, cuadrilla, fecha_ejecucion').gte('fecha_ejecucion', d.desde).lte('fecha_ejecucion', d.hasta).order('id').range(a, b);
        });
    } catch (e) { out.avisos.push('No se pudo leer la pre-ruta (' + textoError(e) + '): faltan sus fechas.'); }
    return out;
}

function pintar(d, f) {
    var p = plan, filasCambian = {};
    p.cambios.forEach(function (c) { filasCambian[c.hoja + '|' + c.fila] = 1; });
    var nFilas = Object.keys(filasCambian).length;
    var html = '<p class="sub cz-ll-fuentes">Del ' + esc(fechaCorta(d.desde)) + ' al ' + esc(fechaCorta(d.hasta)) + ' se encontraron ' +
        plural(f.reportes.length, 'reporte del Cruce', 'reportes del Cruce') + ', ' + plural(f.visitas.length, 'revisión', 'revisiones') + ' y ' +
        plural(f.rutas.length, 'lote de la pre-ruta', 'lotes de la pre-ruta') + ' con fecha.</p>' +
        f.avisos.map(function (a) { return '<p class="cz-falta cz-ll-aviso">⚠ ' + esc(a) + '</p>'; }).join('');
    html += '<div class="cz-cuenta">' + [
        ['bien', nFilas, nFilas === 1 ? 'fila se llena' : 'filas se llenan'],
        ['', p.filas.filter(function (x) { return x.estado === 'excel'; }).length, 'ya estaban en el Excel'],
        [p.choques.length + p.sobran.length + p.repetidos.length ? 'ojo' : '', p.choques.length + p.sobran.length + p.repetidos.length + p.otraCuad.length + p.variosDias.length, 'por revisar']
    ].map(function (x) { return '<div class="cz-dato ' + x[0] + '"><b>' + x[1] + '</b><span>' + x[2] + '</span></div>'; }).join('') + '</div>';
    // Por hoja (SIF por quincena)
    html += '<div class="cz-ll-tabla-caja"><table class="cz-ll-tabla"><thead><tr><th>Hoja</th><th>Se llenan</th><th>Ya estaban</th><th>Sin fecha</th></tr></thead><tbody>' +
        p.resumen.map(function (r) {
            var sinFecha = r.vacia + r.xsinfecha;
            return '<tr><th>' + esc(r.hoja) + (r.q ? ' · Q' + r.q : '') + '</th><td class="' + (r.nueva + r.completa ? 'bien' : '') + '">' + (r.nueva + r.completa) + '</td><td>' + r.excel + '</td><td' +
                (r.xsinfecha ? ' title="' + r.xsinfecha + ' con X pero sin fecha"' : '') + '>' + sinFecha + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<p class="sub">«Sin fecha»: no hay reporte, pre-ruta ni revisión con fecha. Quedan como están (no se inventa la fecha).</p>';
    // Por revisar
    var rev = [];
    p.choques.forEach(function (c) { rev.push(esc(donde(c.slot)) + ' · ' + esc(rotulo(c.slot)) + ': el Excel dice <b>' + esc(fechaCorta(c.excel)) + '</b> y lo ejecutado <b>' + esc(c.corte.dias.map(fechaCorta).join(', ')) + '</b>. Se dejó la del Excel.'); });
    p.repetidos.forEach(function (x) { rev.push(esc(x.codigo) + ' está en las filas ' + esc(x.filas.join(' y ')) + ' de ' + esc(x.hoja) + ': se usa la primera libre. Si va en la otra, muévalo.'); });
    p.sobran.forEach(function (c) { rev.push(esc(c.codigo) + (c.cuad ? ' (C' + esc(c.cuad) + ')' : '') + ' ejecutado el <b>' + esc(fechaCorta(c.fecha)) + '</b>: ya no tiene fila libre en Q1 ni Q2. No se escribió.'); });
    p.otraCuad.forEach(function (x) { rev.push(esc(donde(x.slot)) + ' · ' + esc(rotulo(x.slot)) + ' es de la C' + esc(x.slot.cuad) + ' y lo reportó la <b>C' + esc(x.corte.cuad) + '</b>. Si fue apoyo, anótelo en la observación.'); });
    p.variosDias.forEach(function (c) { rev.push(esc(c.codigo) + ' salió ejecutado varios días (' + esc(c.dias.map(fechaCorta).join(', ')) + '): quedó con el primero.'); });
    if (rev.length) html += '<details class="cz-plegable cz-ll-revisar"' + (p.choques.length + p.sobran.length + p.repetidos.length ? ' open' : '') + '><summary>⚠ Por revisar (' + rev.length + ')</summary><ul class="cz-ll-lista">' +
        rev.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul></details>';
    if (p.noEsta.length) html += '<details class="cz-plegable"><summary>No están en este Excel (' + p.noEsta.length + ')</summary><p class="sub">Salen ejecutados ese mes pero no aparecen en Q1, Q2, SIF_CC ni SIF_ESP.</p><ul class="cz-ll-lista">' +
        p.noEsta.map(function (c) { return '<li>' + esc(c.codigo) + ' · ' + esc(fechaCorta(c.fecha)) + (c.cuad ? ' · C' + esc(c.cuad) : '') + '</li>'; }).join('') + '</ul></details>';
    // Lo que se va a escribir, fila por fila
    var llenan = p.filas.filter(function (x) { return x.estado === 'nueva' || x.estado === 'completa'; });
    if (llenan.length) html += '<details class="cz-plegable"><summary>Lo que se llena (' + llenan.length + ')</summary><ul class="cz-ll-lista">' +
        llenan.map(function (x) {
            return '<li><span>' + esc(x.hoja) + (x.hoja.indexOf('SIF') === 0 ? ' Q' + x.q : '') + ' · fila ' + x.fila + '</span> ' + esc(rotulo(x)) +
                (x.cuadCorte ? ' · C' + esc(x.cuadCorte) : '') + ' → <b>' + (x.estado === 'nueva' ? 'X · ' : '') + esc(fechaCorta(x.fecha)) + '</b>' + (x.obs ? ' · ' + esc(x.obs) : '') + '</li>';
        }).join('') + '</ul></details>';
    $('ll-res').innerHTML = html;
    $('ll-estado').innerHTML = p.cambios.length ? '✓ Listo: ' + plural(nFilas, 'fila', 'filas') + ' para llenar. Revise y descargue.'
        : '<span class="cz-falta">No hay nada nuevo para llenar: todo lo ejecutado que se conoce ya está en el Excel.</span>';
}

async function leer(file, op) {
    if (!file) return;
    var t = ++turno;
    libro = null; plan = null;
    $('ll-res').innerHTML = '';
    $('ll-bajar').disabled = true;
    $('ll-elegir').disabled = true;
    $('ll-estado').textContent = 'Leyendo ' + file.name + '… (un libro grande tarda unos segundos)';
    try {
        var { default: ExcelJS } = await import('exceljs');
        var wb = new ExcelJS.Workbook();
        await wb.xlsx.load(await file.arrayBuffer());
        if (t !== turno) return;
        var hojas = {};
        wb.worksheets.forEach(function (ws) { hojas[ws.name] = filasHoja(ws); });
        var d = leerDestinos(hojas, file.name);
        if (!d.slots.length) throw new Error('no tiene las hojas Q1, Q2, SIF_CC ni SIF_ESP con sus columnas EJECUCIÓN y FECHA');
        if (!d.mes) throw new Error('no se supo de qué mes es: el nombre debe empezar por el año y el mes (2026_12_…)');
        $('ll-estado').textContent = 'Buscando lo ejecutado (reportes, pre-ruta y revisiones)…';
        var f = await fuentes(op, d);
        if (t !== turno) return;
        plan = planLlenado(d, ejecuciones(f, d.loteAMr));
        libro = wb; archivo = file.name;
        pintar(d, f);
        $('ll-bajar').disabled = !plan.cambios.length;
    } catch (e) {
        if (t !== turno) return;
        $('ll-estado').innerHTML = '<span class="cz-falta">No se pudo leer el Excel: ' + esc(textoError(e)) + '. Revise que sea el de programación del mes.</span>';
    } finally {
        if (t === turno) $('ll-elegir').disabled = false;
        $('ll-archivo').value = '';
    }
}

async function bajar() {
    if (!libro || !plan) return;
    var b = $('ll-bajar'), t = turno;
    b.disabled = true; b.textContent = 'Armando el Excel…';
    try {
        aplicar(libro, plan.cambios);
        var buf = await libro.xlsx.writeBuffer();
        if (t !== turno) return;
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
        a.download = nombreLleno(archivo);
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        toast('Excel descargado: ' + a.download);
    } catch (e) {
        toast('No se pudo armar el Excel: ' + e.message);
    } finally {
        if (t === turno) { b.disabled = false; b.textContent = '⬇️ Descargar el Excel lleno'; }
    }
}

// op: { supabase (o null sin conexión), reportes: async () → reportes del Cruce }
export function iniciarLlenar(op) {
    var dlg = $('dlg-llenar');
    $('cz-llenar').onclick = function () { limpiar(); dlg.showModal(); };
    $('ll-cerrar').onclick = function () { dlg.close(); };
    dlg.addEventListener('close', limpiar);
    dlg.addEventListener('click', function (ev) { if (ev.target === dlg) dlg.close(); });   // tocar afuera
    $('ll-elegir').onclick = function () { $('ll-archivo').click(); };
    $('ll-archivo').onchange = function () { leer(this.files && this.files[0], op); };
    $('ll-bajar').onclick = bajar;
}
