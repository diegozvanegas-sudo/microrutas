// 📝 Revisión de descripciones de lotes (Mapa rápido; tablas lotes_desc_oficial y lotes_desc_revision, 0040). Reglas sin
// pantalla ni base: opciones, validar lo que se guarda, cuentas, lista filtrada y filas del Excel. Prueba: tests/revdesc.test.mjs
// Criterio acordado en el piloto (16/12/2026): ESTADO califica solo el texto (el dibujo va en «mapa»); una descripción vaga
// es 🔴 No coincide con descripción propuesta; un polígono APROX no es mapa oficial.

export var MAX_OBS = 2000, MAX_PROP = 3000;
export var ALERTAS = [
    { n: 0, ico: '🟢', texto: 'Sin alertas' },
    { n: 1, ico: '🟡', texto: 'Revisar' },
    { n: 2, ico: '🔴', texto: 'Prioridad' }
];
export var OPC = {
    dir_ok: [['si', 'Sí'], ['parcial', 'Parcial'], ['no', 'No']],
    area_ok: [['si', 'Sí'], ['no', 'No']],
    mapa: [['completo', 'Completo'], ['falta', 'Falta una parte'], ['sobra', 'Sobra una parte'], ['no_corresponde', 'No corresponde'], ['sin_oficial', 'Sin mapa oficial']],
    claridad: [['clara', 'Clara'], ['vaga', 'Vaga']],
    estado: [['coincide', '🟢 Coincide'], ['no_coincide', '🔴 No coincide'], ['campo', '🟡 Ir a campo']]
};
export function textoOpc(campo, v) { var o = (OPC[campo] || []).filter(function (x) { return x[0] === v; })[0]; return o ? o[1] : ''; }
export function alertaDe(n) { return ALERTAS[n] || ALERTAS[0]; }

// Las sugerencias cargadas como «PROPUESTO» se dan por confirmadas al guardar: se quita esa marca
var MARCA = /^\s*PROPUESTO(?:\s*\(confirmar\))?\s*:\s*/i;
export function sinMarca(s) { return String(s == null ? '' : s).replace(MARCA, ''); }
export function esPropuesta(rev) { return !!rev && !rev.estado; }

function valido(campo, v) { return v === '' || (OPC[campo] || []).some(function (x) { return x[0] === v; }); }
// Mismo texto sin fijarse en mayúsculas ni espacios
function igualTexto(a, b) { var n = function (s) { return limpio(s).replace(/\s+/g, ' ').toLowerCase(); }; return n(a) === n(b); }
function limpio(v) { return String(v == null ? '' : v).replace(/\r\n?/g, '\n').trim(); }

// d: lo del formulario { mr, dir_ok, area_ok, mapa, claridad, estado, obs, propuesta, oficial } → { fila } o { error, campo }
export function filaRevision(d) {
    var f = { mr: limpio(d.mr).toUpperCase(), dir_ok: limpio(d.dir_ok), area_ok: limpio(d.area_ok), mapa: limpio(d.mapa), claridad: limpio(d.claridad),
        estado: limpio(d.estado), obs: sinMarca(limpio(d.obs)), propuesta: sinMarca(limpio(d.propuesta)) };
    // La oficial copiada y sin cambios no es una propuesta
    var copiada = !!f.propuesta && igualTexto(f.propuesta, d.oficial);
    if (copiada) f.propuesta = '';
    if (!f.mr) return { error: 'Falta la microrruta.', campo: 'estado' };
    for (var k of ['dir_ok', 'area_ok', 'mapa', 'claridad', 'estado']) if (!valido(k, f[k])) return { error: 'Opción no válida en ' + k + '.', campo: k };
    if (!f.estado) return { error: 'Elija el ESTADO de la descripción: 🟢 Coincide, 🔴 No coincide o 🟡 Ir a campo.', campo: 'estado' };
    if (f.claridad === 'vaga' && f.estado === 'coincide') return { error: 'Una descripción vaga no coincide: márquela 🔴 No coincide y escriba la descripción propuesta.', campo: 'estado' };
    if (f.estado === 'no_coincide' && !f.propuesta) return { error: copiada ? 'La descripción propuesta quedó igual a la oficial: corríjala (qué es, entre qué calles, qué incluye y qué no).' : 'Si no coincide, escriba la descripción propuesta (qué es, entre qué calles, qué incluye y qué no).', campo: 'propuesta' };
    if (f.estado === 'campo' && !f.obs) return { error: 'Diga en Observaciones qué hay que mirar en campo.', campo: 'obs' };
    if (f.obs.length > MAX_OBS) return { error: 'Las observaciones pasan de ' + MAX_OBS + ' caracteres.', campo: 'obs' };
    if (f.propuesta.length > MAX_PROP) return { error: 'La descripción propuesta pasa de ' + MAX_PROP + ' caracteres.', campo: 'propuesta' };
    return { fila: f };
}

// Lo que se sugiere al abrir el formulario de una microrruta sin revisión: sin dibujo oficial → «Sin mapa oficial»
export function inicial(of, rev) {
    if (rev) return rev;
    return { mr: of.mr, dir_ok: '', area_ok: '', mapa: of && !of.npol ? 'sin_oficial' : '', claridad: '', estado: '', obs: '', propuesta: '' };
}

