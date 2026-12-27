// ☀️ mi_dia.html: qué vence hoy y qué sigue, en una sola página. Solo lee; cada línea abre la sección donde se resuelve.
// Lo que la persona no puede abrir no se pide ni sale. Las reglas están en midia.js.
import '../diario/estilos.css';
import './estilos.css';
import { iniciarEncabezado } from '../encabezado.js';
import { supabase, configurado } from '../supabase.js';
import { asegurarSesion, cerrarSesion, aplicarPermisos, permitida } from '../sesion.js';
import { esc, hoy, fechaLarga } from '../diario/comun.js';
import { textoError } from '../errores.js';
import { LLAVE_PUBLICA, estadoAvisos, activarAvisos, quitarAvisos } from '../avisos.js';
import { aRegistro } from '../api.js';
import { fijarItems } from '../subsanaciones/estado.js';
import { deVisitas, deRecordatorios, dePendientes, dePreruta, dePqr, deAlertas } from './midia.js';

var $ = function (id) { return document.getElementById(id); };
var usuario = null, pedido = 0, admin = false;

function datos(r) { if (r.error) throw r.error; return r.data || []; }
async function visitas() {
    var r = await Promise.all([supabase.from('items').select('tipo, nombre, activo, orden').order('orden'),
        supabase.from('visitas').select('*').eq('creado_por', usuario.id).eq('estado', 'PENDIENTE').order('fecha_visita', { ascending: false }).limit(1000)]);
    var items = datos(r[0]), activos = function (t) { return items.filter(function (i) { return i.tipo === t && i.activo; }).map(function (i) { return i.nombre; }); };
    fijarItems(activos('EJECUCION'), activos('OPERACION'));
    return deVisitas(datos(r[1]).map(aRegistro));
}
async function preruta() {
    var paradas = datos(await supabase.from('rutas').select('lote, cuadrilla, fecha_ejecucion, cargada, orden').eq('usuario', usuario.id).order('cuadrilla').order('orden').order('id').limit(1000));
    if (!paradas.length) return dePreruta([], []);
    var fechas = paradas.map(function (p) { return p.fecha_ejecucion || String(p.cargada || '').slice(0, 10); }).filter(Boolean).sort();
    return dePreruta(paradas, datos(await supabase.from('visitas').select('tipo, lote, microrruta, fecha_visita, fecha_ejecucion').gte('fecha_visita', fechas[0] || hoy()).limit(1000)));
}
// [clave de la sección, título si falla, cómo se arma]
var BLOQUES = [
    ['subsanaciones', '📋 Visitas por subsanar', visitas],
    ['subsanaciones', '🗺️ Pre-ruta', preruta],
    ['pendientes', '📌 Pendientes', async function () { return dePendientes(datos(await supabase.from('pendientes').select('texto, fecha, momento, hecho').eq('usuario', usuario.id).eq('hecho', false).limit(500)), hoy()); }],
    ['mapa', '🔔 Recordatorios de lote', async function () { return deRecordatorios(datos(await supabase.from('lotes_recordatorios').select('lote_id, mr, lote, motivo, texto, fecha_limite, estado, creado').eq('estado', 'pendiente').limit(500)), hoy()); }],
    ['pqr', '📝 PQR abiertos', async function () { return dePqr(datos(await supabase.from('pqrs').select('radicado, nombre, direccion, fecha_pqr').eq('usuario', usuario.id).eq('estado', 'abierto').limit(500)), hoy()); }]
];
// Sin la función en la base (0054) no sale nada
async function alertas() {
    var r = await supabase.rpc('admin_alertas');
    if (r.error && (r.error.code === 'PGRST202' || r.error.code === '42883')) return '';
    return html(deAlertas(datos(r)));
}
function html(b) {
    return '<section class="tarjeta md-bloque"><h2>' + b.titulo + ' <span class="sub">' + (b.total || '') + '</span></h2>' +
        (b.filas.length ? b.filas.map(function (f) {
            return '<a class="md-fila' + (f.urgente ? ' urgente' : '') + '" href="' + esc(f.href) + '"><span class="md-texto">' + esc(f.texto) + '</span><span class="md-det">' + esc(f.detalle) + '</span></a>';
        }).join('') : '<div class="sub">' + esc(b.nada) + '</div>') +
        (b.nota ? '<div class="md-nota">' + esc(b.nota) + '</div>' : '') +
        '<a class="md-ver" href="' + esc(b.href) + '">Abrir ›</a></section>';
}
var REINTENTAR = '<button type="button" class="secundario" data-reintentar>↻ Reintentar</button>';
function fallo(titulo, e) { return '<section class="tarjeta md-bloque"><h2>' + titulo + '</h2><div class="md-error">No se pudo leer: ' + esc(textoError(e)) + '.</div>' + REINTENTAR + '</section>'; }
async function pintar() {
    var este = ++pedido;
    $('md-fecha').textContent = fechaLarga(hoy());
    $('estado').hidden = false; $('estado').textContent = 'Cargando…';
    // Cada bloque por aparte: si uno falla, los otros igual salen
    var fallas = [];
    var partes = await Promise.all(BLOQUES.filter(function (b) { return permitida(b[0]); }).map(function (b) { return b[2]().then(html, function (e) { fallas.push(e); return fallo(b[1], e); }); }));
    // Aparte de los bloques: no cuenta para el aviso de «no se pudo leer nada»
    var seguridad = admin ? await alertas().catch(function (e) { return fallo('🛡 Avisos de seguridad', e); }) : '';
    if (este !== pedido) return;
    $('estado').hidden = true;
    // Si no se pudo leer nada, un solo aviso en vez del mismo error en cada tarjeta
    if (partes.length > 1 && fallas.length === partes.length) partes = [fallo('⚠ No se pudo leer su día', fallas[0])];
    $('md-bloques').innerHTML = seguridad + partes.join('') || '<div class="sub">No tiene secciones con tareas.</div>';
}
// 🔔 Avisos de cada mañana en este equipo. Sin la llave o sin la tabla (0051) no sale nada
async function iniciarAvisos() {
    var dep = { supabase: supabase, w: window, llave: LLAVE_PUBLICA }, activo = false, b = $('btn-avisos');
    async function ver(texto) {
        var e = await estadoAvisos(dep).catch(function () { return 'no'; });
        activo = e === 'activo';
        $('md-avisos').hidden = e === 'no';
        b.textContent = activo ? '🔕 Quitar los avisos' : '🔔 Avisarme cada mañana';
        $('md-avisos-txt').textContent = texto || (activo ? 'Este equipo recibe el aviso de lunes a sábado.' : 'Cuántas cosas tiene pendientes, sin nombres ni direcciones.');
    }
    b.onclick = async function () {
        var texto = '';
        b.disabled = true;
        try { await (activo ? quitarAvisos : activarAvisos)(dep); } catch (e) { texto = '⚠ ' + textoError(e); }
        await ver(texto);
        b.disabled = false;
    };
    await ver();
}

async function arrancar() {
    iniciarEncabezado();
    if (!configurado) { $('estado').textContent = 'Falta la conexión con Supabase (.env).'; return; }
    usuario = await asegurarSesion(supabase);
    var salir = $('btn-salir');
    salir.hidden = false; salir.title = 'Cerrar sesión de ' + usuario.email;
    salir.onclick = function () { cerrarSesion(supabase); };
    $('btn-recargar').onclick = pintar;
    $('md-bloques').addEventListener('click', function (ev) { if (ev.target.closest('[data-reintentar]')) pintar(); });
    admin = !!(await aplicarPermisos(supabase, usuario)).admin;
    await pintar();
    iniciarAvisos();
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') pintar(); });
}
arrancar();
