// 🔍 Auditar ZIP: la auditoría de zonas verdes del ZIP de fotos de una cuadrilla, desde Subsanaciones.
// El trabajo lo hace el motor del PC (portal de Aplicaciones, http://127.0.0.1:8770, API /api/zonas-verdes) con el plan
// de Claude Code: no se paga la API. Las reglas de la interventoría siguen en el motor; aquí solo se le pide y se muestra.
// Pasos y barra de avance: 1) subir el ZIP (o elegir uno que ya esté en el PC), 2) leer las fotos con Claude,
// 3) armar el reporte por microrruta. Los resultados se copian a Supabase (public.auditorias_zv, 0018) para verlos en el
// celular, donde no hay motor: allí la ventana muestra lo guardado.
import { esc } from './util.js';
import { porPartes } from '../delta.js';
import { crearSondeo } from './sondeo.js';
import { $, toast, confirmar } from './ui.js';

var API = '/api/zonas-verdes';
// En el portal (127.0.0.1:8770/microrutas/) el motor está en la misma dirección; publicada, se le habla al PC.
// localStorage 'auditoria_motor' cambia la dirección (pruebas en otro puerto)
function baseMotor() {
    try { var o = localStorage.getItem('auditoria_motor'); if (o) return o.replace(/\/$/, ''); } catch (e) {}
    return location.port === '8770' && /^(127\.0\.0\.1|localhost)$/.test(location.hostname) ? '' : 'http://127.0.0.1:8770';
}

var sb = null, usuario = null, base = '', conectado = false;
var quincenas = [], archivos = { zips: [], informes: [] }, estados = {}, novedades = [], sondeo = crearSondeo(), subida = null;
// motor: opciones por defecto y arranque (GET /motor; null si el motor abierto es de antes). reintento: buscar el motor cada 5 s
var motor = null, reintento = null, consolaAbierta = {}, consolaAbajo = {};

// ---------- Llamadas al motor ----------
async function pedir(ruta, opciones, espera) {
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, espera || 120000);
    try {
        var res = await fetch(base + API + ruta, Object.assign({ signal: ctl.signal }, opciones || {}));
        var datos = await res.json().catch(function () { return {}; });
        if (!res.ok) throw new Error(datos.detail || ('El motor respondió ' + res.status));
        return datos;
    } catch (e) {
        if (e.name === 'AbortError') throw new Error('El motor no respondió a tiempo.');
        throw e;
    } finally { clearTimeout(t); }
}
function json(metodo, datos) { return { method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos || {}) }; }

