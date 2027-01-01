// Datos de la ficha del lote para mapa_rapido.html (su código está en la misma página). Junta lo que cada sección deja en
// el equipo y, si hay sesión, lo más nuevo de la base; lo deja en window.FichaLote para que la ficha lo pinte, y avisa
// con el evento «ficha-datos» cuando llega lo de la base (la ficha abierta se vuelve a pintar).
//   Copias del equipo: subsanaciones_cache (visitas), mapa_reportes (o, si aún no hay, cruce_reportes), mapa_descuentos
//   (o, si aún no hay, descuentos_lista), req_historial, pqr_cache, oz_propuesta_lotes (🛣️ Programación por cercanía)
//   y mapa_auditorias (sin señal)
//   Base (con sesión): reportes_ejecucion (75 días, solo lo nuevo; todo una vez al día), descuentos (igual) y auditorias_zv
import { iniciarToastEncima } from '../toast_encima.js';
import { leerCopia } from '../visitas_copia.js';
import { supabase, configurado } from '../supabase.js';
import { infoLote, chipReporte, htmlAvisos, htmlMas, resumenAvisos } from './ficha.js';
import { encuadre, urlEarth, kmlLote, alturaTerreno } from './earth.js';
import { mezclarPuntos } from './especiales.js';
import { mezclarCriticos, claveFija, nuevoIdCritico, textoCritico, deFilaCritico, guardarCriticoNuevo } from './criticos.js';
import { crucesDelTexto, lugarDelTexto, quitarLejanos, ordenarEsquinas, geoLimpia, geoVacia, centroGeo, deFilaTramo, nombreTipo, textoZona } from '../tramos/tramos.js';
import { crearProgBase } from '../programacion_base.js';
import { enInstalacion } from '../secciones.js';
import { estiloInstalacion } from '../sesion.js';
import { enSN } from './cola_sn.js';
import { crearRapido } from './rapido.js';
import * as filtroTramos from './tramos_filtro.js';
import { crearDefecto } from './defecto.js';
import { pideCompleto, marcaDe, mezclar as mezclarAud, TOPE as TOPE_AUD } from './base_local.js';
import { plan as planDelta, aplicar as aplicarDelta, porPartes } from '../delta.js';
import './rapido.css';
import { lenteModos } from '../lente.js';

iniciarToastEncima();
lenteModos(document.getElementById('chips'));

