// 🕘 Historial de cambios y 🗑 papelera (tabla «cambios», 0050): de una fila de la base a palabras. No toca la pantalla.
var NOMBRES = {
    microrruta: 'Microrruta', lote: 'Lote', area_m2: 'Área m²', zona: 'Zona', cuadrilla: 'Cuadrilla', fecha_ejecucion: 'Fecha de ejecución', fecha_visita: 'Fecha de la visita',
    interventor: 'Interventor', observaciones: 'Observaciones', estado: 'Estado', fecha_subsanacion: 'Fecha de subsanación', observacion_subsanacion: 'Observación de la subsanación',
    evidencia: 'Evidencia', subsanado_por: 'Subsanado por', tipo: 'Tipo', fecha: 'Fecha', sector: 'Sector', area_descontar: 'Área (m²)'
};
// Salen solos de otros campos: contarlos sería decir dos veces lo mismo
var CALCULADOS = ['items_subsanados', 'cantidad_novedades'];
var TABLAS = { visitas: ['📋', 'Visita'], descuentos: ['💸', 'Descuento'], pqrs: ['📝', 'PQR'], revisiones: ['🚛', 'Revisión de LV o RyT'], requerimientos: ['📨', 'Requerimiento'] };
export function nombreTabla(t) { return (TABLAS[t] || ['📄', t]).join(' '); }

function valor(v) {
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) return 'vacío';
    if (Array.isArray(v)) return v.join(', ');
    if (typeof v === 'number') return v.toLocaleString('es-CO');
    var f = String(v).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return f ? f[3] + '/' + f[2] + '/' + f[1] : String(v);
}
function corto(s) { return s.length > 160 ? s.slice(0, 157) + '…' : s; }
function linea(nombre, a, b) { return { campo: nombre, antes: corto(valor(a)), despues: corto(valor(b)) }; }
// Un cambio → [{ campo, antes, despues }]. Las respuestas salen ítem por ítem; lo dibujado, sin detalle
export function detalleCambio(c) {
    var a = c.antes || {}, d = c.despues || {}, out = [];
    Object.keys(a).forEach(function (k) {
        if (CALCULADOS.indexOf(k) !== -1) return;
        if (k === 'respuestas') {
            var x = a[k] || {}, y = d[k] || {};
            Object.keys(Object.assign({}, x, y)).sort().forEach(function (it) { if (x[it] !== y[it]) out.push(linea(it, x[it], y[it])); });
        } else if (k === 'filas') {
            var n = (a[k] || []).length, m = (d[k] || []).length;
            out.push(n !== m ? linea('Lotes', n, m) : { campo: 'Lotes, dibujos o fotos', antes: '', despues: 'se corrigieron' });
        } else if (k === 'campos' || k === 'textos') out.push({ campo: k === 'textos' ? 'Textos del documento' : 'Datos del documento', antes: '', despues: 'se corrigieron' });
        else if (NOMBRES[k]) out.push(linea(NOMBRES[k], a[k], d[k]));
    });
    return out;
}
// Una fila borrada → qué era, en una línea
export function resumenBorrado(c) {
    var f = c.antes || {}, d = f.datos || {};
    var p = c.tabla === 'visitas' ? [f.id, f.lote && 'lote ' + f.lote, f.microrruta, f.fecha_visita && valor(f.fecha_visita), f.estado]
        : c.tabla === 'pqrs' ? ['ID ' + (f.radicado || 'sin radicado'), f.direccion, f.barrio]
            : c.tabla === 'descuentos' ? [(f.filas || []).map(function (x) { return x.lote ? 'lote ' + x.lote : x.mr; }).filter(Boolean).slice(0, 4).join(', ') || 'sin lotes', f.sector, f.fecha && valor(f.fecha)]
                : c.tabla === 'requerimientos' ? [d.radicado || 'sin radicado', d.asunto]
                    : [f.ruta, f.fecha && valor(f.fecha), f.novedad];
    return corto(p.filter(Boolean).join(' · '));
}
export function diasQueQuedan(cuando, ahora) { return Math.max(0, Math.ceil(30 - (ahora - Date.parse(cuando)) / 86400000)); }

// ¿La base ya tiene el historial (0050)? Se pregunta una vez por página
var hay = null;
export function hayHistorial(supabase) {
    if (!hay) hay = Promise.resolve(supabase.from('cambios').select('id').limit(1)).then(function (r) { return !r.error; }, function () { hay = null; return false; });
    return hay;
}
export async function leerCambios(supabase, tabla, id) {
    var r = await supabase.from('cambios').select('*').eq('tabla', tabla).eq('fila', String(id)).eq('accion', 'cambiar').order('cuando', { ascending: false }).limit(200);
    if (r.error) throw r.error;
    return r.data;
}
export async function leerPapelera(supabase) {
    var r = await supabase.from('cambios').select('*').eq('accion', 'borrar').is('restaurado', null).order('cuando', { ascending: false }).limit(500);
    if (r.error) throw r.error;
    return r.data;
}
export async function restaurar(supabase, cambio) {
    var r = await supabase.rpc('restaurar_borrado', { cambio: cambio });
    if (r.error) throw r.error;
    return r.data;
}