// Nombre del archivo de una ruta de Windows
function nombre(ruta) { return String(ruta || '').split(/[\\/]/).pop(); }
// Ruta pegada por el usuario → ruta limpia. «Copiar como ruta» del Explorador la trae con comillas; también se aceptan
// file:///C:/… y espacios o saltos de línea alrededor
export function limpiarRuta(texto) {
    var r = String(texto || '').trim().replace(/^["'“”]+|["'“”]+$/g, '').trim();
    if (/^file:\/\//i.test(r)) { try { r = decodeURIComponent(r.replace(/^file:\/+/i, '')).replace(/\//g, '\\'); } catch (e) { /* queda como vino */ } }
    return r;
}
// Fotos de una cuadrilla: un .zip o una carpeta (el motor lee las dos: «Archivo .zip o carpeta con las carpetas de microruta»).
// → 'zip', 'carpeta' o 'otro' (un archivo que no es ZIP: .xlsx, .pdf, una foto…). Una carpeta puede tener puntos en el nombre.
export function tipoRuta(ruta) {
    var n = nombre(String(ruta || '').replace(/[\\/]+$/, ''));
    if (!n || /^[A-Za-z]:$/.test(n)) return 'otro';
    if (/\.zip$/i.test(n)) return 'zip';
    return /\.(xlsx?|xlsm|csv|pdf|jpe?g|png|heic|webp|gif|mp4|mov|docx?|pptx?|rar|7z|tar|gz|txt|json|jsonl|kmz|kml)$/i.test(n) ? 'otro' : 'carpeta';
}
function icono(ruta) { return tipoRuta(ruta) === 'carpeta' ? '📁' : '📦'; }

// Período de un informe por su nombre: «INFORME_16_30_NOVIEMBRE_2026_CC.xlsx» → { q: 2, desde: 16, hasta: 30, mes: 11, anio: 2026,
// texto: 'días 16-30 de noviembre 2026' }; también «…_Q1_OCT_2026». null si el nombre no lo dice.
var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function mesDe(txt) {
    var t = String(txt || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    for (var i = 0; i < 12; i++) { if (t === MESES[i] || (t.length >= 3 && MESES[i].indexOf(t) === 0) || (i === 8 && t === 'setiembre')) return i + 1; }
    return 0;
}
export function periodoInforme(ruta) {
    var n = nombre(ruta).replace(/\.xlsx$/i, ''), m, r = null;
    if ((m = n.match(/(?:^|[_\s-])(\d{1,2})[_\s-]+(\d{1,2})[_\s-]+([A-Za-zÁÉÍÓÚáéíóú]{3,})[_\s-]*(\d{4})?/)) && mesDe(m[3])) {
        r = { desde: +m[1], hasta: +m[2], mes: mesDe(m[3]), anio: m[4] ? +m[4] : 0 };
        r.q = r.desde >= 14 ? 2 : 1;
    } else if ((m = n.match(/(?:^|[_\s-])Q([12])[_\s-]+([A-Za-zÁÉÍÓÚáéíóú]{3,})[_\s-]*(\d{4})?/i)) && mesDe(m[2])) {
        r = { q: +m[1], desde: 0, hasta: 0, mes: mesDe(m[2]), anio: m[3] ? +m[3] : 0 };
    }
    if (!r) return null;
    r.texto = (r.desde ? 'días ' + r.desde + '-' + r.hasta : 'quincena ' + r.q) + ' de ' + MESES[r.mes - 1] + (r.anio ? ' ' + r.anio : '');
    return r;
}
// Nombre que se propone al crear la quincena: «Q2 noviembre 2026» (vacío si el informe no dice su período)
export function nombreSugerido(ruta) {
    var p = periodoInforme(ruta);
    return p ? 'Q' + p.q + ' ' + MESES[p.mes - 1] + (p.anio ? ' ' + p.anio : '') : '';
}
// Aviso si el nombre de la quincena y su informe no son del mismo período («Q1 …» con el informe de los días 16-30)
export function choqueInforme(nombreQ, ruta) {
    var p = periodoInforme(ruta), n = String(nombreQ || '');
    if (!p) return '';
    var q = n.match(/\bQ\s?([12])\b/i), mes = 0;
    n.split(/[^A-Za-zÁÉÍÓÚáéíóú]+/).some(function (w) { return w.length >= 3 && (mes = mesDe(w)); });
    if (q && +q[1] !== p.q) return 'El nombre dice Q' + q[1] + ', pero el informe es de los ' + p.texto + ' (Q' + p.q + ').';
    if (mes && mes !== p.mes) return 'El nombre dice ' + MESES[mes - 1] + ', pero el informe es de ' + MESES[p.mes - 1] + '.';
    return '';
}
// Dónde deja cada cosa el motor (mismas reglas que el backend: zv/config.py, infra/ejecutor_proceso.py,
// infra/motor_auditoria.py y servicios/casos_uso.py). raiz = la carpeta de trabajo del motor (GET /archivos → raiz).
// → [{ que, ruta, nota }]
export function ubicaciones(raiz, q, carpetas) {
    raiz = String(raiz || '').replace(/[\\/]+$/, '');
    carpetas = carpetas || {};
    var sep = raiz.indexOf('/') !== -1 && raiz.indexOf('\\') === -1 ? '/' : '\\';
    var unir = function () { return Array.prototype.slice.call(arguments).join(sep); };
    var salidas = unir(raiz, 'salidas', 'aplicacion');
    var carpetaQ = q ? (String(q.nombre || '').replace(/[^\p{L}\p{N}_.-]+/gu, '_').replace(/^_+|_+$/g, '') || 'quincena_' + q.id) : '';
    var out = [];
    if (q) out.push({ que: 'Informe de lotes ejecutados de la quincena', ruta: q.informe, nota: 'El motor lo lee de ahí: no lo mueva ni le cambie el nombre mientras audita.' });
    (q && q.fuentes || []).forEach(function (f) {
        var base = String(f.ruta).replace(/[\\/]+$/, '').replace(/\.[^.\\/]+$/, ''), modelo = String(f.modelo || '').replace(/[^A-Za-z0-9_.-]+/g, '_');
        out.push({ que: 'ZIP ' + nombre(f.ruta), ruta: f.ruta, nota: '' });
        out.push({ que: 'Lo leído por Claude de ' + nombre(f.ruta) + ' (caché, al lado del ZIP)', ruta: base + '_claude_plan_' + modelo + '_cache.jsonl',
            nota: 'Con su _progreso.json y _indice_fotos.json. No la borre: es lo que evita volver a gastar el plan en fotos ya leídas.' });
        out.push({ que: 'Excel de las lecturas y el avance parcial de ' + nombre(f.ruta), ruta: unir(salidas, 'lecturas', 'fuente_' + f.id), nota: '' });
    });
    if (q) out.push({ que: 'Excel exportado de la quincena (📗 Exportar Excel)', ruta: unir(salidas, carpetaQ), nota: '' });
    out.push({ que: 'Revisiones (aprobada, descartada, corregida) y la lista de quincenas', ruta: unir(raiz, 'datos', 'zonasverdes.db'),
        nota: 'Historial del motor en este PC. «☁ Guardar para el celular» copia el reporte a Supabase (auditorias_zv) para verlo desde el celular.' });
    out.push({ que: 'ZIP subidos desde este equipo', ruta: carpetas.carpeta_fotos || unir(raiz, 'entradas', 'fotos'), nota: '' });
    out.push({ que: 'Informes subidos desde este equipo', ruta: carpetas.carpeta_informes || unir(raiz, 'entradas', 'informes'), nota: '' });
    return out;
}
// Archivos de un ZIP en el PC (mismos nombres que el motor: infra/ejecutor_proceso.py arma «--salida» y el script le pone
// «_parcial» al avance). descargar: true si se puede bajar con /descargar (solo lo que está en salidas\aplicacion)
// → [{ que, ruta, descargar }]
export function archivosZip(raiz, f) {
    raiz = String(raiz || '').replace(/[\\/]+$/, '');
    var sep = raiz.indexOf('/') !== -1 && raiz.indexOf('\\') === -1 ? '/' : '\\';
    var carpeta = [raiz, 'salidas', 'aplicacion', 'lecturas', 'fuente_' + f.id].join(sep);
    var base = nombre(f.ruta).replace(/\.[^.]+$/, ''), sinExt = String(f.ruta).replace(/[\\/]+$/, '').replace(/\.[^.\\/]+$/, '');
    var modelo = String(f.modelo || '').replace(/[^A-Za-z0-9_.-]+/g, '_');
    return [
        { que: 'Excel de la lectura (el reporte por microrruta)', ruta: carpeta + sep + base + '_zonas_verdes.xlsx', descargar: true },
        { que: 'Excel del avance parcial («📊 Ver avance»)', ruta: carpeta + sep + base + '_zonas_verdes_avance_parcial.xlsx', descargar: true },
        { que: 'Excel de la revisión de la operación («🦺», fotos de DURANTE)', ruta: carpeta + sep + base + '_operacion.xlsx', descargar: true },
        { que: 'Carpeta de las fotos con novedades de la operación (por microrruta, con NOVEDADES.txt)', ruta: carpeta + sep + base + '_operacion_novedades', descargar: false },
        { que: 'Carpeta de las lecturas de este ZIP', ruta: carpeta, descargar: false },
        { que: 'El ZIP de fotos', ruta: f.ruta, descargar: false },
        { que: 'Lo leído por Claude (caché, al lado del ZIP: no la borre)', ruta: sinExt + '_claude_plan_' + modelo + '_cache.jsonl', descargar: false }
    ];
}
function tamano(b) { return b >= 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' GB' : Math.max(1, Math.round(b / 1e6)) + ' MB'; }
function miles(n) { return Number(n || 0).toLocaleString('es-CO'); }

// ---------- Barra de avance ----------
// pct: 0 a 100, o null cuando aún no se sabe cuánto falta (barra en movimiento)
function barra(paso, texto, pct, tipo) {
    $('aud-avance').hidden = false;
    $('aud-paso').textContent = paso ? 'Paso ' + paso + ' de 3' : '';
    $('aud-avance-texto').textContent = texto;
    var b = $('aud-barra');
    b.classList.toggle('indefinida', pct == null);
    b.classList.toggle('error', tipo === 'error');
    b.classList.toggle('listo', tipo === 'listo');
    b.querySelector('span').style.width = (pct == null ? 35 : Math.max(0, Math.min(100, pct))) + '%';
    b.setAttribute('aria-valuenow', pct == null ? '' : Math.round(pct));
    $('aud-pct').textContent = pct == null || tipo === 'error' ? '' : Math.floor(pct) + ' %';
}

// ---------- Conexión ----------
async function conectar() {
    base = baseMotor();
    $('aud-motor').className = 'aud-motor';
    $('aud-motor').textContent = 'Buscando el motor de auditoría en este PC…';
    clearTimeout(reintento);
    try {
        archivos = await pedir('/archivos', null, 4000);
        conectado = true;
        motor = await pedir('/motor', null, 4000).catch(function () { return null; });
        $('aud-motor').classList.add('ok');
        pintarMotor();
    } catch (e) {
        conectado = false; motor = null;
        $('aud-motor').classList.add('sin');
        $('aud-motor').innerHTML = '<b>No se encontró el motor de auditoría en este PC.</b>' +
            '<ol class="aud-pasos"><li>Haga doble clic en <b>«Motor de auditoría»</b> en el escritorio (es <b>Motor_auditoria.bat</b>, en la carpeta ' +
            '<b>Documents del PC</b>, no la de OneDrive › Envarias › Revisar IA reporte › Aplicaciones). Se abre una ventana negra: <b>déjela abierta</b> mientras audita; al cerrarla, el motor se apaga.</li>' +
            '<li>Si Chrome pregunta si la página puede acceder a la red local o a este equipo, toque <b>Permitir</b>.</li>' +
            '<li>Si prefiere que arranque solo al prender el PC (sin ventana), ya conectado marque <b>«Arrancar solo al prender el PC»</b>.</li></ol>' +
            '<span class="aud-buscando">Se vuelve a buscar cada 5 segundos…</span> <button type="button" class="secundario pequeno" id="aud-reintentar">↻ Reintentar ya</button>' +
            '<div class="sub">Desde el celular no hay motor: allí se ven los resultados ya guardados.</div>';
        $('aud-reintentar').onclick = abrir;
        // Mientras la ventana siga abierta, se busca solo: apenas se abra el .bat, se conecta
        reintento = setTimeout(function () { if ($('dlg-auditoria').open && !conectado) abrir(); }, 5000);
    }
    $('aud-trabajo').hidden = !conectado;
    pintarOpciones();
}
// Franja verde del motor conectado: arranque con Windows y apagar
function pintarMotor() {
    var a = motor && motor.arranque;
    $('aud-motor').innerHTML = '<div>✓ <b>Motor de auditoría conectado.</b> Lee las fotos con el plan de Claude Code: no se paga la API. Puede leer otra cuadrilla mientras una ya está leyendo.' +
        ' <a href="' + esc((base || '') + '/zonas-verdes') + '" target="_blank" rel="noopener">Revisar a fondo en el portal ↗</a></div>' +
        (!motor ? '<div class="sub">⚠ Este motor es de antes: ciérrelo y vuelva a abrir <b>«Motor de auditoría»</b> del escritorio para tener el arranque automático, la consola y todas las opciones.</div>'
            : '<div class="aud-motor-fila">' +
            (a && a.disponible ? '<label class="aud-check aud-arranque"><input type="checkbox" id="aud-arranque"' + (a.activo ? ' checked' : '') + '> Arrancar solo al prender el PC <span class="sub">(' + (a.activo ? 'queda encendido sin ventana: se apaga con «⏻ Apagar el motor»' : 'si no, se prende con «Motor de auditoría» del escritorio y se apaga al cerrar su ventana') + ')</span></label>' : '') +
            '<button type="button" class="secundario pequeno" id="aud-apagar" title="Apagar el motor en este PC (no se pierde nada; se vuelve a abrir con el .bat o al prender el PC)">⏻ Apagar el motor</button></div>');
}
async function cambiarArranque(activo) {
    var c = $('aud-arranque'); c.disabled = true;
    try {
        motor.arranque = await pedir('/motor/arranque', json('PUT', { activo: activo }), 10000);
        toast(activo ? '✓ Listo: el motor arranca solo cada vez que prenda el PC (sin ventana).' : 'Ya no arranca solo: ábralo con «Motor de auditoría» del escritorio cuando lo necesite.');
    } catch (e) { toast('No se cambió el arranque: ' + e.message); }
    pintarMotor();
}
async function apagarMotor() {
    if (!await confirmar('¿Apagar el motor de auditoría en este PC?', 'No se pierde nada. Para volver a usarlo, abra «Motor de auditoría» del escritorio' + (motor && motor.arranque && motor.arranque.activo ? ' o reinicie el PC.' : '.'), 'Apagar')) return;
    try {
        await pedir('/motor/apagar', json('POST', { confirmar: true }), 10000);
        toast('Motor apagado.');
        setTimeout(abrir, 1500);
    } catch (e) { toast(e.message); }
}

// ---------- Opciones del motor (se recuerdan en el equipo; la cuadrilla no, es de cada ZIP) ----------
// De siempre: lo que ya corre C2. No se toman el 6 y el 8 que responde el motor prendido: esos quedan en su memoria hasta reiniciarlo.
var DEF_PARALELO = 10, DEF_LOTE = 10;
var OPCIONES = 'auditoria_opciones';
function opcionesGuardadas() { try { return JSON.parse(localStorage.getItem(OPCIONES)) || {}; } catch (e) { return {}; } }
function pintarOpciones() {
    var m = motor || { modelos: ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'], modelo_lectura: 'claude-haiku-5-5', modelo_metro: 'claude-sonnet-5-5', paralelo: DEF_PARALELO, lote: DEF_LOTE };
    m.modelo_operacion = m.modelo_operacion || m.modelo_metro || 'claude-sonnet-5-5';
    var g = opcionesGuardadas();
    var lista = function (actual, defecto) {
        var ms = m.modelos.indexOf(actual) === -1 && actual ? m.modelos.concat([actual]) : m.modelos;
        return ms.map(function (x) { return '<option value="' + esc(x) + '"' + (x === (actual || defecto) ? ' selected' : '') + '>' + esc(x.replace(/^claude-/, '')) + (x === defecto ? ' ★' : '') + '</option>'; }).join('');
    };
    $('aud-op-modelo').innerHTML = lista(g.modelo, m.modelo_lectura);
    $('aud-op-metro').innerHTML = lista(g.modelo_metro, m.modelo_metro);
    $('aud-op-operacion').innerHTML = lista(g.modelo_operacion, m.modelo_operacion);
    $('aud-op-op-maximo').value = g.maximo_operacion || '';
    $('aud-op-prueba').value = g.prueba || 20;
    $('aud-op-paralelo').value = g.paralelo || DEF_PARALELO;
    $('aud-op-lote').value = g.lote || DEF_LOTE;
    $('aud-op-maximo').value = g.maximo || '';
    $('aud-op-enderezar').checked = !!g.sin_enderezar;
    $('aud-op-adelanto').checked = false;
    $('aud-op-programacion').value = g.programacion || '';
    sincronizarAdelanto();
    $('aud-op-viejo').hidden = !conectado || !!motor;
    resumenOpciones();
}
function leerOpciones() {
    var n = function (id) { var v = parseInt($(id).value, 10); return isNaN(v) ? null : v; };
    return { prueba: n('aud-op-prueba') || 20, modelo: $('aud-op-modelo').value, paralelo: n('aud-op-paralelo'), lote: n('aud-op-lote'),
        cuadrilla: n('aud-op-cuadrilla'), sin_enderezar: $('aud-op-enderezar').checked, modelo_metro: $('aud-op-metro').value, maximo: n('aud-op-maximo'),
        modelo_operacion: $('aud-op-operacion').value, maximo_operacion: n('aud-op-op-maximo'),
        adelanto: $('aud-op-adelanto').checked, programacion: ($('aud-op-programacion').value || '').trim() };
}
function guardarOpciones() {
    var o = leerOpciones(), m = motor || {};
    var g = { prueba: o.prueba !== 20 ? o.prueba : null, modelo: o.modelo !== m.modelo_lectura ? o.modelo : null, paralelo: o.paralelo !== DEF_PARALELO ? o.paralelo : null,
        lote: o.lote !== DEF_LOTE ? o.lote : null, sin_enderezar: o.sin_enderezar || null, modelo_metro: o.modelo_metro !== m.modelo_metro ? o.modelo_metro : null, maximo: o.maximo,
        modelo_operacion: o.modelo_operacion !== (m.modelo_operacion || m.modelo_metro) ? o.modelo_operacion : null, maximo_operacion: o.maximo_operacion,
        programacion: o.programacion || null };
    Object.keys(g).forEach(function (k) { if (g[k] == null) delete g[k]; });
    try { localStorage.setItem(OPCIONES, JSON.stringify(g)); } catch (e) {}
    resumenOpciones();
    pintarQuincena();
}
// Lo que está distinto de lo de siempre, al lado del título (para no olvidarlo)
function resumenOpciones() {
    var o = leerOpciones(), m = motor || {}, d = [];
    if (o.modelo && m.modelo_lectura && o.modelo !== m.modelo_lectura) d.push(o.modelo.replace(/^claude-/, ''));
    if (o.paralelo && o.paralelo !== DEF_PARALELO) d.push(o.paralelo + ' al tiempo');
    if (o.lote && o.lote !== DEF_LOTE) d.push(o.lote + ' por lote');
    if (o.cuadrilla) d.push('cuadrilla ' + o.cuadrilla);
    if (o.sin_enderezar) d.push('sin enderezar');
    if (o.adelanto) d.push('adelanto');
    $('aud-op-resumen').textContent = d.length ? '· ' + d.join(' · ') : '· las de siempre';
}
function sincronizarAdelanto() {
    var caja = $('aud-op-adelanto-ruta');
    if (caja) caja.hidden = !$('aud-op-adelanto').checked;
}
// Lo que se le manda al motor según el botón
function opcionesPara(tipo, prueba) { return opcionesDe(tipo, prueba, leerOpciones()); }
// o: las opciones del motor elegidas (leerOpciones) → lo que va en el POST de /revision
export function opcionesDe(tipo, prueba, o) {
    var r = { tipo: tipo, modelo: o.modelo, paralelo: o.paralelo, lote: o.lote, cuadrilla: o.cuadrilla, sin_enderezar: o.sin_enderezar };
    if (tipo === 'lectura' && prueba) r.prueba = o.prueba;
    if (tipo === 'metro') { r.modelo_metro = o.modelo_metro; r.maximo = o.maximo; }
    // Revisión de la operación (fotos de DURANTE): script aparte; usa su modelo, su máximo y, si es prueba, las fotos de prueba
    if (tipo === 'operacion') {
        r = { tipo: tipo, modelo_operacion: o.modelo_operacion, paralelo: o.paralelo, sin_enderezar: o.sin_enderezar, maximo: o.maximo_operacion };
        if (prueba) { r.prueba = o.prueba; r.maximo = null; }
    }
    if (o.adelanto && tipo !== 'operacion' && tipo !== 'metro') {
        r.adelanto = true;
        if (o.programacion) r.programacion = o.programacion;
    }
    return r;
}
function consultaAdelanto() {
    var o = leerOpciones();
    if (!o.adelanto) return '';
    var q = '?adelanto=true';
    if (o.programacion) q += '&programacion=' + encodeURIComponent(o.programacion);
    return q;
}

// ---------- 1. Quincena ----------
async function cargarQuincenas(elegir) {
    quincenas = await pedir('/quincenas');
    var sel = $('aud-quincena'), antes = elegir != null ? String(elegir) : sel.value;
    sel.innerHTML = quincenas.length ? quincenas.map(function (q) {
        // «Q1 noviembre 2026 · días 1-15 de noviembre 2026 · 3 fotos»: se ve de una cuál es cuál
        var p = periodoInforme(q.informe), n = q.fuentes.length;
        return '<option value="' + q.id + '">' + esc(q.nombre) + (p ? ' · ' + esc(p.texto) : '') + ' · ' + (n ? n + (n === 1 ? ' ZIP o carpeta' : ' ZIP o carpetas') : 'sin fotos') +
            (choqueInforme(q.nombre, q.informe) ? ' ⚠' : '') + '</option>';
    }).join('') : '<option value="">Aún no hay quincenas: cree una</option>';
    if (antes && quincenas.some(function (q) { return String(q.id) === antes; })) sel.value = antes;
    else {
        try { var g = localStorage.getItem('auditoria_quincena'); if (g && quincenas.some(function (q) { return String(q.id) === g; })) sel.value = g; } catch (e) {}
    }
    // Sin quincenas: el formulario de la nueva abre solo
    if (!quincenas.length && $('aud-nueva').hidden) abrirNueva();
    pintarTablaQ();
    pintarQuincena();
}
// ---------- Vista 1 · Quincenas (CRUD) ----------
var vista = 'lista';
// ¿Se puede eliminar? Borrar una quincena en el motor borra sus revisiones (aprobada, descartada, corregida): solo sin
// revisiones. Con un motor viejo (sin «revisiones» en la lista) solo si no tiene fotos. Nunca mientras lee.
// -> { si, por } (por = por qué no, en palabras)
export function puedeBorrar(q, leyendo) {
    if (!q) return { si: false, por: '' };
    if (leyendo) return { si: false, por: 'Está leyendo fotos: deténgala primero.' };
    if (q.revisiones > 0) return { si: false, por: 'Tiene ' + q.revisiones + (q.revisiones === 1 ? ' revisión' : ' revisiones') + ' (aprobada, descartada o corregida): eliminarla las borraría.' };
    if (q.revisiones == null && (q.fuentes || []).length) return { si: false, por: 'Reinicie el motor para saber si tiene revisiones (o quite primero sus fotos).' };
    return { si: true, por: '' };
}
function leyendoEn(q) { return (q.fuentes || []).some(function (f) { return (estados[f.id] || {}).estado === 'CORRIENDO'; }); }
function pintarTablaQ() {
    var ultima = ''; try { ultima = localStorage.getItem('auditoria_quincena') || ''; } catch (e) {}
    $('aud-tabla-q').innerHTML = quincenas.length ? '<div class="aud-crud-cab" aria-hidden="true"><span>Quincena</span><span>Período del informe</span><span>Fotos</span><span>Revisiones</span><span></span></div>' +
        quincenas.map(function (q) {
            var p = periodoInforme(q.informe), n = q.fuentes.length, choque = choqueInforme(q.nombre, q.informe), b = puedeBorrar(q, leyendoEn(q));
            var fotos = n ? q.fuentes.map(function (x) { return icono(x.ruta) + ' ' + esc(x.nombre.replace(/\.zip$/i, '')); }).join(', ') : '<span class="sub">sin fotos</span>';
            return '<div class="aud-crud-fila' + (String(q.id) === ultima ? ' ultima' : '') + '" data-q="' + q.id + '">' +
                '<span class="aud-crud-nombre"><b>' + esc(q.nombre) + '</b>' + (String(q.id) === ultima ? ' <span class="aud-crud-tag">la última que abrió</span>' : '') +
                    (choque ? '<span class="aud-crud-choque" title="' + esc(choque) + '">⚠ ' + esc(choque) + '</span>' : '') + '</span>' +
                '<span data-et="Período">' + (p ? esc(p.texto) : '<span class="sub">' + esc(nombre(q.informe)) + '</span>') + '</span>' +
                '<span data-et="Fotos">' + fotos + '</span>' +
                '<span data-et="Revisiones">' + (q.revisiones == null ? '<span class="sub">—</span>' : q.revisiones) + '</span>' +
                '<span class="aud-crud-acc"><button type="button" class="primario pequeno" data-q-abrir>Abrir</button>' +
                    '<button type="button" class="secundario pequeno" data-q-editar>✏️ Editar</button>' +
                    (b.si ? '<button type="button" class="peligro-suave pequeno" data-q-borrar>🗑 Eliminar</button>'
                        : '<button type="button" class="secundario pequeno" disabled title="' + esc(b.por) + '">🗑 Eliminar</button>') + '</span></div>';
        }).join('') : '<p class="aud-vacia">Aún no hay quincenas. Toque «+ Nueva quincena» y elija el informe de lotes ejecutados.</p>';
}
// Cambiar de quincena: lo de la anterior (formularios, reporte, barra) se limpia
function elegirQuincena(id) {
    $('aud-quincena').value = String(id);
    $('aud-cambio').hidden = true; $('aud-c-ruta').value = ''; errorForm('aud-c-error', ''); errorForm('aud-z-error', ''); cerrarNueva();
    novedades = []; pintarResultados([], ''); $('aud-res-acciones').hidden = true; $('aud-avance').hidden = true;
    $('aud-agregar-caja').hidden = true; $('aud-btn-agregar').setAttribute('aria-expanded', 'false');
}
function irDetalle(id, editar) {
    elegirQuincena(id);
    vista = 'detalle';
    $('aud-vista-lista').hidden = true; $('aud-vista-detalle').hidden = false;
    pintarQuincena();
    var q = quincena();
    // Sin fotos todavía: el recuadro para agregarlas ya abierto
    if (q && !q.fuentes.length) { $('aud-agregar-caja').hidden = false; $('aud-btn-agregar').setAttribute('aria-expanded', 'true'); }
    if (editar) abrirCambio();
    $('dlg-auditoria').querySelector('.cuerpo').scrollTop = 0;
    seguir();
}
function irLista() {
    sondeo.parar();
    vista = 'lista';
    cerrarCambio();
    $('aud-vista-detalle').hidden = true; $('aud-vista-lista').hidden = false;
    pintarTablaQ();
    $('dlg-auditoria').querySelector('.cuerpo').scrollTop = 0;
}
async function borrarQuincena(id) {
    var q = quincenas.find(function (x) { return x.id === id; });
    if (!q || !puedeBorrar(q, leyendoEn(q)).si) return;
    var ok = await confirmar('Eliminar «' + q.nombre + '»', 'Se quita de la lista de quincenas' + (q.fuentes.length ? ' con sus ' + q.fuentes.length + ' fuentes de fotos' : '') +
        '. No se borra nada del PC: el informe, los ZIP, las carpetas y lo ya leído por Claude quedan donde están.', '🗑 Eliminar');
    if (!ok) return;
    try {
        await pedir('/quincenas/' + id, { method: 'DELETE' });
        [ABIERTO, COLA].forEach(function (k) { var m = leerMapa(k); delete m[id]; guardarMapa(k, m); });
        if ($('aud-quincena').value === String(id)) $('aud-quincena').value = '';
        await cargarQuincenas();
        toast('✓ Quincena «' + q.nombre + '» eliminada.');
    } catch (e) { toast('No se eliminó: ' + e.message); }
}
// Quitar unas fotos de la quincena (no se borran del PC). Las revisiones hechas sobre ellas dejan de verse
async function quitarFuente(fid) {
    var q = quincena(), f = q && q.fuentes.find(function (x) { return x.id === fid; });
    if (!f) return;
    if ((estados[fid] || {}).estado === 'CORRIENDO') return toast('Está leyendo: deténgalo primero.');
    var ok = await confirmar('Quitar ' + f.nombre, 'Sale de «' + q.nombre + '». No se borra nada del PC: el ZIP o la carpeta y lo ya leído quedan donde están (si lo vuelve a agregar, no se paga de nuevo). Las revisiones que haya hecho sobre estas fotos dejan de verse en el reporte.', 'Quitar');
    if (!ok) return;
    try {
        await pedir('/fuentes/' + fid, { method: 'DELETE' });
        delete estados[fid];
        ponerCola(q, colaDe(q).filter(function (x) { return x !== fid; }));
        await cargarQuincenas(q.id);
        toast('✓ ' + f.nombre + ' quitado de la quincena.');
    } catch (e) { toast('No se quitó: ' + e.message); }
}
function quincena() { var id = +$('aud-quincena').value; return quincenas.find(function (q) { return q.id === id; }) || null; }

// Informes de la carpeta, el más reciente primero (el de la quincena nueva suele ser el último que llegó)
function informesOrdenados() {
    var clave = function (r) { var p = periodoInforme(r); return p ? (p.anio || 0) * 10000 + p.mes * 100 + (p.desde || p.q * 15) : 0; };
    return archivos.informes.slice().sort(function (a, b) { return clave(b) - clave(a); });
}
function etiquetaInforme(r) { var p = periodoInforme(r); return nombre(r) + (p ? ' (' + p.texto + ')' : ''); }
// Informes que ya usa otra quincena: se marcan para no crear dos con el mismo
function quincenaDeInforme(r) { return quincenas.filter(function (q) { return String(q.informe).toLowerCase() === String(r).toLowerCase(); })[0]; }
function pintarInformes() {
    var lista = informesOrdenados();
    $('aud-informe').innerHTML = lista.length ? lista.map(function (r) {
        var ya = quincenaDeInforme(r);
        return '<option value="' + esc(r) + '">' + esc(etiquetaInforme(r)) + (ya ? ' · ya lo usa «' + esc(ya.nombre) + '»' : '') + '</option>';
    }).join('') : '<option value="">No hay informes en la carpeta: súbalo o pegue su ruta</option>';
    // Queda elegido el más reciente (el primero); si otra quincena ya lo usa, la lista lo dice
    sugerirNombre();
}
// El nombre se llena solo con el período del informe elegido, mientras no lo haya escrito a mano
var nombreAMano = false;
function sugerirNombre() {
    if (nombreAMano) return;
    var r = limpiarRuta($('aud-ruta-informe').value) || $('aud-informe').value;
    $('aud-nombre').value = nombreSugerido(r);
}
function errorForm(id, txt) { var p = $(id); p.textContent = txt || ''; p.hidden = !txt; }
function abrirNueva() {
    cerrarCambio();
    nombreAMano = false;
    $('aud-ruta-informe').value = ''; $('aud-otra-n').open = false; errorForm('aud-n-error', '');
    pintarInformes();
    $('aud-nueva').hidden = false;
    $('aud-btn-nueva').hidden = true;
    $('aud-informe').focus();
}
function cerrarNueva() {
    $('aud-nueva').hidden = true; $('aud-btn-nueva').hidden = false;
    $('aud-nombre').value = ''; $('aud-ruta-informe').value = ''; errorForm('aud-n-error', '');
}
// Quincena elegida: «Está trabajando en …», su informe y su período, con aviso si no cuadran
function pintarInformeQuincena() {
    var q = quincena();
    $('aud-q-informe').hidden = !q;
    if (!q) { $('aud-cambio').hidden = true; return; }
    var p = periodoInforme(q.informe), choque = choqueInforme(q.nombre, q.informe);
    $('aud-q-informe').innerHTML = '<div class="aud-q-actual"><b>' + esc(q.nombre) + '</b>' + (p ? ' <span class="aud-q-periodo">' + esc(p.texto) + '</span>' : '') + '</div>' +
        '<span>📄 Informe: <b>' + esc(nombre(q.informe)) + '</b></span>' +
        '<button type="button" class="secundario pequeno" id="aud-btn-cambiar"' + ($('aud-cambio').hidden ? '' : ' hidden') + '>✏️ Editar</button>' +
        '<span class="sub aud-ruta-txt">' + esc(q.informe) + '</span>' +
        (choque ? '<div class="aud-q-choque" role="alert">⚠ <b>Revise:</b> ' + esc(choque) + ' Si se equivocó de informe, toque «✏️ Editar»; si es otra quincena, créela desde «‹ Quincenas» con «+ Nueva quincena».</div>' : '');
}
function abrirCambio() {
    var q = quincena();
    if (!q) return;
    if (!$('aud-nueva').hidden) cerrarNueva();
    var lista = informesOrdenados();
    if (q.informe && !lista.some(function (r) { return r.toLowerCase() === q.informe.toLowerCase(); })) lista.unshift(q.informe);
    $('aud-c-informe').innerHTML = lista.map(function (r) {
        var ya = r !== q.informe && quincenaDeInforme(r);
        return '<option value="' + esc(r) + '"' + (r === q.informe ? ' selected' : '') + '>' + esc(etiquetaInforme(r)) + (r === q.informe ? ' · el de ahora' : ya ? ' · ya lo usa «' + esc(ya.nombre) + '»' : '') + '</option>';
    }).join('') || '<option value="">No hay informes en la carpeta: pegue la ruta o súbalo</option>';
    $('aud-c-tit').innerHTML = '✏️ Editar <b>' + esc(q.nombre) + '</b> <span class="sub">(si cambia el informe, las fotos ya leídas se conservan: solo cambia el cruce)</span>';
    $('aud-c-nombre').value = q.nombre;
    $('aud-c-ruta').value = ''; $('aud-otra-c').open = false; errorForm('aud-c-error', '');
    $('aud-cambio').hidden = false;
    pintarInformeQuincena();
    $('aud-c-nombre').focus();
}
function cerrarCambio() { $('aud-cambio').hidden = true; $('aud-c-ruta').value = ''; errorForm('aud-c-error', ''); pintarInformeQuincena(); }
async function guardarInforme() {
    var q = quincena();
    if (!q) return;
    var ruta = limpiarRuta($('aud-c-ruta').value) || $('aud-c-informe').value, nom = $('aud-c-nombre').value.trim();
    errorForm('aud-c-error', '');
    if (!nom) { $('aud-c-nombre').focus(); return errorForm('aud-c-error', 'Escriba el nombre de la quincena (p. ej. «Q2 noviembre 2026»).'); }
    if (!ruta) return errorForm('aud-c-error', 'Elija el informe de la lista (o pegue su ruta en «¿El informe está en otra carpeta?»).');
    if (!/\.xlsx$/i.test(ruta)) { $('aud-otra-c').open = true; return errorForm('aud-c-error', 'Lo escrito en «Ruta del informe» (' + nombre(ruta) + ') no es un Excel .xlsx. Bórrelo para usar el de la lista, o pegue la ruta completa del archivo.'); }
    var otroInforme = ruta.toLowerCase() !== String(q.informe).toLowerCase();
    if (!otroInforme && nom === q.nombre) { cerrarCambio(); return toast('No había cambios.'); }
    if (otroInforme && q.fuentes.some(function (f) { return (estados[f.id] || {}).estado === 'CORRIENDO'; }))
        return errorForm('aud-c-error', 'Hay una lectura corriendo con el informe de ahora: deténgala (⏸) o espere a que termine, y cámbielo después.');
    var b = $('aud-c-guardar'); b.disabled = true; b.textContent = 'Guardando…';
    try {
        await pedir('/quincenas/' + q.id, json('PUT', { nombre: nom, informe: ruta }));
        // El reporte de antes era con el otro informe: se borra de la pantalla
        if (otroInforme) { novedades = []; pintarResultados([], ''); $('aud-res-acciones').hidden = true; $('aud-archivos').innerHTML = ''; }
        cerrarCambio();
        await cargarQuincenas(q.id);
        toast(otroInforme ? '✓ Guardado. La quincena usa ahora ' + nombre(ruta) + '; las fotos ya leídas siguen: toque «📋 Ver el reporte» para cruzarlas con este informe.' : '✓ Nombre guardado.');
    } catch (e) {
        errorForm('aud-c-error', /No existe/.test(e.message) ? 'No se encontró ese archivo en el PC: revise la ruta (' + ruta + ').' : 'No se guardó: ' + e.message);
    } finally { b.disabled = false; b.textContent = 'Guardar cambios'; }
}
function pintarDonde() {
    var q = quincena();
    $('aud-donde-lista').innerHTML = ubicaciones(archivos.raiz, q, archivos).map(function (u) {
        return '<div class="aud-donde-item"><b>' + esc(u.que) + '</b><code>' + esc(u.ruta) + '</code>' + (u.nota ? '<span class="sub">' + esc(u.nota) + '</span>' : '') + '</div>';
    }).join('') + '<div class="aud-fila"><button type="button" class="secundario pequeno" id="aud-donde-copiar">📋 Copiar las rutas</button></div>';
}
async function agregarRutaZip() {
    // Sin la barra del final («C:\…\C2\»): el motor y el servidor sacan el nombre de la carpeta de la última parte
    var ruta = limpiarRuta($('aud-zip-ruta').value).replace(/(.)[\\/]+$/, '$1'), tipo = tipoRuta(ruta);
    errorForm('aud-z-error', '');
    if (!ruta) { $('aud-zip-ruta').focus(); return errorForm('aud-z-error', 'Pegue la ruta del ZIP o de la carpeta de fotos (en el Explorador: clic derecho → «Copiar como ruta»).'); }
    if (tipo === 'otro') return errorForm('aud-z-error', 'Debe ser un archivo .zip o una carpeta con las fotos (revise la ruta: ' + nombre(ruta) + ').');
    if (quincena() && quincena().fuentes.some(function (f) { return f.ruta.replace(/[\\/]+$/, '').toLowerCase() === ruta.toLowerCase(); }))
        return errorForm('aud-z-error', tipo === 'carpeta' ? 'Esa carpeta ya está en la quincena.' : 'Ese ZIP ya está en la quincena.');
    var b = $('aud-agregar-ruta'); b.disabled = true;
    try {
        await agregarFuente(ruta);
        $('aud-zip-ruta').value = '';
        $('aud-agregar-caja').hidden = true; $('aud-btn-agregar').setAttribute('aria-expanded', 'false');
        toast(tipo === 'carpeta' ? '✓ Carpeta agregada. Se lee donde está; su caché de lectura queda al lado de la carpeta (no dentro), con el mismo nombre.'
            : '✓ ZIP agregado. Su caché de lectura queda al lado del ZIP, en esa misma carpeta.');
    } catch (e) {
        errorForm('aud-z-error', /No existe/.test(e.message) ? 'No se encontró ' + (tipo === 'carpeta' ? 'esa carpeta' : 'ese ZIP') + ' en el PC: revise la ruta (' + ruta + ').' : 'No se agregó: ' + e.message);
    } finally { b.disabled = false; }
}
async function crearQuincena() {
    var nom = $('aud-nombre').value.trim(), inf = limpiarRuta($('aud-ruta-informe').value) || $('aud-informe').value;
    errorForm('aud-n-error', '');
    if (!inf) return errorForm('aud-n-error', 'Primero elija el informe de lotes ejecutados (o súbalo con «📤 Subir informe»).');
    if (!/\.xlsx$/i.test(inf)) { $('aud-otra-n').open = true; return errorForm('aud-n-error', 'Lo escrito en «Ruta del informe» (' + nombre(inf) + ') no es un Excel .xlsx. Bórrelo para usar el de la lista, o pegue la ruta completa del archivo.'); }
    if (!nom) { $('aud-nombre').focus(); return errorForm('aud-n-error', 'Escriba el nombre de la quincena (p. ej. «Q2 noviembre 2026»).'); }
    var b = $('aud-crear'); b.disabled = true; b.textContent = 'Creando…';
    try {
        var q = await pedir('/quincenas', json('POST', { nombre: nom, informe: inf }));
        cerrarNueva();
        await cargarQuincenas(q.id);
        irDetalle(q.id);
        toast('✓ Quincena «' + (q.nombre || nom) + '» creada. Ahora agregue sus fotos (ZIP o carpeta).');
    } catch (e) { errorForm('aud-n-error', /No existe/.test(e.message) ? 'No se encontró ese informe en el PC: revise la ruta (' + inf + ').' : 'No se creó la quincena: ' + e.message); }
    b.disabled = false; b.textContent = 'Crear quincena';
}

// ---------- 2. ZIP de fotos ----------
// ZIP abierto (el del detalle) y una fila vieja, por quincena; se recuerdan en el equipo.
// Varias cuadrillas pueden leer a la vez: el portal lanza un proceso por ZIP. La fila solo sigue
// si ya había algo encolado y no queda ninguna leyendo.
var ABIERTO = 'auditoria_zip_abierto', COLA = 'auditoria_cola';
function leerMapa(k) { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } }
function guardarMapa(k, m) { try { localStorage.setItem(k, JSON.stringify(m)); } catch (e) { /* solo es la preferencia */ } }
function zipAbierto(q) {
    var ids = q.fuentes.map(function (f) { return f.id; }), guardado = leerMapa(ABIERTO)[q.id];
    var corriendo = q.fuentes.filter(function (f) { return (estados[f.id] || {}).estado === 'CORRIENDO'; })[0];
    if (ids.indexOf(guardado) !== -1) return guardado;
    return corriendo ? corriendo.id : ids[0];
}
function abrirZip(fid) { var q = quincena(), m = leerMapa(ABIERTO); m[q.id] = fid; guardarMapa(ABIERTO, m); consolaAbajo[fid] = true; pintarQuincena(); }
function colaDe(q) {
    var ids = q.fuentes.map(function (f) { return f.id; });
    return (leerMapa(COLA)[q.id] || []).filter(function (id) { return ids.indexOf(id) !== -1; });
}
function ponerCola(q, lista) { var m = leerMapa(COLA); m[q.id] = lista; guardarMapa(COLA, m); }
// Archivos del ZIP abierto en el PC, con «⬇» si el Excel ya existe (se pregunta al motor sin bajarlo)
var existen = {};
async function revisarArchivos(f) {
    if (!f || !conectado) return;
    var pendientes = archivosZip(archivos.raiz, f).filter(function (a) { return a.descargar && existen[a.ruta] === undefined; });
    if (!pendientes.length) return;
    await Promise.all(pendientes.map(async function (a) {
        existen[a.ruta] = null;   // preguntando
        // El motor no responde HEAD: se pide el archivo y se corta apenas llega la respuesta (no se baja entero)
        var ctl = new AbortController();
        try { var r = await fetch(base + API + '/descargar?ruta=' + encodeURIComponent(a.ruta), { signal: ctl.signal }); existen[a.ruta] = r.ok; ctl.abort(); } catch (e) { existen[a.ruta] = false; }
    }));
    var caja = $('aud-fuentes').querySelector('[data-archivos="' + f.id + '"]');
    if (caja) caja.outerHTML = archivosHtml(f);
}
function olvidarArchivos(f) { archivosZip(archivos.raiz, f).forEach(function (a) { delete existen[a.ruta]; }); }
function archivosHtml(f) {
    var lista = archivosZip(archivos.raiz, f);
    return '<details class="aud-archivos-zip" data-archivos="' + f.id + '"' + (archivosAbiertos[f.id] ? ' open' : '') + '><summary>📁 Archivos de este ZIP en el PC <span class="sub">· dónde quedaron los Excel</span></summary>' +
        lista.map(function (a) {
            var hay = existen[a.ruta];
            return '<div class="aud-archivo"><span class="et">' + esc(a.que) + (a.descargar ? (hay ? ' <span class="aud-hay">✓ existe</span>' : hay === false ? ' <span class="sub">(todavía no existe)</span>' : '') : '') + '</span>' +
                '<code>' + esc(a.ruta) + '</code><span class="aud-archivo-acc"><button type="button" class="secundario pequeno" data-copiar-ruta="' + esc(a.ruta) + '">📋 Copiar</button>' +
                (a.descargar && hay ? '<a class="boton secundario pequeno" href="' + esc(base + API + '/descargar?ruta=' + encodeURIComponent(a.ruta)) + '" download>⬇ Descargar</a>' : '') + '</span></div>';
        }).join('') + '<p class="sub">La carpeta no se puede abrir desde el navegador: copie la ruta y péguela en la barra del Explorador de Windows.</p></details>';
}
var archivosAbiertos = {}, masAbierto = {};
// Qué hacer ahora con un ZIP, en palabras, según su estado (e = estado del motor; prueba = fotos de prueba)
// → { txt, primero: 'prueba' | 'lectura' | '' } (primero = el botón que va resaltado)
export function pasoSiguiente(e, prueba) {
    e = e || {};
    var deTipo = e.tipo || 'lectura', fuePrueba = /--prueba\b/.test(String(e.comando || ''));
    if (e.estado === 'CORRIENDO') return { txt: '', primero: '' };
    if (e.estado === 'ERROR') return { txt: 'Algo falló: abra «Consola del motor» abajo para ver qué pasó y vuelva a intentar.', primero: 'lectura' };
    if (e.estado === 'LIMITE') return { txt: 'Se acabó el límite del plan de Claude. Más tarde toque «▶ Seguir leyendo»: sigue donde iba sin volver a pagar las fotos ya leídas.', primero: 'lectura' };
    if (e.estado === 'DETENIDA') return { txt: 'Detenido. Toque «▶ Seguir leyendo»: sigue donde iba sin volver a pagar las fotos ya leídas.', primero: 'lectura' };
    if (e.estado === 'TERMINADA' && deTipo === 'lectura' && fuePrueba) return { txt: '✓ Prueba lista. Si se ve bien, toque «▶ Leer todas» para leer el resto.', primero: 'lectura' };
    if (e.estado === 'TERMINADA' && deTipo === 'lectura') return { txt: '✓ Fotos leídas. Siga al paso 2 (abajo) y toque «📋 Ver el reporte».', primero: 'lectura' };
    if (e.estado === 'TERMINADA') return { txt: 'Listo. Para el reporte, siga al paso 2 (abajo) y toque «📋 Ver el reporte».', primero: 'lectura' };
    return { txt: 'Empiece con «🧪 Probar con ' + (prueba || 20) + ' fotos» (tarda unos minutos) para ver que todo va bien; luego «▶ Leer todas».', primero: 'prueba' };
}
var ESTADO ={ SIN_INICIAR: 'Sin leer', CORRIENDO: 'Leyendo…', TERMINADA: '✓ Leído', DETENIDA: '⏸ Detenido', LIMITE: '⏳ Límite del plan', ERROR: '⚠ Error' };
function pintarQuincena() {
    var q = quincena();
    try { if (q) localStorage.setItem('auditoria_quincena', q.id); } catch (e) {}
    $('aud-paso-zip').hidden = !q;
    $('aud-paso-res').hidden = !q;
    pintarInformeQuincena();
    if (!q) return;
    pintarDonde();
    var usados = q.fuentes.map(function (f) { return f.ruta.toLowerCase(); });
    var libres = archivos.zips.filter(function (z) { return usados.indexOf(z.toLowerCase()) === -1; });
    $('aud-zip-lista').innerHTML = libres.length ? libres.map(function (z) { return '<option value="' + esc(z) + '">' + esc(nombre(z)) + '</option>'; }).join('')
        : '<option value="">Ningún otro ZIP en la carpeta de fotos</option>';
    $('aud-agregar').disabled = !libres.length;
    $('aud-fila-lista').hidden = !libres.length;   // sin ZIP libres en la carpeta de fotos, la fila no se muestra
    // Pasos con ✓: 1 listo con la quincena elegida; 2 listo cuando alguna fuente terminó de leer
    var leido = q.fuentes.some(function (f) { var x = estados[f.id] || {}; return x.estado === 'TERMINADA' && (x.tipo || 'lectura') === 'lectura' && !/--prueba\b/.test(String(x.comando || '')); });
    $('aud-num-2').textContent = leido ? '✓' : '1'; $('aud-num-2').classList.toggle('hecho', leido);
    // Tabla de fotos (una fila por ZIP o carpeta, con su acción principal y Quitar) y, debajo, el detalle de la elegida
    var abierto = zipAbierto(q), fila = colaDe(q);
    var nLee = q.fuentes.filter(function (f) { return (estados[f.id] || {}).estado === 'CORRIENDO'; }).length;
    var etiquetaDe = function (e) {
        var corriendo = e.estado === 'CORRIENDO', cuenta = e.tipo === 'avance' && !corriendo;
        return cuenta && e.estado === 'TERMINADA' ? '📊 Avance listo' : e.tipo === 'metro' && e.estado === 'TERMINADA' ? '✓ Metro leído' : e.tipo === 'operacion' && e.estado === 'TERMINADA' ? '✓ Operación revisada'
            : pasoSiguiente(e).txt.indexOf('Prueba lista') !== -1 ? '🧪 Prueba lista' : (ESTADO[e.estado] || 'Sin leer');
    };
    var tabla = q.fuentes.length ? '<div class="aud-crud aud-crud-f"><div class="aud-crud-cab" aria-hidden="true"><span>Fotos</span><span>Leídas</span><span>Estado</span><span></span></div>' +
        q.fuentes.map(function (f) {
            var e = estados[f.id] || {}, corriendo = e.estado === 'CORRIENDO', turno = fila.indexOf(f.id), accion = botonLectura(e);
            var pct = e.total && e.tipo !== 'avance' ? Math.floor(e.actual / e.total * 100) : null;
            var principal = accion === 'detener' ? '<button type="button" class="peligro-suave pequeno" data-detener>⏸ Detener</button>'
                : accion === 'prueba' ? '<button type="button" class="primario pequeno" data-correr="prueba">🧪 Probar con ' + miles(leerOpciones().prueba) + '</button>'
                : accion === 'lectura' ? '<button type="button" class="primario pequeno" data-correr="lectura">▶ ' + (e.estado === 'DETENIDA' || e.estado === 'LIMITE' ? 'Seguir' : 'Leer todas') + '</button>'
                : '';
            if (!corriendo && turno !== -1) principal += '<button type="button" class="secundario pequeno" data-fuera-fila>Quitar de la fila</button>';
            return '<div class="aud-crud-fila' + (f.id === abierto ? ' sel' : '') + '" data-fuente="' + f.id + '">' +
                '<span class="aud-crud-nombre"><button type="button" class="aud-crud-link" data-abrir-zip aria-pressed="' + (f.id === abierto) + '">' + icono(f.ruta) + ' <b>' + esc(f.nombre) + '</b></button></span>' +
                '<span data-et="Leídas">' + (e.total && e.tipo !== 'avance' ? miles(e.actual) + ' / ' + miles(e.total) : '<span class="sub">—</span>') +
                    (corriendo && pct != null ? '<span class="aud-mini"><span style="width:' + pct + '%"></span></span>' : '') + '</span>' +
                '<span data-et="Estado"><span class="aud-estado ' + esc((e.estado || 'SIN_INICIAR').toLowerCase()) + '">' + etiquetaDe(e) + (corriendo && pct != null ? ' · ' + pct + ' %' : '') + '</span>' +
                    (turno !== -1 ? ' <span class="aud-turno">En fila · ' + (turno + 1) + '°</span>' : '') + '</span>' +
                '<span class="aud-crud-acc">' + principal +
                    (f.id === abierto ? '' : '<button type="button" class="secundario pequeno" data-abrir-zip>Ver detalle</button>') +
                    '<button type="button" class="secundario pequeno" data-quitar' + (corriendo ? ' disabled title="Está leyendo: deténgalo primero"' : '') + '>Quitar</button></span></div>';
        }).join('') + '</div>' + (nLee > 1 ? '<p class="sub">' + nLee + ' cuadrillas leyendo a la vez. Cada una se detiene sola, con su botón.</p>' : '') +
        (fila.length ? '<p class="sub">' + fila.length + ' en fila: empiezan cuando no quede ninguna leyendo (con esta ventana abierta).</p>' : '') : '';
    // Detalle de la elegida: paso siguiente, tiempos, probar/leer, «Más acciones» y la consola (cerrada)
    var detalle = q.fuentes.filter(function (f) { return f.id === abierto; }).map(function (f) {
        var e = estados[f.id] || {}, corriendo = e.estado === 'CORRIENDO';
        // «Ver avance» solo cuenta (no lee): no se muestra como leído ni con su barra
        var cuenta = e.tipo === 'avance' && !corriendo;
        var pct = e.total ? e.actual / e.total * 100 : null, paso = pasoSiguiente(e, miles(leerOpciones().prueba));
        return '<div class="aud-fuente abierta" data-fuente="' + f.id + '">' +
            '<div class="cab"><b>' + icono(f.ruta) + ' ' + esc(f.nombre) + ' <span class="sub">· detalle</span></b><span class="aud-estado ' + esc((e.estado || 'SIN_INICIAR').toLowerCase()) + '">' + etiquetaDe(e) + '</span></div>' +
            '<div class="sub aud-ruta-txt">' + esc(f.ruta) + '</div>' +
            (!cuenta && (corriendo || e.total) ? '<div class="aud-mini" role="progressbar" aria-valuemin="0" aria-valuemax="100"' + (pct == null ? '' : ' aria-valuenow="' + Math.round(pct) + '"') + '>' +
                '<span style="width:' + (pct == null ? 35 : pct) + '%" class="' + (pct == null ? 'mueve' : '') + '"></span></div>' : '') +
            (!cuenta && e.total ? '<div class="sub">' + esc(miles(e.actual) + ' de ' + miles(e.total) + ' fotos' + (e.mensaje && !/fotos$/.test(e.mensaje) ? ' · ' + e.mensaje : '')) + '</div>'
                : cuenta ? '<div class="sub">Se contó lo que va sin llamar a Claude: el resumen está en la consola.</div>' : e.mensaje && e.estado !== 'SIN_INICIAR' ? '<div class="sub">' + esc(e.mensaje) + '</div>' : '') +
            (!cuenta && e.total && (corriendo || e.fin) ? '<div class="sub aud-tiempos">' + esc(tiempos(e)) + '</div>' : '') +
            (paso.txt ? '<div class="aud-siguiente' + (e.estado === 'ERROR' || e.estado === 'LIMITE' ? ' malo' : '') + '">' + (e.estado === 'TERMINADA' || e.estado === 'ERROR' || e.estado === 'LIMITE' ? '' : '<b>Paso siguiente:</b> ') + esc(paso.txt) + '</div>' : '') +
            '<div class="acciones">' + (corriendo
                ? '<button type="button" class="peligro-suave" data-detener>⏸ Detener</button><span class="sub">Puede cerrar esta ventana: el motor sigue leyendo en el PC.</span>'
                : '<button type="button" class="' + (paso.primero === 'prueba' ? 'primario' : 'secundario') + '" data-correr="prueba">🧪 Probar con ' + miles(leerOpciones().prueba) + ' fotos</button>' +
                  '<button type="button" class="' + (paso.primero === 'prueba' ? 'secundario' : 'primario') + '" data-correr="lectura">▶ ' + (e.estado === 'DETENIDA' || e.estado === 'LIMITE' ? 'Seguir leyendo' : 'Leer todas') + '</button>') +
            '</div>' +
            '<details class="aud-mas" data-mas="' + f.id + '"' + (masAbierto[f.id] ? ' open' : '') + '><summary>Más acciones <span class="sub">· metro, avance, operación y dónde quedaron los Excel</span></summary>' +
            (corriendo ? '<p class="sub">Mientras lee, estas acciones esperan.</p>' :
                '<div class="aud-mas-item"><button type="button" class="secundario pequeno" data-correr="avance">📊 Ver avance (sin leer)</button><span class="sub">Cuántas fotos van y un Excel parcial, sin gastar el plan.</span></div>' +
                '<div class="aud-mas-item"><button type="button" class="secundario pequeno" data-correr="metro">📏 Segunda pasada del metro</button><span class="sub">Vuelve a leer solo el metro con un modelo más fuerte.</span></div>' +
                '<div class="aud-mas-item"><span class="sub">🦺 <b>Operación</b> (aparte de la lectura): fotos de DURANTE contra el contrato (PMT, vallas, EPP, carnet, combustible…)</span>' +
                '<div class="acciones"><button type="button" class="secundario pequeno" data-correr="operacion-prueba">🧪 Probar operación con ' + miles(leerOpciones().prueba) + ' fotos</button>' +
                '<button type="button" class="secundario pequeno" data-correr="operacion" title="Lee las fotos de DURANTE con el modelo de «Revisión de la operación» en Opciones del motor. No cambia la lectura de siempre ni su caché">🦺 Revisar la operación</button></div></div>') +
            archivosHtml(f) + '</details>' + consola(f.id, e) + '</div>';
    }).join('');
    $('aud-fuentes').innerHTML = q.fuentes.length ? tabla + detalle
        : '<p class="aud-vacia">Esta quincena aún no tiene fotos. Agréguelas abajo: arrastre el ZIP o pegue la ruta del ZIP o de la carpeta.</p>';
    revisarArchivos(q.fuentes.filter(function (f) { return f.id === abierto; })[0]);
    // La consola sigue abajo (lo último) salvo que se haya subido a leer algo
    $('aud-fuentes').querySelectorAll('[data-consola] pre').forEach(function (pre) {
        var fid = pre.closest('[data-consola]').dataset.consola;
        if (consolaAbajo[fid] !== false) pre.scrollTop = pre.scrollHeight; else if (consolaAbajo['y' + fid] != null) pre.scrollTop = consolaAbajo['y' + fid];
    });
    pintarDemoras();
}
// Tiempo que lleva, fotos por minuto y cuánto falta (aproximado: las fotos de la caché pasan rápido)
export function tiempos(e, ahora) {
    var ini = Date.parse(e.inicio), fin = e.fin ? Date.parse(e.fin) : (ahora || Date.now());
    if (isNaN(ini)) return '';
    var seg = Math.max(0, (fin - ini) / 1000), t = [];
    var dur = function (s) { s = Math.round(s); return s < 60 ? s + ' s' : s < 3600 ? Math.round(s / 60) + ' min' : Math.floor(s / 3600) + ' h ' + Math.round(s % 3600 / 60) + ' min'; };
    t.push((e.fin ? 'Duró ' : 'Lleva ') + dur(seg));
    if (e.actual > 0 && seg >= 20) {
        var porMin = e.actual / seg * 60;
        t.push(porMin >= 10 ? Math.round(porMin) + ' fotos/min' : porMin.toFixed(1).replace('.', ',') + ' fotos/min');
        if (!e.fin && e.total > e.actual) t.push('faltan ~' + dur((e.total - e.actual) / porMin * 60));
    }
    return '⏱ ' + t.join(' · ');
}
// Tope de llamadas a Claude a la vez en UNA lectura (el portal no acepta más). Dos lecturas no
// comparten el candado del token: si entre las dos pasan de este número, la sesión se puede caer.
export var TOPE_LLAMADAS = 12;
export function llamadasDe(e) {
    if (!e || e.tipo === 'avance') return null;
    var n = e.opciones && parseInt(e.opciones.paralelo, 10);
    if (n > 0) return n;
    var m = /--paralelo\s+(\d+)/.exec(e.comando || '');
    return m ? +m[1] : null;
}
export function loteDe(e) {
    if (!e) return null;
    var n = e.opciones && parseInt(e.opciones.lote, 10);
    if (n > 0) return n;
    var m = /--lote\s+(\d+)/.exec(e.comando || '');
    return m ? +m[1] : null;
}
export function modeloDe(e) {
    var o = (e && e.opciones) || {};
    if (e && e.tipo === 'metro' && o.modelo_metro) return o.modelo_metro;
    if (e && e.tipo === 'operacion' && o.modelo_operacion) return o.modelo_operacion;
    if (o.modelo) return o.modelo;
    var m = /--modelo\s+(\S+)/.exec((e && e.comando) || '');
    return m ? m[1].replace(/^"|"$/g, '') : '';
}
// Qué botón lleva un ZIP. No mira si otra cuadrilla ya lee: cada una arranca sola.
// → 'detener' | 'prueba' | 'lectura' | '' (ya leída del todo)
export function botonLectura(e) {
    e = e || {};
    var paso = pasoSiguiente(e);
    if (e.estado === 'CORRIENDO') return 'detener';
    if (paso.primero === 'prueba') return 'prueba';
    if (e.estado === 'TERMINADA' && paso.txt.indexOf('Prueba lista') === -1) return '';
    return 'lectura';
}
export function avisoParalelo(pedido, otros) {
    pedido = pedido || 0;
    otros = otros || 0;
    if (!otros || !pedido) return '';
    var suma = pedido + otros;
    if (suma > TOPE_LLAMADAS) {
        return 'La otra ya usa ' + otros + ' llamadas y esta usaría ' + pedido + ' (' + suma + ' a la vez). Hasta ' +
            TOPE_LLAMADAS + ' el plan va bien; por encima se puede caer la sesión. Si pasa, «Seguir» no vuelve a pagar las fotos ya leídas. Cada foto se mira igual. Para no pasar de ' +
            TOPE_LLAMADAS + ', cancele y ponga «Lotes al tiempo» en ' + Math.max(1, TOPE_LLAMADAS - otros) + '.';
    }
    return 'La otra cuadrilla sigue leyendo. Entre las dos van ' + suma + ' llamadas a Claude a la vez.';
}
// Una fila de la tabla de tiempos (y de la base). Sin rutas del PC.
export function filaTiempo(dato, ahora) {
    var e = (dato && dato.estado) || {};
    if (!e.inicio) return null;
    var ini = Date.parse(e.inicio);
    if (isNaN(ini)) return null;
    var finMs = e.fin ? Date.parse(e.fin) : NaN;
    var corte = !isNaN(finMs) ? finMs : (e.estado === 'CORRIENDO' ? (ahora || Date.now()) : NaN);
    var seg = isNaN(corte) ? null : Math.max(0, Math.round((corte - ini) / 1000));
    var leidas = e.actual > 0 ? e.actual : 0;
    var porMin = seg >= 20 && leidas > 0 ? Math.round(leidas / seg * 60 * 10) / 10 : null;
    var fila = {
        usuario: dato.usuario || null,
        corrida: String(dato.fuenteId) + '|' + e.inicio,
        quincena: dato.quincena || '',
        fuente: dato.fuente || '',
        tipo: e.tipo || 'lectura',
        prueba: /--prueba\b/.test(String(e.comando || '')),
        modelo: modeloDe(e),
        paralelo: llamadasDe(e),
        lote: loteDe(e),
        fotos_total: e.total > 0 ? e.total : null,
        fotos_leidas: leidas,
        inicio: new Date(ini).toISOString(),
        fin: isNaN(finMs) ? null : new Date(finMs).toISOString(),
        segundos: seg,
        fotos_por_min: porMin,
        estado: e.estado || '',
        actualizado: new Date(ahora || Date.now()).toISOString()
    };
    var uso = usoDeLineas(e.lineas);
    if (uso && uso.fotos > 0) {
        fila.tokens_entrada = uso.entrada;
        fila.tokens_salida = uso.salida;
        fila.tokens_cache = uso.cache;
    }
    return fila;
}
// Lo guardado y lo que está pasando ahora: si es la misma lectura, manda lo de ahora.
export function juntarTiempos(vivas, guardadas) {
    var por = {};
    (guardadas || []).forEach(function (g) { if (g && g.corrida) por[g.corrida] = g; });
    (vivas || []).forEach(function (v) { if (v && v.corrida) por[v.corrida] = Object.assign({}, por[v.corrida] || {}, v); });
    return Object.keys(por).map(function (k) { return por[k]; }).sort(function (a, b) {
        return String(b.inicio || '').localeCompare(String(a.inicio || ''));
    });
}
// Ritmo medido el 22/12/2026 en C2, con haiku y 10 × 10. Sirve si todavía no hay una lectura en la tabla.
export var RITMO_DEFECTO = 233;
// Uso medido el 22/12/2026 en 30 fotos copiadas, haiku, lote 12 y lado 1280.
// entrada es lo que no venía de caché. cache suma escritura y lectura: la segunda vuelta
// del mismo texto vuelve a contar. No es un tope de plan.
export var TOKENS_MUESTRA = { fotos: 30, entrada: 12, salida: 34913, cache: 324983, de: '30 fotos copiadas el 22/12/2026, lote 12' };
function numeroDeMiles(s) {
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) return parseInt(s.replace(/\./g, ''), 10);
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    return null;
}
// De un pegado de «Propiedades» (75.857 archivos, 5.117 carpetas) o de un número solo.
export function fotosDeTexto(texto) {
    var t = String(texto || '').replace(/\u00a0/g, ' ');
    var m = /([\d][\d.]*)\s*(?:archivos|fotos)/i.exec(t);
    if (m) return numeroDeMiles(m[1]);
    return numeroDeMiles(t.trim());
}
export function estimarLectura(fotos, porMin) {
    fotos = Math.round(Number(fotos));
    porMin = Number(porMin);
    if (!fotos || fotos < 1 || !(porMin > 0)) return null;
    var total = Math.round(fotos / porMin);
    var texto = total < 60 ? total + ' min' : Math.floor(total / 60) + ' h' + (total % 60 ? ' ' + (total % 60) + ' min' : '');
    return { fotos: fotos, porMin: porMin, minutos: fotos / porMin, texto: texto };
}
// La última línea USO del motor es el acumulado de esa lectura. Si no está, null.
export function usoDeLineas(lineas) {
    var ultimo = null;
    (lineas || []).forEach(function (x) {
        var m = /USO fotos=(\d+) entrada=(\d+) salida=(\d+) cache=(\d+)/.exec(String(x));
        if (m) ultimo = { fotos: +m[1], entrada: +m[2], salida: +m[3], cache: +m[4] };
    });
    return ultimo;
}
// Reparte el uso medido (entrada, salida, caché) a otra cantidad de fotos.
export function estimarTokens(fotos, medido) {
    fotos = Math.round(Number(fotos));
    if (!fotos || fotos < 1 || !medido || !(medido.fotos > 0)) return null;
    var k = fotos / medido.fotos;
    return {
        entrada: Math.round((medido.entrada || 0) * k),
        salida: Math.round((medido.salida || 0) * k),
        cache: Math.round((medido.cache || 0) * k)
    };
}
// Consola del motor: lo mismo que se ve en la ventana negra (las últimas 300 líneas), con el comando que se corrió
function consola(fid, e) {
    var l = e.lineas || [];
    if (!l.length && !e.comando) return '';
    // Abierta mientras corre, si falló y al terminar el avance o el metro (su resumen es lo que importa)
    var abierta = consolaAbierta[fid] != null ? consolaAbierta[fid] : e.estado === 'ERROR';
    var parcial = l.map(function (x) { var m = /Excel parcial:\s+(.+\.xlsx)\s*$/i.exec(x); return m && m[1]; }).filter(Boolean).pop();
    return '<details class="aud-consola" data-consola="' + fid + '"' + (abierta ? ' open' : '') + '><summary>🖥️ Consola del motor <span class="sub">· ' +
        (e.tipo === 'metro' ? 'segunda pasada del metro' : e.tipo === 'avance' ? 'avance sin leer' : e.tipo === 'operacion' ? 'revisión de la operación' + (e.opciones && e.opciones.prueba ? ' (prueba de ' + e.opciones.prueba + ' fotos)' : '') : e.opciones && e.opciones.prueba ? 'prueba de ' + e.opciones.prueba + ' fotos' : 'lectura') +
        (e.inicio ? ' · ' + esc(e.inicio.slice(11, 16)) : '') + '</span></summary>' +
        (e.comando ? '<div class="aud-cmd">&gt; ' + esc(e.comando) + '</div>' : '') +
        '<pre>' + esc(l.join('\n') || 'Esperando lo primero que diga el motor…') + '</pre>' +
        '<div class="acciones"><button type="button" class="secundario pequeno" data-copiar-consola>📋 Copiar la consola</button>' +
        (parcial ? '<a class="boton secundario pequeno" href="' + esc(base + API + '/descargar?ruta=' + encodeURIComponent(parcial)) + '" download>⬇ Excel parcial</a>' : '') +
        '</div></details>';
}
async function agregarFuente(ruta) {
    var q = quincena();
    if (!q || !ruta) return;
    var f = await pedir('/quincenas/' + q.id + '/fuentes', json('POST', { ruta: ruta }));
    await cargarQuincenas(q.id);
    return f;
}
// Sube un archivo al PC por partes con su barra. tipo: 'zip' o 'informe'. -> { ruta, nombre, ya_estaba }
function subir(tipo, archivo) {
    return new Promise(function (listo, falla) {
        var x = new XMLHttpRequest();
        subida = x;
        x.open('PUT', base + API + '/subir/' + tipo + '?nombre=' + encodeURIComponent(archivo.name));
        x.setRequestHeader('Content-Type', 'application/octet-stream');
        x.setRequestHeader('x-tamano', String(archivo.size));
        var inicio = Date.now();
        x.upload.onprogress = function (ev) {
            if (!ev.lengthComputable) return;
            var seg = (Date.now() - inicio) / 1000, vel = ev.loaded / Math.max(seg, 0.5), falta = (ev.total - ev.loaded) / Math.max(vel, 1);
            barra(1, 'Subiendo ' + archivo.name + ' · ' + tamano(ev.loaded) + ' de ' + tamano(ev.total) +
                (seg > 3 && falta > 5 ? ' · faltan ' + (falta > 90 ? Math.round(falta / 60) + ' min' : Math.round(falta) + ' s') : ''), ev.loaded / ev.total * 100);
        };
        x.upload.onload = function () { barra(1, 'Guardando ' + archivo.name + ' en el PC…', null); };
        x.onload = function () {
            subida = null;
            var d = {}; try { d = JSON.parse(x.responseText); } catch (e) {}
            if (x.status >= 200 && x.status < 300) listo(d); else falla(new Error(d.detail || 'El motor respondió ' + x.status));
        };
        x.onerror = function () { subida = null; falla(new Error('Se perdió la conexión con el motor.')); };
        x.onabort = function () { subida = null; falla(new Error('Subida cancelada.')); };
        x.send(archivo);
    });
}
async function subirZip(archivo) {
    if (!/\.zip$/i.test(archivo.name)) return toast('Elija el archivo .zip de las fotos.');
    $('aud-cancelar').hidden = false;
    try {
        var r = await subir('zip', archivo);
        barra(1, r.ya_estaba ? archivo.name + ' ya estaba en el PC: se usa ese.' : '✓ ' + archivo.name + ' quedó en el PC.', 100, 'listo');
        if (!quincena().fuentes.some(function (f) { return f.ruta.toLowerCase() === r.ruta.toLowerCase(); })) await agregarFuente(r.ruta);
        archivos = await pedir('/archivos');
        pintarQuincena();
        toast('✓ ZIP listo. Toque «Probar con 20 fotos» para revisar que todo va bien.');
    } catch (e) {
        barra(1, 'No se subió: ' + e.message, 0, 'error');
    } finally { $('aud-cancelar').hidden = true; }
}
async function subirInforme(archivo) {
    if (!/\.xlsx$/i.test(archivo.name)) return toast('El informe debe ser .xlsx.');
    try {
        var r = await subir('informe', archivo);
        barra(0, '✓ Informe ' + archivo.name + ' en el PC.', 100, 'listo');
        archivos = await pedir('/archivos');
        pintarInformes();
        $('aud-informe').value = r.ruta;
        $('aud-ruta-informe').value = ''; errorForm('aud-n-error', '');
        sugerirNombre();
    } catch (e) { barra(0, 'No se subió el informe: ' + e.message, 0, 'error'); }
}

// ---------- Lectura con Claude y su avance ----------
// que: prueba | lectura | metro | avance (botones de cada ZIP), con las opciones del motor
async function correr(fid, que) {
    var tipo = que === 'prueba' ? 'lectura' : que === 'operacion-prueba' ? 'operacion' : que;
    var o = opcionesPara(tipo, que === 'prueba' || que === 'operacion-prueba');
    var qa0 = quincena(), otros = 0;
    if (qa0 && que !== 'avance') {
        qa0.fuentes.forEach(function (f) {
            if (f.id === fid) return;
            var ee = estados[f.id] || {};
            if (ee.estado === 'CORRIENDO' && ee.tipo !== 'avance') otros += llamadasDe(ee) || 0;
        });
    }
    var pedido = o.paralelo || DEF_PARALELO;
    var aviso = avisoParalelo(pedido, otros);
    if (otros && pedido + otros > TOPE_LLAMADAS && !await confirmar('¿Arrancar igual?', aviso, 'Arrancar igual')) return false;
    estados[fid] = await pedir('/fuentes/' + fid + '/revision', json('POST', o));
    consolaAbajo[fid] = true;
    // El que empieza a leer pasa a ser el ZIP abierto (y sale de la fila si estaba)
    var qa = quincena();
    if (qa) { var m = leerMapa(ABIERTO); m[qa.id] = fid; guardarMapa(ABIERTO, m); ponerCola(qa, colaDe(qa).filter(function (x) { return x !== fid; })); }
    var msg = { prueba: 'Leyendo ' + o.prueba + ' fotos de prueba…', lectura: 'Leyendo todas las fotos. Puede cerrar esta página: el motor sigue. Si cierra la ventana negra del motor, la lectura se detiene (luego sigue donde iba).',
        metro: 'Segunda pasada del metro con ' + o.modelo_metro + '…', avance: 'Contando lo que va, sin llamar a Claude…',
        'operacion-prueba': 'Revisando la operación en ' + o.prueba + ' fotos de DURANTE con ' + o.modelo_operacion + '…',
        operacion: 'Revisando la operación (fotos de DURANTE) con ' + o.modelo_operacion + '. La lectura de siempre no se toca.' }[que];
    if (aviso && pedido + otros <= TOPE_LLAMADAS) msg += ' ' + aviso;
    toast(msg);
    pintarQuincena();
    guardarMetricas(qa0, true);
    seguir();
}
async function detener(fid) {
    estados[fid] = await pedir('/fuentes/' + fid + '/revision', { method: 'DELETE' });
    pintarQuincena();
}
// Estado de cada ZIP de la quincena; mientras alguno lee, se pregunta cada 2 s
async function seguir() {
    var turno = sondeo.nuevo();
    var q = quincena();
    if (!q || vista !== 'detalle' || !$('dlg-auditoria').open || !conectado) return;
    var antes = Object.assign({}, estados);
    try {
        await Promise.all(q.fuentes.map(async function (f) { estados[f.id] = await pedir('/fuentes/' + f.id + '/revision', null, 10000); }));
    } catch (e) { sondeo.programar(turno, seguir, 5000); return; }   // un fallo suelto no deja de preguntar
    if (!sondeo.vigente(turno)) return;
    var corren = q.fuentes.filter(function (f) { return (estados[f.id] || {}).estado === 'CORRIENDO'; });
    pintarQuincena();
    q.fuentes.forEach(function (f) { if (antes[f.id] && antes[f.id].estado === 'CORRIENDO' && (estados[f.id] || {}).estado !== 'CORRIENDO') { olvidarArchivos(f); revisarArchivos(f); } });
    guardarMetricas(q);
    if (corren.length) {
        var act = 0, tot = 0, textos = [];
        corren.forEach(function (f) {
            var e = estados[f.id] || {};
            if (e.total && e.tipo !== 'avance') { act += e.actual || 0; tot += e.total; }
            var t = e.total ? tiempos(e).replace(/^⏱ /, ' · ') : '';
            var que = e.tipo === 'avance' ? 'Contando lo que va de ' : e.tipo === 'metro' ? 'Segunda pasada del metro de ' : e.tipo === 'operacion' ? 'Revisando la operación de ' : 'Leyendo las fotos de ';
            textos.push(que + f.nombre + (e.tipo === 'avance' ? ' (sin Claude)' : ' con Claude') + (e.total ? ' · ' + miles(e.actual) + ' de ' + miles(e.total) + t : ' · ' + (e.mensaje || 'preparando las fotos…')));
        });
        barra(2, textos.join(' · '), tot ? act / tot * 100 : null);
        sondeo.programar(turno, seguir, 2000);
        return;
    }
    // Nada sigue leyendo: el reporte de lo que acaba de terminar se arma solo
    var termino = q.fuentes.find(function (f) { return antes[f.id] && antes[f.id].estado === 'CORRIENDO' && estados[f.id].estado === 'TERMINADA' && estados[f.id].tipo !== 'avance' && estados[f.id].tipo !== 'operacion'; });
    var reviso = q.fuentes.find(function (f) { return antes[f.id] && antes[f.id].estado === 'CORRIENDO' && estados[f.id].estado === 'TERMINADA' && estados[f.id].tipo === 'operacion'; });
    var conto = q.fuentes.find(function (f) { return antes[f.id] && antes[f.id].estado === 'CORRIENDO' && estados[f.id].estado === 'TERMINADA' && estados[f.id].tipo === 'avance'; });
    if (conto) barra(2, '✓ Avance de ' + conto.nombre + ' listo: el Excel parcial quedó en «📁 Archivos de este ZIP».', 100, 'listo');
    if (reviso) barra(2, '✓ Operación de ' + reviso.nombre + ' revisada: el Excel (por microrruta, con lo que falta) quedó en «📁 Archivos de este ZIP», junto con la carpeta de las fotos con novedades. Cada hallazgo queda POR CONFIRMAR.', 100, 'listo');
    if (termino) cargarNovedades(true);
    var malo = q.fuentes.find(function (f) { return antes[f.id] && antes[f.id].estado === 'CORRIENDO' && /ERROR|LIMITE/.test(estados[f.id].estado); });
    if (malo) barra(2, estados[malo.id].estado === 'LIMITE' ? 'Se acabó el límite del plan de Claude en ' + malo.nombre + '. Siga más tarde: no se vuelven a pagar las fotos hechas.' + (colaDe(q).length ? ' La fila queda en pausa.' : '')
        : 'El motor se detuvo con un error en ' + malo.nombre + '. Mire la consola del motor (debajo del ZIP).' + (colaDe(q).length ? ' La fila queda en pausa.' : ''), 0, 'error');
    // Fila: sin nada leyendo (y sin error ni límite recién), sigue el próximo ZIP
    var fila = colaDe(q);
    if (fila.length && !malo) {
        var sig = fila[0], f2 = q.fuentes.filter(function (f) { return f.id === sig; })[0];
        toast('Sigue en la fila: ' + f2.nombre + '.');
        correr(sig, 'lectura').catch(function (e) { toast('No arrancó ' + f2.nombre + ': ' + e.message); ponerCola(q, fila.slice(1)); });
    }
}

// ---------- Tiempos de cada lectura (se ven aquí y quedan en la base) ----------
var metricas = [], metricaGuardada = {}, metricasSinTabla = false, notaDemoras = '';
function filasVivas(ahora) {
    var q = quincena();
    if (!q) return [];
    return q.fuentes.map(function (f) {
        return filaTiempo({ fuenteId: f.id, fuente: f.nombre, quincena: q.nombre, usuario: usuario && usuario.id, estado: estados[f.id] || {} }, ahora);
    }).filter(Boolean);
}
function velTxt(n) {
    var x = Number(n);
    if (n == null || n === '' || isNaN(x)) return '—';
    return (x >= 10 ? Math.round(x) : String(Math.round(x * 10) / 10).replace('.', ',')) + '/min';
}
function durTxt(seg, corriendo) {
    if (seg == null || seg === '') return '—';
    var s = Math.round(Number(seg));
    if (isNaN(s)) return '—';
    var d = s < 60 ? s + ' s' : s < 3600 ? Math.round(s / 60) + ' min' : Math.floor(s / 3600) + ' h ' + Math.round(s % 3600 / 60) + ' min';
    return (corriendo ? 'Lleva ' : '') + d;
}
function cuandoTxt(iso) {
    var t = Date.parse(iso);
    if (isNaN(t)) return '';
    try { return new Date(t).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
}
function tokensMedidos() {
    var lista = juntarTiempos(filasVivas(), metricas).filter(function (f) {
        return f && f.tokens_entrada > 0 && f.fotos_leidas > 0 && !f.prueba && f.tipo !== 'avance';
    });
    return lista[0] || null;
}
function ritmoEstimado() {
    var utiles = juntarTiempos(filasVivas(), metricas).filter(function (f) {
        return f && f.fotos_por_min > 0 && f.tipo !== 'avance' && !f.prueba && f.paralelo === DEF_PARALELO && f.lote === DEF_LOTE;
    });
    if (utiles[0]) return { porMin: utiles[0].fotos_por_min, de: (utiles[0].fuente || 'esta lectura') + (utiles[0].estado === 'CORRIENDO' ? ', ahora' : '') };
    return { porMin: RITMO_DEFECTO, de: 'C2 el 22/12/2026, a 10 × 10' };
}
function pintarEstimacion() {
    var caja = $('aud-estima-res'), campo = $('aud-estima-texto');
    if (!caja || !campo) return;
    var ritmo = ritmoEstimado();
    var est = estimarLectura(fotosDeTexto(campo.value), ritmo.porMin);
    var ritmoTxt = String(ritmo.porMin).replace('.', ',') + ' fotos/min, una cuadrilla';
    var medido = tokensMedidos();
    var base = medido
        ? { fotos: medido.fotos_leidas, entrada: medido.tokens_entrada, salida: medido.tokens_salida || 0, cache: medido.tokens_cache || 0, de: 'La última lectura' }
        : TOKENS_MUESTRA;
    var tok = est ? estimarTokens(est.fotos, base) : null;
    var tokTxt = tok ? ' ' + base.de + ': unas ' + miles(tok.entrada) + ' de entrada, ' + miles(tok.salida) + ' de salida y ' + miles(tok.cache) + ' de caché. La caché también cuenta la relectura. No dice qué plan alcanza.' : '';
    var txt = est
        ? miles(est.fotos) + ' archivos, si todos son fotos: unas ' + est.texto + '. Ritmo de ' + ritmo.de + ' (' + ritmoTxt + '). El disco no acorta esto.' + tokTxt
        : 'Pegue las propiedades de la carpeta o escriba el número de archivos. El ritmo de ahora es el de ' + ritmo.de + ' (' + ritmoTxt + ').';
    if (caja.textContent !== txt) caja.textContent = txt;
}
function pintarDemoras() {
    pintarEstimacion();
    var caja = $('aud-demoras-tabla');
    if (!caja) return;
    var lista = juntarTiempos(filasVivas(), metricas).slice(0, 40);
    var cuenta = $('aud-demoras-cuenta');
    if (cuenta) cuenta.textContent = lista.length ? '· ' + lista.length : '';
    var nota = $('aud-demoras-nota');
    if (nota) { nota.hidden = !notaDemoras; nota.textContent = notaDemoras; }
    var html;
    if (!lista.length) html = '<p class="sub">Todavía no hay tiempos. Al leer un ZIP, aquí queda cuánto duró y cuántas fotos por minuto.</p>';
    else html = '<table class="aud-tabla"><thead><tr><th>ZIP</th><th>Qué</th><th>Llamadas × fotos</th><th>Fotos</th><th>Duración</th><th>Por minuto</th><th>Tokens</th><th>Estado</th></tr></thead><tbody>' +
        lista.map(function (f) {
            var que = f.tipo === 'metro' ? 'Metro' : f.tipo === 'operacion' ? 'Operación' : f.tipo === 'avance' ? 'Conteo' : 'Lectura';
            var modelo = (f.modelo || '').replace(/^claude-/, '');
            var aLaVez = f.paralelo ? String(f.paralelo) + (f.lote ? ' × ' + f.lote : '') : '—';
            var fotos = f.fotos_total ? miles(f.fotos_leidas) + ' / ' + miles(f.fotos_total) : (f.fotos_leidas ? miles(f.fotos_leidas) : '—');
            return '<tr><td class="aud-t-largo" data-et="ZIP"><b>' + esc(f.fuente || '') + '</b><div class="sub">' + esc(f.quincena || '') + (cuandoTxt(f.inicio) ? ' · ' + esc(cuandoTxt(f.inicio)) : '') + '</div></td>' +
                '<td data-et="Qué">' + esc(que + (f.prueba ? ' · prueba' : '')) + (modelo ? '<div class="sub">' + esc(modelo) + '</div>' : '') + '</td>' +
                '<td data-et="Llamadas × fotos">' + esc(aLaVez) + '</td><td data-et="Fotos">' + esc(fotos) + '</td><td data-et="Duración">' + esc(durTxt(f.segundos, f.estado === 'CORRIENDO')) + '</td>' +
                '<td data-et="Por minuto">' + esc(velTxt(f.fotos_por_min)) + '</td><td data-et="Tokens">' + (f.tokens_entrada > 0 ? esc(miles(f.tokens_entrada)) : '—') + '</td><td data-et="Estado">' + esc(ESTADO[f.estado] || f.estado || '') + '</td></tr>';
        }).join('') + '</tbody></table>';
    if (caja.innerHTML !== html) caja.innerHTML = html;
}
function valeGuardar(fila, forzar, ahora) {
    var prev = metricaGuardada[fila.corrida];
    if (!prev) return true;
    if (prev.estado === fila.estado && prev.leidas === fila.fotos_leidas) return false;
    if (forzar || fila.estado !== 'CORRIENDO') return true;
    return ahora - prev.t >= 60000;
}
function guardarMetricas(q, forzar) {
    if (!sb || !usuario || metricasSinTabla || !q) { pintarDemoras(); return; }
    var ahora = Date.now();
    var pendientes = q.fuentes.map(function (f) {
        return filaTiempo({ fuenteId: f.id, fuente: f.nombre, quincena: q.nombre, usuario: usuario.id, estado: estados[f.id] || {} }, ahora);
    }).filter(function (fila) { return fila && valeGuardar(fila, forzar, ahora); });
    pintarDemoras();
    if (!pendientes.length) return;
    pendientes.forEach(function (fila) { metricaGuardada[fila.corrida] = { t: ahora, leidas: fila.fotos_leidas, estado: fila.estado }; });
    sb.from('auditorias_zv_tiempos').upsert(pendientes, { onConflict: 'usuario,corrida' }).then(function (res) {
        if (res.error) {
            if (/auditorias_zv_tiempos|schema cache|does not exist|relation/i.test(res.error.message || '')) {
                metricasSinTabla = true;
                notaDemoras = 'Falta crear la tabla en Supabase (migración 0041). Estos tiempos se ven ahora, pero todavía no quedan guardados.';
            } else {
                pendientes.forEach(function (fila) { delete metricaGuardada[fila.corrida]; });
                notaDemoras = 'No se guardó el tiempo: ' + res.error.message;
            }
            pintarDemoras();
            return;
        }
        notaDemoras = '';
        pendientes.forEach(function (fila) {
            var i = metricas.findIndex(function (g) { return g.corrida === fila.corrida; });
            if (i === -1) metricas.unshift(fila); else metricas[i] = Object.assign({}, metricas[i], fila);
        });
        pintarDemoras();
    });
}
async function cargarMetricas() {
    if (!sb || !usuario) return;
    var res = await sb.from('auditorias_zv_tiempos').select('*').order('inicio', { ascending: false }).limit(40);
    if (res.error) {
        if (/auditorias_zv_tiempos|schema cache|does not exist|relation/i.test(res.error.message || '')) {
            metricasSinTabla = true;
            notaDemoras = 'Falta crear la tabla en Supabase (migración 0041). Estos tiempos se ven ahora, pero todavía no quedan guardados.';
        } else notaDemoras = 'No se leyeron los tiempos guardados: ' + res.error.message;
        pintarDemoras();
        return;
    }
    metricas = res.data || [];
    if (!metricasSinTabla) notaDemoras = '';
    pintarDemoras();
}

// ---------- 3. Resultados por microrruta ----------
async function cargarNovedades(guardar) {
    var q = quincena();
    if (!q) return;
    barra(3, 'Armando el reporte por microrruta con las reglas de la interventoría… (con un ZIP grande tarda un par de minutos)', null);
    $('aud-res-acciones').hidden = true;
    try {
        novedades = await pedir('/quincenas/' + q.id + '/novedades' + consultaAdelanto(), null, 600000);
    } catch (e) {
        barra(3, 'No se armó el reporte: ' + e.message, 0, 'error');
        return;
    }
    var con = novedades.filter(function (n) { return n.con_novedad; }).length;
    if (!novedades.length) {
        barra(3, q.fuentes.length ? 'El reporte salió vacío: lea las fotos primero o revise que el ZIP siga en la ruta guardada (' + q.fuentes.map(function (f) { return f.ruta; }).join(', ') + ').'
            : 'Agregue un ZIP a la quincena.', 0, 'error');
    } else barra(3, '✓ Reporte listo: ' + miles(novedades.length) + ' microrrutas, ' + miles(con) + ' con novedad.', 100, 'listo');
    $('aud-res-acciones').hidden = !novedades.length;
    pintarResultados(novedades, q.nombre);
    if (guardar && novedades.length) guardarEnLaNube(q.nombre, novedades);
}
// Tabla de microrrutas (las del motor traen microruta; las guardadas en Supabase, microrruta)
function tablaHtml(lista, solo) {
    var vis = lista.filter(function (n) { return !solo || n.con_novedad; });
    var html = !lista.length ? '' : !vis.length ? '<p class="sub">Ninguna microrruta con novedad.</p>' :
        '<table class="aud-tabla"><thead><tr><th>Microrruta</th><th>Lote</th><th>Cuadrilla</th><th>Novedad</th><th>AC</th><th>Revisor</th></tr></thead><tbody>' +
        vis.map(function (n) {
            var nov = n.decision === 'CORREGIDA' ? n.novedad_final : n.decision === 'DESCARTADA' ? 'SN (descartada por el revisor)' : n.novedad;
            return '<tr class="' + (n.con_novedad ? 'con' : '') + (n.ac === 'NO VERIFICABLE' ? ' por-confirmar' : '') + '">' +
                '<td><b>' + esc(n.microruta || n.microrruta) + '</b><div class="sub">' + esc(n.fuente || '') + '</div></td><td>' + esc(n.lote) + '</td><td>' + esc(n.cuadrilla || '') + '</td>' +
                '<td class="nov">' + esc(String(nov || '').split(';').map(function (x) { return x.trim(); }).filter(Boolean).join(' · ')) + '</td>' +
                '<td>' + esc(n.ac) + '</td><td>' + esc(n.decision ? n.decision.toLowerCase() : n.con_novedad ? 'sin revisar' : '') + '</td></tr>';
        }).join('') + '</tbody></table>';
    return { html: html, cuenta: lista.length ? miles(vis.length) + ' de ' + miles(lista.length) + ' microrrutas' : '' };
}
function pintarResultados(lista, titulo) {
    var t = tablaHtml(lista, $('aud-solo').checked);
    $('aud-res-titulo').textContent = titulo ? '· ' + titulo : '';
    $('aud-tabla').innerHTML = t.html;
    $('aud-res-cuenta').textContent = t.cuenta;
}
async function exportar() {
    var q = quincena(), b = $('aud-exportar');
    if (!q) return;
    b.disabled = true; b.textContent = 'Exportando…';
    try {
        var r = await pedir('/quincenas/' + q.id + '/exportar' + consultaAdelanto(), { method: 'POST' }, 600000);
        $('aud-archivos').innerHTML = '<b>Excel listos</b> (' + r.novedades + ' novedades' + (r.pendientes ? ', ' + r.pendientes + ' por confirmar en amarillo' : '') + '):' +
            r.archivos.map(function (a) { return '<a class="boton secundario pequeno" href="' + esc(base + API + '/descargar?ruta=' + encodeURIComponent(a)) + '" download>⬇ ' + esc(nombre(a)) + '</a>'; }).join('') +
            '<div class="sub">También quedaron en el PC: ' + esc(r.carpeta) + '</div>';
    } catch (e) { toast('No se exportó: ' + e.message); }
    b.disabled = false; b.textContent = '📗 Exportar Excel';
}

// ---------- Copia en Supabase (para el celular) ----------
async function guardarEnLaNube(nomQuincena, lista) {
    if (!sb || !usuario) return;
    var ahora = new Date().toISOString();
    var filas = lista.map(function (n) {
        return { usuario: usuario.id, quincena: nomQuincena, fuente: n.fuente || '', microrruta: n.microruta || '', lote: String(n.lote == null ? '' : n.lote),
            cuadrilla: String(n.cuadrilla == null ? '' : n.cuadrilla), novedad: n.novedad || '', ac: n.ac || '', observacion: n.observacion || '',
            con_novedad: !!n.con_novedad, decision: n.decision || null, novedad_final: n.novedad_final || '', comentario: n.comentario || '', actualizado: ahora };
    });
    for (var i = 0; i < filas.length; i += 500) {
        var res = await sb.from('auditorias_zv').upsert(filas.slice(i, i + 500), { onConflict: 'usuario,quincena,fuente,microrruta' });
        if (res.error) {
            $('aud-nube').textContent = /auditorias_zv/.test(res.error.message) ? '⚠ Falta crear la tabla en Supabase (migración 0018): los resultados no se ven aún en el celular.'
                : '⚠ No se guardó la copia para el celular: ' + res.error.message;
            return;
        }
    }
    $('aud-nube').textContent = '☁ Copia guardada: se ve también desde el celular.';
}
// Lo guardado (celular o sin motor): una quincena a la vez
var guardadas = [];
async function cargarGuardadas() {
    $('aud-guardadas').hidden = false;
    $('aud-g-tabla').innerHTML = '<p class="sub">Cargando…</p>';
    var res;
    try {
        res = { data: await porPartes(async function (a, b) {
            var r = await sb.from('auditorias_zv').select('*').order('quincena').order('microrruta').order('id').range(a, b);
            if (r.error) throw r.error;
            return r.data;
        }) };
    } catch (e) { res = { error: e }; }
    if (res.error) {
        $('aud-g-tabla').innerHTML = '<p class="sub">' + esc(/auditorias_zv/.test(res.error.message) ? 'Aún no hay resultados guardados (falta la tabla en Supabase, migración 0018).' : 'Sin conexión: ' + res.error.message) + '</p>';
        return;
    }
    guardadas = res.data;
    var nombres = Array.from(new Set(guardadas.map(function (g) { return g.quincena; })));
    $('aud-g-quincena').innerHTML = nombres.map(function (n) { return '<option>' + esc(n) + '</option>'; }).join('');
    $('aud-g-quincena').hidden = !nombres.length;
    pintarGuardadas();
}
function pintarGuardadas() {
    if (!guardadas.length) { $('aud-g-tabla').innerHTML = '<p class="sub">Aún no hay auditorías guardadas. Se guardan al terminar una en el PC.</p>'; $('aud-g-cuenta').textContent = ''; return; }
    var q = $('aud-g-quincena').value, lista = guardadas.filter(function (g) { return g.quincena === q; });
    var t = tablaHtml(lista, $('aud-g-solo').checked);
    $('aud-g-tabla').innerHTML = t.html;
    $('aud-g-cuenta').textContent = t.cuenta + (lista[0] ? ' · guardado el ' + new Date(lista[0].actualizado).toLocaleString('es-CO') : '');
}

// ---------- Ventana ----------
async function abrir() {
    if (!$('dlg-auditoria').open) $('dlg-auditoria').showModal();
    $('aud-guardadas').hidden = true;
    if (sb) cargarMetricas();
    await conectar();
    if (!conectado) { if (sb) cargarGuardadas(); return; }
    try {
        pintarInformes();
        await cargarQuincenas();
        irLista();
    } catch (e) { toast('No se pudo leer el motor: ' + e.message); }
}

export function iniciarAuditoria(cliente, usuarioSesion) {
    sb = cliente; usuario = usuarioSesion;
    // Se abre desde el menú Zonas verdes (#auditar); el botón es opcional
    if ($('btn-auditoria')) $('btn-auditoria').onclick = abrir;
    $('aud-cerrar').onclick = function () { $('dlg-auditoria').close(); };
    // Al cerrar: se para de preguntar y se olvida lo de esta vez (consolas abiertas, cuadrilla); las opciones quedan
    $('dlg-auditoria').addEventListener('close', function () {
        guardarMetricas(quincena(), true);
        sondeo.parar(); clearTimeout(reintento);
        consolaAbierta = {}; consolaAbajo = {};
        guardarOpciones();
        $('aud-op-cuadrilla').value = '';
        $('aud-op-adelanto').checked = false;
        sincronizarAdelanto();
        $('aud-opciones').open = false;
        // Lo escrito o pegado de esta vez (rutas) se borra; lo guardado en el motor (quincena, informe, ZIP) queda
        $('aud-cambio').hidden = true; $('aud-c-ruta').value = ''; $('aud-zip-ruta').value = ''; errorForm('aud-c-error', ''); errorForm('aud-z-error', '');
        cerrarNueva(); masAbierto = {};
        $('aud-agregar-caja').hidden = true; $('aud-btn-agregar').setAttribute('aria-expanded', 'false');
        $('aud-donde').open = false;
        if ($('aud-estima-texto')) $('aud-estima-texto').value = '';
        pintarEstimacion();
    });
    $('aud-q-informe').addEventListener('click', function (ev) { if (ev.target.closest('#aud-btn-cambiar')) abrirCambio(); });
    $('aud-c-cancelar').onclick = cerrarCambio;
    $('aud-c-guardar').onclick = guardarInforme;
    $('aud-c-ruta').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); guardarInforme(); } });
    $('aud-c-subir').onchange = async function () {
        var archivo = this.files[0];
        this.value = '';
        if (!archivo) return;
        if (!/\.xlsx$/i.test(archivo.name)) return toast('El informe debe ser .xlsx.');
        try {
            var r = await subir('informe', archivo);
            barra(0, '✓ Informe ' + archivo.name + ' en el PC. Toque «Guardar cambios».', 100, 'listo');
            archivos = await pedir('/archivos');
            abrirCambio();
            $('aud-c-informe').value = r.ruta;
        } catch (e) { barra(0, 'No se subió el informe: ' + e.message, 0, 'error'); }
    };
    $('aud-agregar-ruta').onclick = agregarRutaZip;
    $('aud-zip-ruta').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); agregarRutaZip(); } });
    $('aud-donde').addEventListener('click', function (ev) {
        if (!ev.target.closest('#aud-donde-copiar')) return;
        var texto = ubicaciones(archivos.raiz, quincena(), archivos).map(function (u) { return u.que + ':\n' + u.ruta; }).join('\n\n');
        (navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(texto) : Promise.reject()).then(function () { toast('Rutas copiadas.'); },
            function () { toast('No se pudo copiar: seleccione el texto y cópielo.'); });
    });
    $('aud-motor').addEventListener('change', function (ev) { if (ev.target.id === 'aud-arranque') cambiarArranque(ev.target.checked); });
    $('aud-motor').addEventListener('click', function (ev) { if (ev.target.closest('#aud-apagar')) apagarMotor(); });
    $('aud-opciones').addEventListener('change', function () { sincronizarAdelanto(); guardarOpciones(); });
    $('aud-op-restablecer').onclick = function () {
        try { localStorage.removeItem(OPCIONES); } catch (e) {}
        $('aud-op-cuadrilla').value = '';
        pintarOpciones(); pintarQuincena();
        toast('Opciones como siempre.');
    };
    // Consola: recordar si se abrió o cerró y si se subió a leer (para no bajarla de golpe cada 2 s)
    $('aud-fuentes').addEventListener('toggle', function (ev) {
        var d = ev.target.closest && ev.target.closest('[data-consola]');
        if (d) consolaAbierta[d.dataset.consola] = d.open;
    }, true);
    $('aud-fuentes').addEventListener('scroll', function (ev) {
        var pre = ev.target, d = pre.closest && pre.closest('[data-consola]');
        if (!d || pre.tagName !== 'PRE') return;
        consolaAbajo[d.dataset.consola] = pre.scrollHeight - pre.scrollTop - pre.clientHeight < 24;
        consolaAbajo['y' + d.dataset.consola] = pre.scrollTop;
    }, true);
    $('aud-quincena').onchange = function () { $('aud-cambio').hidden = true; $('aud-c-ruta').value = ''; errorForm('aud-c-error', ''); errorForm('aud-z-error', ''); cerrarNueva(); novedades = []; pintarResultados([], ''); $('aud-res-acciones').hidden = true; $('aud-avance').hidden = true; pintarQuincena(); seguir(); };
    $('aud-btn-nueva').onclick = abrirNueva;
    $('aud-n-cancelar').onclick = cerrarNueva;
    $('aud-informe').addEventListener('change', function () { errorForm('aud-n-error', ''); sugerirNombre(); });
    $('aud-ruta-informe').addEventListener('input', function () { errorForm('aud-n-error', ''); sugerirNombre(); });
    $('aud-nombre').addEventListener('input', function () { nombreAMano = !!this.value.trim(); errorForm('aud-n-error', ''); });
    $('aud-c-informe').addEventListener('change', function () { errorForm('aud-c-error', ''); });
    $('aud-zip-ruta').addEventListener('input', function () { errorForm('aud-z-error', ''); });
    var campoEstima = $('aud-estima-texto');
    if (campoEstima) campoEstima.addEventListener('input', pintarEstimacion);
    // «Más acciones» de cada ZIP: abierta o cerrada se recuerda mientras la ventana se repinta (cada 2 s al leer)
    $('aud-fuentes').addEventListener('toggle', function (ev) {
        var d = ev.target.closest && ev.target.closest('[data-mas]');
        if (d && ev.target === d) masAbierto[d.dataset.mas] = d.open;
    }, true);
    $('aud-crear').onclick = crearQuincena;
    $('aud-subir-informe').onchange = function () { if (this.files[0]) subirInforme(this.files[0]); this.value = ''; };
    // Uno o varios ZIP: elegidos o arrastrados sobre el recuadro; se suben uno detrás de otro
    async function subirVarios(lista) {
        lista = Array.prototype.slice.call(lista || []);
        var zips = lista.filter(function (f) { return /\.zip$/i.test(f.name); }), otros = lista.length - zips.length;
        if (otros) toast(otros === 1 ? 'Un archivo no es .zip y no se subió.' : otros + ' archivos no son .zip y no se subieron.');
        for (var i = 0; i < zips.length; i++) {
            if (zips.length > 1) barra(1, 'Subiendo ' + (i + 1) + ' de ' + zips.length + ': ' + zips[i].name + '…', 0);
            await subirZip(zips[i]);
        }
    }
    $('aud-subir-zip').onchange = function () { var l = this.files; subirVarios(l).then(function () { $('aud-subir-zip').value = ''; }); };
    var zona = $('aud-soltar');
    ['dragenter', 'dragover'].forEach(function (t) { zona.addEventListener(t, function (ev) { ev.preventDefault(); zona.classList.add('encima'); }); });
    zona.addEventListener('dragleave', function (ev) { if (!zona.contains(ev.relatedTarget)) zona.classList.remove('encima'); });
    zona.addEventListener('drop', function (ev) {
        ev.preventDefault(); zona.classList.remove('encima');
        if (!quincena()) return toast('Primero elija o cree la quincena.');
        // Una carpeta no se sube (son miles de fotos): se lee donde está, pegando su ruta
        var items = Array.prototype.slice.call(ev.dataTransfer && ev.dataTransfer.items || []);
        if (items.some(function (it) { var en = it.webkitGetAsEntry && it.webkitGetAsEntry(); return en && en.isDirectory; })) {
            $('aud-zip-ruta').focus();
            return toast('Las carpetas se leen donde están, sin subirlas: en el Explorador, clic derecho sobre la carpeta → «Copiar como ruta», péguela abajo y toque «Agregar esta ruta».');
        }
        subirVarios(ev.dataTransfer && ev.dataTransfer.files);
    });
    $('aud-fuentes').addEventListener('toggle', function (ev) {
        var d = ev.target.closest && ev.target.closest('[data-archivos]');
        if (d) archivosAbiertos[d.dataset.archivos] = d.open;
    }, true);
    $('aud-cancelar').onclick = function () { if (subida) subida.abort(); };
    $('aud-agregar').onclick = function () {
        agregarFuente($('aud-zip-lista').value).then(function () { toast('✓ ZIP agregado a la quincena.'); }, function (e) { toast('No se agregó: ' + e.message); });
    };
    $('aud-fuentes').onclick = function (ev) {
        var caja = ev.target.closest('[data-fuente]'), fid = caja && +caja.dataset.fuente;
        if (!fid) return;
        var l = ev.target.closest('[data-correr]');
        if (l) {
            l.disabled = true;
            correr(fid, l.dataset.correr).then(function (ok) { if (ok === false) l.disabled = false; }, function (e) { toast('No arrancó: ' + e.message); l.disabled = false; });
        }
        if (ev.target.closest('[data-abrir-zip]')) abrirZip(fid);
        var q0 = quincena();
        if (ev.target.closest('[data-en-fila]')) {
            var lee = q0.fuentes.some(function (f) { return (estados[f.id] || {}).estado === 'CORRIENDO'; });
            if (!lee) { correr(fid, 'lectura').catch(function (e) { toast('No arrancó: ' + e.message); }); }
            else { ponerCola(q0, colaDe(q0).concat([fid])); pintarQuincena(); toast('En fila: empieza cuando termine el que está leyendo (deje esta ventana abierta).'); }
        }
        if (ev.target.closest('[data-fuera-fila]')) { ponerCola(q0, colaDe(q0).filter(function (x) { return x !== fid; })); pintarQuincena(); }
        var cr = ev.target.closest('[data-copiar-ruta]');
        if (cr) (navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(cr.dataset.copiarRuta) : Promise.reject()).then(function () { toast('Ruta copiada: péguela en el Explorador de Windows.'); },
            function () { toast('No se pudo copiar: seleccione la ruta y cópiela.'); });
        if (ev.target.closest('[data-copiar-consola]')) {
            var e2 = estados[fid] || {}, texto = (e2.comando ? '> ' + e2.comando + '\n' : '') + (e2.lineas || []).join('\n');
            (navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(texto) : Promise.reject()).then(function () { toast('Consola copiada.'); },
                function () { toast('No se pudo copiar: seleccione el texto de la consola y cópielo.'); });
        }
        if (ev.target.closest('[data-detener]')) detener(fid).catch(function (e) { toast(e.message); });
        if (ev.target.closest('[data-quitar]')) quitarFuente(fid);
    };
    // Vista 1 · tabla de quincenas: Abrir, Editar (abre la quincena con el formulario) y Eliminar
    $('aud-tabla-q').onclick = function (ev) {
        var fila = ev.target.closest('[data-q]'), id = fila && +fila.dataset.q;
        if (!id) return;
        if (ev.target.closest('[data-q-abrir]')) irDetalle(id);
        else if (ev.target.closest('[data-q-editar]')) irDetalle(id, true);
        else if (ev.target.closest('[data-q-borrar]')) borrarQuincena(id);
    };
    $('aud-volver').onclick = function () { irLista(); };
    $('aud-btn-agregar').onclick = function () {
        var caja = $('aud-agregar-caja'), abrir = caja.hidden;
        caja.hidden = !abrir; this.setAttribute('aria-expanded', String(abrir));
        if (abrir) { errorForm('aud-z-error', ''); $('aud-zip-ruta').focus(); }
    };
    $('aud-ver').onclick = function () { cargarNovedades(true); };
    $('aud-solo').onchange = function () { pintarResultados(novedades, quincena() ? quincena().nombre : ''); };
    $('aud-exportar').onclick = exportar;
    $('aud-nube-btn').onclick = function () { var q = quincena(); if (q && novedades.length) guardarEnLaNube(q.nombre, novedades); };
    $('aud-g-quincena').onchange = pintarGuardadas;
    $('aud-g-solo').onchange = pintarGuardadas;
    $('aud-ver-guardadas').onclick = function () { if (sb) cargarGuardadas(); };
    // Menú Zonas verdes → 🔍 Auditar ZIP (subsanaciones.html#auditar): abre la ventana al llegar o, si ya se está en
    // Subsanaciones, al tocarlo. Al cerrarla se quita el #auditar, para que el menú la vuelva a abrir
    function porEnlace() {
        if (location.hash !== '#auditar') return;
        // El administrador se la apagó a este usuario: el enlace del menú queda escondido (sesion.js)
        var enlace = document.querySelector('.nav-menu-lista a[href$="#auditar"]');
        if (enlace && enlace.hidden) return;
        document.querySelectorAll('details.nav-menu[open]').forEach(function (d) { d.open = false; });
        abrir();
    }
    window.addEventListener('hashchange', porEnlace);
    $('dlg-auditoria').addEventListener('close', function () {
        if (location.hash === '#auditar') history.replaceState(null, '', location.pathname + location.search);
    });
    porEnlace();
}