function leer(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
function hoy() { var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }

var base = { reportes: null, descuentos: null, auditorias: null };
function fuentes() {
    var c = leerCopia() || {};
    // Pre-ruta: la de la base (copia en subsanaciones_cache.rutas) y la de este equipo (subsanaciones_rutas)
    var rutas = (c.rutas || []).map(function (r) { return { id: r.lote, fecha: r.fecha, cuad: r.cuadrilla }; });
    leer('subsanaciones_rutas', []).forEach(function (r) { (r.paradas || []).forEach(function (p) { rutas.push({ id: p.id, fecha: p.fecha, cuad: r.cuad }); }); });
    return {
        visitas: c.registros || [], items: c.items || [], itemsOp: c.itemsOperacion || [], rutas: rutas,
        reportes: base.reportes || reportesEnEquipo(),
        descuentos: base.descuentos || descuentosEnEquipo(),
        auditorias: base.auditorias || leer('mapa_auditorias', []),
        requerimientos: leer('req_historial', []),
        pqrs: leer('pqr_cache', []),
        propuesta: leer('oz_propuesta_lotes', null)
    };
}
// La copia del equipo se lee de nuevo en cada ficha (es rápido): así se ve lo recién guardado en otra pestaña
window.FichaLote = {
    info: function (lote) { return infoLote(lote, fuentes(), hoy()); },
    chipReporte: chipReporte, htmlAvisos: htmlAvisos, htmlMas: htmlMas, resumenAvisos: resumenAvisos,
    // 🌎 Vista 3D en Google Earth (enlace y KML con vuelo alrededor del lote)
    encuadre: encuadre, urlEarth: urlEarth, kmlLote: kmlLote, alturaTerreno: alturaTerreno
};
window.dispatchEvent(new Event('ficha-lista'));

// ⚡ Acciones rápidas de la ficha sin salir del mapa (rapido.js): ✅ sin novedad (uno o varios), ➕ pre-ruta, ✓ subsanar con
// evidencia y ✅ sin novedad en rutas LV/RyT y tramos. La página las llama desde los botones de la ficha y repinta con los
// eventos «subs-cambio» y «tramos-cambio».
window.MapaRapido = crearRapido(supabase, configurado);
window.dispatchEvent(new Event('rapido-lista'));
// ⭐ Configuración por defecto (defecto.js): la página la abre con su botón y, lista, la trae de la cuenta
window.MapaDefecto = crearDefecto(supabase, configurado);
window.dispatchEvent(new Event('defecto-lista'));

// ⚙️ Esta instalación (0031): el mapa no pide sesión, así que lee lo apagado con config_instalacion (abierta a todos) y
// esconde los enlaces y botones a esas secciones (⚠️ ✅ 📋 📝, los de la ficha…). Primero lo último guardado en el equipo,
// para que no se vean un momento; sin señal se queda con eso. Si el mapa mismo está apagado, se tapa con un aviso.
var CLAVE_INST = 'instalacion_apagadas';
function aplicarInstalacion(apagadas) {
    estiloInstalacion(apagadas);
    var tapa = document.getElementById('sp-mapa-apagado');
    if (enInstalacion(apagadas, 'mapa')) { if (tapa) tapa.remove(); return; }
    if (tapa) return;
    tapa = document.createElement('div');
    tapa.id = 'sp-mapa-apagado';
    tapa.setAttribute('role', 'alert');
    tapa.style.cssText = 'position:fixed;inset:0;z-index:5000;display:flex;align-items:center;justify-content:center;padding:16px;background:var(--bg,#f4f6f5)';
    tapa.innerHTML = '<div style="max-width:520px;padding:24px 20px;background:#fff;border:1px solid #dfe7e3;border-radius:14px;text-align:center;line-height:1.5">' +
        '<h2 style="margin:0 0 8px;font-size:19px">🔒 El mapa no está disponible aquí</h2>' +
        '<p style="margin:0;color:#5b6b64">Esta sección está apagada en esta instalación de la app. El administrador la puede encender en 👥 Usuarios → ⚙️ Esta instalación.</p></div>';
    document.body.appendChild(tapa);
}
aplicarInstalacion(leer(CLAVE_INST, []));
if (configurado && supabase) {
    supabase.rpc('config_instalacion').then(function (r) {
        if (r.error || !r.data) return;   // base sin 0031 o sin señal: se queda como estaba
        var ap = Array.isArray(r.data.apagadas) ? r.data.apagadas : [];
        try { localStorage.setItem(CLAVE_INST, JSON.stringify(ap)); } catch (e) {}
        aplicarInstalacion(ap);
    }, function () {});
}

// ⭐ Puntos de las operaciones especiales puestos a mano (tabla puntos_especiales, 0029): los mismos en todos los equipos.
// Sin sesión o sin señal responde { ok: false } y el mapa los deja en el equipo como pendientes, para subirlos después.
async function conSesion() {
    if (!configurado || !supabase) return false;
    try { var s = await supabase.auth.getSession(); return !!(s.data && s.data.session); } catch (e) { return false; }
}
// La ficha lo lee antes de decir «Sin visitas»: null mientras se pregunta, false sin sesión.
window.mapaHaySesion = null;
conSesion().then(function (ok) {
    window.mapaHaySesion = !!ok;
    window.dispatchEvent(new Event('ficha-datos'));
});
window.PuntosEspeciales = {
    mezclar: mezclarPuntos,
    // → { ok, puntos: { CLAVE: { p: [lat, lon], hora } } }
    leer: async function () {
        if (!(await conSesion())) return { ok: false };
        var r = await supabase.from('puntos_especiales').select('clave, lat, lon, actualizado');
        if (r.error) return { ok: false, error: r.error.message };
        var puntos = {};
        r.data.forEach(function (x) { puntos[x.clave] = { p: [x.lat, x.lon], hora: Date.parse(x.actualizado) || 0 }; });
        return { ok: true, puntos: puntos };
    },
    guardar: async function (clave, nombre, lat, lon) {
        if (!(await conSesion())) return { ok: false };
        var s = await supabase.auth.getSession();
        var r = await supabase.from('puntos_especiales').upsert({ clave: clave, nombre: nombre || '', lat: lat, lon: lon, usuario: s.data.session.user.id, actualizado: new Date().toISOString() }, { onConflict: 'clave' });
        return r.error ? { ok: false, error: r.error.message } : { ok: true };
    },
    borrar: async function (clave) {
        if (!(await conSesion())) return { ok: false };
        var r = await supabase.from('puntos_especiales').delete().eq('clave', clave);
        return r.error ? { ok: false, error: r.error.message } : { ok: true };
    }
};
window.dispatchEvent(new Event('especiales-lista'));

// 🗑 Puntos críticos agregados en los recorridos y su descripción (tabla puntos_criticos, 0033): los mismos en todos los
// equipos. Sin sesión o sin señal responde { ok: false } y el mapa los deja pendientes en el equipo
window.PuntosCriticos = {
    mezclar: mezclarCriticos, claveFija: claveFija, nuevoId: nuevoIdCritico, texto: textoCritico,
    // → { ok, filas: { id: fila } }
    leer: async function () {
        if (!(await conSesion())) return { ok: false };
        var r = await supabase.from('puntos_criticos').select('id, nombre, direccion, zona, descripcion, lat, lon, origen, quitado, actualizado');
        if (r.error) return { ok: false, error: r.error.message };
        var filas = {};
        r.data.forEach(function (x) { filas[x.id] = deFilaCritico(x); });
        return { ok: true, filas: filas };
    },
    guardar: async function (p) {
        if (!(await conSesion())) return { ok: false };
        var s = await supabase.auth.getSession();
        // masNuevo: la base tenía uno más nuevo y ese es el que queda
        var r = await guardarCriticoNuevo(supabase, p, s.data.session.user.id);
        return r.error ? { ok: false, error: r.error.message } : r;
    }
};
window.dispatchEvent(new Event('criticos-lista'));

// 🚶 Tramos a revisar (tabla tramos_revisar, 0034; se anotan en tramos.html): el mapa los ubica y los dibuja, y solo
// cambia su dibujo (geo). Sin sesión o sin señal responde { ok: false } y el mapa deja el dibujo pendiente en el equipo
window.TramosRevisar = {
    enCola: function (id) { return enSN(localStorage, 'tramo', id); },
    cruces: crucesDelTexto, lugar: lugarDelTexto, lejanos: quitarLejanos, ordenar: ordenarEsquinas, limpia: geoLimpia, vacia: geoVacia, centro: centroGeo, tipo: nombreTipo, zona: textoZona,
    filtro: filtroTramos,   // 🚶 filtro por zona y tramo por tramo (src/mapa/tramos_filtro.js)
    // → { ok, tramos: [tramo] } los pendientes (y el pedido por id aunque ya esté revisado)
    leer: async function (id) {
        if (!(await conSesion())) return { ok: false };
        var cols = 'id, fecha, zona, tramo, tipo, estado, hallazgos, companero, menciones, admin, nota, mensaje, geo, quitado, actualizado';
        var r = await supabase.from('tramos_revisar').select(cols).eq('quitado', false).eq('estado', 'pendiente').limit(500);
        if (r.error) return { ok: false, error: r.error.message };
        // Los marcados «Sin novedad» sin señal ya no salen como pendientes, aunque la base todavía no lo sepa
        var tramos = r.data.map(deFilaTramo).filter(function (t) { return !enSN(localStorage, 'tramo', t.id); });
        if (id && !tramos.some(function (t) { return t.id === id; })) {
            var u = await supabase.from('tramos_revisar').select(cols).eq('id', id).maybeSingle();
            if (!u.error && u.data && !u.data.quitado) tramos.push(deFilaTramo(u.data));
        }
        return { ok: true, tramos: tramos };
    },
    guardarGeo: async function (id, geo) {
        if (!(await conSesion())) return { ok: false };
        var s = await supabase.auth.getSession();
        var r = await supabase.from('tramos_revisar').update({ geo: geoLimpia(geo), usuario: s.data.session.user.id, actualizado: new Date().toISOString() }).eq('id', id);
        return r.error ? { ok: false, error: r.error.message } : { ok: true };
    }
};
window.dispatchEvent(new Event('tramos-lista'));

// Lo más nuevo de la base (solo si ya hay sesión en este equipo; el mapa no pide entrar). Es para la ficha del lote:
// se pide cuando el mapa ya se ve (no le quita señal al fondo ni a los lotes al abrir) y no en 🧹 Aseo, que no muestra
// lotes; si se pasa a 🌿 Césped o 🔀 Todo (evento «mapa-modo» de la página), se pide entonces. Mientras, la ficha usa la copia.
// Las auditorías bajan solo lo que cambió (src/mapa/base_local.js). Los descuentos y los reportes también (src/delta.js).
// Al guardar un descuento o un reporte se escribe actualizado. La copia del mapa es mapa_descuentos y mapa_reportes
// (75 días, sin el texto): descuentos_lista y cruce_reportes son de las otras páginas y no se pisan. Una vez al día se
// baja todo, por los borrados. Los reportes los ve todo el equipo, así que su marca no es de una cuenta.
var COLS_AUD = 'id, quincena, microrruta, lote, novedad, ac, decision, novedad_final, actualizado';
var COLS_DESC = 'id, tipo, fecha, estado, filas, actualizado';
var USUARIO_EQUIPO = 'todos';
function reportesEnEquipo() {
    var propios = leer('mapa_reportes', null);
    return Array.isArray(propios) ? propios : leer('cruce_reportes', []);
}
function filaReporte(f) {
    var fecha = String(f.fecha || '').slice(0, 10);
    var cuad = String(f.cuadrilla != null ? f.cuadrilla : (f.cuad != null ? f.cuad : ''));
    return { id: fecha + '|' + cuad, fecha: fecha, cuad: cuad, items: f.items || [], actualizado: f.actualizado || '' };
}
function reportesDeLaBase() {
    var marca = leer('mapa_reportes_marca', null), dia = hoy();
    var copia = leer('mapa_reportes', null);
    var corte = new Date(Date.now() - 75 * 864e5).toISOString().slice(0, 10);
    var lista = (Array.isArray(copia) ? copia.map(filaReporte) : []).filter(function (f) { return f.fecha >= corte; });
    var p = planDelta(marca, USUARIO_EQUIPO, dia, lista);
    return porPartes(function (a, b) {
        var q = supabase.from('reportes_ejecucion').select('fecha, cuadrilla, items, actualizado').gte('fecha', corte).order('actualizado').order('fecha').order('cuadrilla').range(a, b);
        if (!p.completo) q = q.gte('actualizado', p.desde);
        return q.then(function (r) {
            if (r.error) throw r.error;
            return r.data;
        });
    }).then(function (filas) {
        var ap = aplicarDelta(lista, (filas || []).map(filaReporte), p.completo, marca, USUARIO_EQUIPO, dia, 'id');
        var guardada = true;
        try { localStorage.setItem('mapa_reportes', JSON.stringify(ap.filas)); } catch (e) { guardada = false; }
        try {
            if (guardada && ap.marca) localStorage.setItem('mapa_reportes_marca', JSON.stringify(ap.marca));
            else localStorage.removeItem('mapa_reportes_marca');
        } catch (e) { /* sin espacio: la próxima vez se baja todo */ }
        return { data: ap.filas };
    }).catch(function (e) { return { error: e }; });
}
function descuentosEnEquipo() {
    var propios = leer('mapa_descuentos', null);
    return Array.isArray(propios) ? propios : leer('descuentos_lista', []);
}
function descuentosDeLaBase(uid) {
    var marca = leer('mapa_descuentos_marca', null), dia = hoy(), copia = leer('mapa_descuentos', null);
    var lista = Array.isArray(copia) ? copia : [];
    var p = planDelta(marca, uid, dia, lista);
    return porPartes(function (a, b) {
        var q = supabase.from('descuentos').select(COLS_DESC).order('actualizado').order('id').range(a, b);
        if (!p.completo) q = q.gte('actualizado', p.desde);
        return q.then(function (r) {
            if (r.error) throw r.error;
            return r.data;
        });
    }).then(function (filas) {
        var ap = aplicarDelta(lista, filas, p.completo, marca, uid, dia, 'id');
        var guardada = true;
        try { localStorage.setItem('mapa_descuentos', JSON.stringify(ap.filas)); } catch (e) { guardada = false; }
        try {
            if (guardada && ap.marca) localStorage.setItem('mapa_descuentos_marca', JSON.stringify(ap.marca));
            else localStorage.removeItem('mapa_descuentos_marca');
        } catch (e) { /* sin espacio: la próxima vez se baja todo */ }
        return { data: ap.filas };
    }).catch(function (e) { return { error: e }; });
}
function auditoriasDeLaBase(uid) {
    var marca = leer('mapa_auditorias_marca', null), dia = hoy(), copia = leer('mapa_auditorias', null);
    var completo = pideCompleto(marca, uid, dia) || !Array.isArray(copia);
    // De a 1.000 (lo que entrega Supabase), de la más nueva a la más vieja, hasta TOPE_AUD
    return porPartes(function (a, b) {
        if (a >= TOPE_AUD) return [];
        var q = supabase.from('auditorias_zv').select(COLS_AUD).order('actualizado', { ascending: false }).order('id').range(a, b);
        if (!completo) q = q.gte('actualizado', marca.desde);
        return q.then(function (r) { if (r.error) throw r.error; return r.data; });
    }).then(function (filas) { return { data: filas }; }, function (e) { return { error: e }; }).then(function (r) {
        if (r.error) return r;
        var filas = completo ? r.data : mezclarAud(copia, r.data, TOPE_AUD);
        var guardada = true;
        try { localStorage.setItem('mapa_auditorias', JSON.stringify(filas)); } catch (e) { guardada = false; /* sin espacio: queda en memoria */ }
        var desde = marcaDe(filas) || (marca && marca.desde);
        try {
            if (guardada && desde) localStorage.setItem('mapa_auditorias_marca', JSON.stringify({ desde: desde, usuario: uid, completo: completo ? dia : marca.completo }));
            else localStorage.removeItem('mapa_auditorias_marca');   // sin copia completa: la próxima vez se baja todo
        } catch (e) { /* nada */ }
        return { data: filas };
    });
}
var pedidaBase = false, llegaron = {};
async function deLaBase() {
    if (pedidaBase || !configurado || !supabase) return;
    if (window.MantoVerde) return;   // Manto Verde no muestra reportes, descuentos ni auditorías
    if (leer('rapido_modo', 'todo') === 'aseo') return;   // se pide al pasar a césped o todo
    pedidaBase = true;
    try {
        var s = await supabase.auth.getSession();
        if (!s.data || !s.data.session) { if (s.error) pedidaBase = false; return; }
        var uid = s.data.session.user.id;
        var fuentes = { reportes: reportesDeLaBase, descuentos: descuentosDeLaBase, auditorias: auditoriasDeLaBase };
        var faltan = Object.keys(fuentes).filter(function (k) { return !llegaron[k]; });
        var r = await Promise.all(faltan.map(function (k) { return fuentes[k](uid); }));
        var cambio = false, fallo = false;
        // Supabase devuelve { error } sin lanzar: lo que falló se vuelve a pedir al volver la señal, lo que llegó no
        r.forEach(function (x, i) {
            if (x.error) { fallo = true; return; }
            base[faltan[i]] = x.data; llegaron[faltan[i]] = true; cambio = true;
        });
        if (fallo) pedidaBase = false;
        if (cambio) window.dispatchEvent(new Event('ficha-datos'));
    } catch (e) { pedidaBase = false; /* sin señal: queda lo del equipo y se vuelve a intentar al volver la señal */ }
}
function cuandoSeVea(fn) {
    // Tras cargar la página, un momento más y cuando el celular esté desocupado (máximo 1,5 s de espera extra)
    var ir = function () { setTimeout(function () { if (window.requestIdleCallback) window.requestIdleCallback(fn, { timeout: 1500 }); else fn(); }, 800); };
    if (document.readyState === 'complete') ir(); else window.addEventListener('load', ir, { once: true });
}
// ✏️ Partes dibujadas de los lotes (en Manto Verde lo carga la página)
function dibujosDelEquipo() {
    if (!window.MantoVerde && window.MapaDibujo && leer('rapido_modo', 'todo') !== 'aseo') import('./manto_dibujo_ui.js').catch(function () { /* sin señal: se pide al revisar */ });
}
cuandoSeVea(function () { deLaBase(); dibujosDelEquipo(); });
window.addEventListener('mapa-modo', function (e) { if (e.detail !== 'aseo') { deLaBase(); dibujosDelEquipo(); } });
window.addEventListener('online', deLaBase);

// La programación del mes (⭐ Especiales y «qué día le toca») sale de la base (programaciones, 0030): si llega una más
// nueva que la del equipo, la página la vuelve a leer
if (configurado && supabase) crearProgBase(supabase).sincronizar().then(function (r) { if (r.cambio) window.dispatchEvent(new Event('programacion-cambio')); });