// Diferencia del área dibujada frente al contrato, en texto («−85 %»)
export function difArea(of) {
    if (!of || !of.area || of.area_dib == null || !of.npol) return '';
    var d = Math.round((of.area_dib - of.area) / of.area * 100);
    return (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d) + ' %';
}

// Resumen de una microrruta para la ficha y la lista: { clase, texto }
export function resumenDe(of, rev) {
    if (rev && rev.estado) return { clase: 'rd-' + rev.estado, texto: textoOpc('estado', rev.estado) + (rev.mapa ? ' · mapa: ' + textoOpc('mapa', rev.mapa).toLowerCase() : '') };
    var a = alertaDe(of ? of.alerta : 0);
    return { clase: 'rd-al' + a.n, texto: (esPropuesta(rev) ? 'Propuesta por confirmar · ' : 'Sin revisar · ') + a.ico + ' ' + a.texto };
}

// revs: { mr: fila } · oficiales: lista ligera [{ mr, cuadrilla, alerta, npol }]
export function cuentas(oficiales, revs, cuad) {
    var c = { total: 0, al: [0, 0, 0], coincide: 0, no_coincide: 0, campo: 0, sin: 0, propuestas: 0, sinMapa: 0 };
    (oficiales || []).forEach(function (o) {
        if (cuad && String(o.cuadrilla) !== String(cuad)) return;
        var r = revs[o.mr];
        c.total++; c.al[o.alerta] = (c.al[o.alerta] || 0) + 1;
        if (!o.npol) c.sinMapa++;
        if (r && r.estado) c[r.estado]++; else { c.sin++; if (r) c.propuestas++; }
    });
    c.revisadas = c.coincide + c.no_coincide + c.campo;
    return c;
}

// Cuadrillas que hay, en orden numérico
export function cuadrillas(oficiales) {
    var vistas = {};
    (oficiales || []).forEach(function (o) { if (o.cuadrilla) vistas[o.cuadrilla] = 1; });
    return Object.keys(vistas).sort(function (a, b) { return (Number(a) || 999) - (Number(b) || 999) || a.localeCompare(b); });
}

// f: { cuad, ver: 'pendientes'|'todas'|'rojo'|'no_coincide'|'campo'|'sinmapa', texto } · primero 🔴, luego 🟡 y 🟢; por microrruta
export function filtrar(oficiales, revs, f) {
    var q = String(f.texto || '').trim().toUpperCase().replace(/^LOTE\s*/, '');
    return (oficiales || []).filter(function (o) {
        var r = revs[o.mr], hecha = !!(r && r.estado);
        if (f.cuad && String(o.cuadrilla) !== String(f.cuad)) return false;
        if (q && o.mr.indexOf(q) === -1 && String(o.lote) !== q) return false;
        switch (f.ver) {
            case 'pendientes': return !hecha;
            case 'rojo': return !hecha && o.alerta === 2;
            case 'no_coincide': return hecha && r.estado === 'no_coincide';
            case 'campo': return hecha && r.estado === 'campo';
            case 'sinmapa': return !o.npol;
            default: return true;
        }
    }).sort(function (a, b) { return b.alerta - a.alerta || (a.mr < b.mr ? -1 : a.mr > b.mr ? 1 : 0); });
}

// Excel: encabezados y una fila por microrruta (completas: con descripción, dirección, texto del mapa…)
export var COLUMNAS = [
    ['Alerta sugerida', 15], ['Motivo de la alerta', 34], ['Cuadrilla', 9], ['Microrruta', 12], ['Lote', 8], ['Descripción oficial', 60], ['Dirección', 32],
    ['Área contrato m²', 11], ['Área dibujada m²', 11], ['Diferencia área', 10], ['Polígonos en el mapa', 10], ['Frecuencia', 9], ['Semana-día', 11],
    ['Observación de la BD', 28], ['Texto del mapa', 50], ['¿Dirección y calles coinciden?', 13], ['¿Área coincide?', 11], ['¿Mapa completo?', 14],
    ['Claridad del texto', 10], ['ESTADO de la descripción', 16], ['Observaciones', 40], ['Descripción propuesta', 60], ['Revisó', 16], ['Fecha', 11]
];
export function filasExcel(completas, revs) {
    return completas.slice().sort(function (a, b) { return (Number(a.cuadrilla) || 99) - (Number(b.cuadrilla) || 99) || b.alerta - a.alerta || (a.mr < b.mr ? -1 : 1); })
        .map(function (o) {
            var r = revs[o.mr] || {}, a = alertaDe(o.alerta), f = String(r.actualizado || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
            return [a.ico + ' ' + a.texto, o.motivo || '', o.cuadrilla || '', o.mr, o.lote || '', o.descripcion || '', o.direccion || '',
                o.area == null ? '' : Number(o.area), o.area_dib == null ? '' : Number(o.area_dib), difArea(o), o.npol || 0, o.frecuencia || '', o.prog || '',
                o.obs || '', o.texto_mapa || '', textoOpc('dir_ok', r.dir_ok), textoOpc('area_ok', r.area_ok), textoOpc('mapa', r.mapa),
                textoOpc('claridad', r.claridad), r.estado ? textoOpc('estado', r.estado) : (r.mr ? 'Propuesta por confirmar' : ''), r.obs || '', r.propuesta || '',
                r.quien || '', f ? f[3] + '/' + f[2] + '/' + f[1] : ''];
        });
}
