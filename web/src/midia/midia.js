// ☀️ Mi día: qué mostrar de cada sección, sin pantalla ni base (tests/midia.test.mjs). Los plazos son los de cada sección:
// visitas en subsanaciones/estado.js, recordatorios en mapa/recordatorios.js y PQR en pqr/plazo.js.
import { vencimientos, textoPlazo } from '../subsanaciones/vencimientos.js';
import { ordenar, textoMotivo } from '../mapa/recordatorios.js';
import { plazoPqr } from '../pqr/plazo.js';

export var TOPE = 6;
function dias(desde, hasta) { return Math.round((Date.parse(hasta + 'T00:00:00Z') - Date.parse(desde + 'T00:00:00Z')) / 864e5); }
// El día en Colombia de una hora de la base (en UTC, después de las 7 p. m. ya es «mañana»)
function diaBogota(v) {
    var t = String(v || '');
    if (!/T| \d/.test(t)) return t.slice(0, 10);
    var d = new Date(t);
    return isNaN(d) ? t.slice(0, 10) : d.toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
}
function nombreLote(lote, mr) { return lote ? 'Lote ' + lote : mr || 'Sin lote'; }
function bloque(titulo, href, filas, total, nada) { return { titulo: titulo, href: href, filas: filas.slice(0, TOPE), total: total == null ? filas.length : total, nada: nada }; }

// registros: como los da api.js (aRegistro). Lo que vence hoy o mañana va primero; lo ya vencido, contado en un renglón
export function deVisitas(registros) {
    var v = vencimientos(registros || []), aTiempo = v.detalle.filter(function (x) { return !x.p.descuento; }).sort(function (a, b) { return a.p.resta - b.p.resta; });
    var filas = aTiempo.map(function (x) {
        return { texto: nombreLote(x.r.LOTE, x.r.MICRORRUTA) + (x.cuad ? ' · C' + x.cuad : ''), detalle: textoPlazo(x), urgente: x.p.resta <= 1, href: 'subsanaciones.html?ver=' + encodeURIComponent(x.r.ID) };
    });
    var b = bloque('📋 Visitas por subsanar', 'subsanaciones.html', filas, null, 'Ninguna novedad suya por vencer.');
    if (v.total.descuento) b.nota = '💸 ' + v.total.descuento + (v.total.descuento === 1 ? ' ya pasó el plazo' : ' ya pasaron el plazo') + ' (para descuento).';
    return b;
}
export function deRecordatorios(filas, hoy) {
    return bloque('🔔 Recordatorios de lote', 'mapa_rapido.html', ordenar(filas || [], hoy).filter(function (r) { return ['vencido', 'hoy', 'pronto'].indexOf(r._plazo.estado) !== -1; }).map(function (r) {
        return { texto: nombreLote(r.lote, r.mr) + ' · ' + (r.texto || textoMotivo(r.motivo)), detalle: r._plazo.texto, urgente: r._plazo.estado !== 'pronto', href: 'mapa_rapido.html?lote=' + encodeURIComponent(r.lote_id) };
    }), null, 'Ninguno para estos días.');
}
var ORDEN = { manana: 0, '': 1, tarde: 2 };
export function dePendientes(filas, hoy) {
    return bloque('📌 Pendientes', 'pendientes.html', (filas || []).filter(function (p) { return !p.hecho && (!p.fecha || p.fecha <= hoy); }).sort(function (a, b) {
        return (a.fecha ? 0 : 1) - (b.fecha ? 0 : 1) || String(a.fecha || '').localeCompare(String(b.fecha || '')) || (ORDEN[a.momento || ''] || 0) - (ORDEN[b.momento || ''] || 0);
    }).map(function (p) {
        var d = p.fecha ? dias(p.fecha, hoy) : 0;
        return { texto: p.texto, detalle: !p.fecha ? 'Sin fecha' : d > 0 ? 'Atrasado ' + d + (d === 1 ? ' día' : ' días') : p.momento === 'manana' ? 'Hoy en la mañana' : p.momento === 'tarde' ? 'Hoy en la tarde' : 'Hoy', urgente: d > 0, href: 'pendientes.html' };
    }), null, 'Nada pendiente para hoy.');
}
// ¿La parada ya tiene visita? Misma regla de Subsanaciones: del mismo lote y del mismo corte, o hecha desde que se cargó
export function paradaRevisada(p, visitas) {
    var id = String(p.lote || '').trim().toUpperCase(), cargada = diaBogota(p.cargada);
    return (visitas || []).some(function (v) {
        if (v.tipo === 'OPERACION') return false;
        var mismo = /^\d+$/.test(id) ? String(+(v.lote || 0)) === String(+id) : String(v.microrruta || '').trim().toUpperCase() === id;
        return mismo && ((p.fecha_ejecucion && v.fecha_ejecucion === p.fecha_ejecucion) || String(v.fecha_visita || '') >= (cargada || '9'));
    });
}
export function dePreruta(paradas, visitas) {
    var por = {};
    (paradas || []).forEach(function (p) {
        var c = String(p.cuadrilla || ''), g = por[c] || (por[c] = { n: 0, faltan: [] });
        g.n++;
        if (!paradaRevisada(p, visitas)) g.faltan.push(p);
    });
    var filas = Object.keys(por).sort(function (a, b) { return a.localeCompare(b, 'es', { numeric: true }); }).filter(function (c) { return por[c].faltan.length; }).map(function (c) {
        var g = por[c], s = g.faltan[0].lote;
        return { texto: (c ? 'Cuadrilla ' + c : 'Pre-ruta') + ': ' + g.faltan.length + ' por revisar de ' + g.n, detalle: 'Sigue ' + nombreLote(/^\d+$/.test(s) ? s : '', s), href: 'subsanaciones.html' };
    });
    return bloque('🗺️ Pre-ruta', 'subsanaciones.html', filas, filas.length ? Object.keys(por).reduce(function (t, c) { return t + por[c].faltan.length; }, 0) : 0,
        (paradas || []).length ? 'Todos los lotes de la pre-ruta están revisados.' : 'No hay pre-ruta cargada.');
}
// 🛡 Solo el administrador (función admin_alertas, 0054). filas: { clase, texto, cuando }
export function deAlertas(filas) {
    var b = bloque('🛡 Avisos de seguridad', 'usuarios.html', (filas || []).map(function (a) {
        return { texto: a.texto, detalle: diaBogota(a.cuando).split('-').reverse().join('/'), urgente: a.clase !== 'tope', href: a.clase === 'tope' ? 'preguntar.html' : a.clase === 'borrados' ? 'subsanaciones.html' : 'usuarios.html' };
    }), null, 'Nada raro en los últimos 3 días.');
    if (b.total > TOPE) b.nota = 'Hay ' + (b.total - TOPE) + ' más.';
    return b;
}
// Los más viejos primero: son los que vencen antes
export function dePqr(filas, hoy) {
    return bloque('📝 PQR abiertos', 'pqr.html', (filas || []).slice().sort(function (a, b) { return String(a.fecha_pqr || '9').localeCompare(String(b.fecha_pqr || '9')); }).map(function (p) {
        var pl = plazoPqr(p, hoy);
        return { texto: (p.radicado ? 'PQR ' + p.radicado : p.nombre || 'PQR') + (p.direccion ? ' · ' + p.direccion : ''), detalle: pl ? pl.texto : 'Sin fecha', urgente: !!pl && pl.resta <= 1, href: 'pqr.html?buscar=' + encodeURIComponent(p.radicado || p.direccion || p.nombre || '') };
    }), null, 'No tiene PQR abiertos.');
}
