// Ficha del lote del mapa rápido (src/mapa/ficha.js): lo que cada sección sabe del lote, con datos inventados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { infoLote, chipReporte, htmlAvisos, htmlMas, resumenAvisos, iso, corto } from '../src/mapa/ficha.js';

function hace(n) { var d = new Date(); d.setDate(d.getDate() - n); return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
function hoyIso() { var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
var ITEMS = ['PLATEO', 'BARRIDO: BARRIDO DEL LOTE Y LIMPIEZA DE ZONAS', 'SECTORES SIN INTERVENIR'];
function visita(id, dias, estado, enNo, mr, lote) {
    var r = { ID: id, MICRORRUTA: mr || 'Z2CC0278', LOTE: lote || '498', 'FECHA DE LA VISITA': hace(dias), ESTADO: estado, 'OBSERVACIONES NOVEDADES': '', TIPO: 'EJECUCIÓN' };
    ITEMS.forEach(function (i) { r[i] = (enNo || []).indexOf(i) !== -1 ? 'NO' : 'SI'; });
    return r;
}
var FUENTES = {
    items: ITEMS, itemsOp: [],
    visitas: [visita('SUB-1', 2, 'PENDIENTE', ['SECTORES SIN INTERVENIR']), visita('SUB-2', 9, 'PENDIENTE', ['BARRIDO: BARRIDO DEL LOTE Y LIMPIEZA DE ZONAS']),
        visita('SUB-3', 30, 'SUBSANADO'), visita('SUB-9', 1, 'PENDIENTE', ['PLATEO'], 'Z2CC0001', '1')],
    reportes: [{ fecha: '2026-11-03', cuad: '4', items: [{ mr: 'Z2CC0278', lote: '498' }] }, { fecha: '2026-11-17', cuad: '4', items: [{ mr: 'Z2cc278', lote: '' }] },
        { fecha: '2026-11-18', cuad: '4', items: [{ mr: 'Z2CC0001', lote: '1' }] }],
    descuentos: [{ id: 'd1', tipo: 'cerramiento', fecha: '2026-11-13', estado: 'emitido', filas: [{ mr: 'Z2CC0278', lote: '498', areaBase: 17748, areaDescontar: 176 }] }],
    auditorias: [{ quincena: 'Q1 C4', microrruta: 'Z2CC0278', lote: '498', novedad: 'PENDIENTE; Bordeo sin realizar', ac: 'COMPLETO', decision: null, actualizado: '2026-11-10' },
        { quincena: 'Q2 C4', microrruta: 'Z2CC0278', lote: '498', novedad: 'SN', ac: 'COMPLETO', decision: 'APROBADA', actualizado: '2026-11-18' }],
    requerimientos: [{ radicado: 'EVM-2026-0045', fecha: '2026-11-15', estado: 'Enviado', asunto: 'Sectores sin intervenir', novedades: [{ micro: 'Z2CC0278', lote: '498' }] }],
    pqrs: [{ radicado: '441181', fecha_pqr: '2026-11-12', estado: 'abierto', queja: 'El cerro el volador lote 498 no lo cortan', visita: {} },
        { radicado: '441200', fecha_pqr: '2026-11-12', estado: 'abierto', queja: 'Parque del lote 4980', visita: {} }],
    propuesta: { mes: '2026-11', lotes: { 'Z2CC0278|498': [{ q: 1, fecha: '2026-11-03', n: 2, total: 5, km: 1.24, vecinos: ['497', '502'] }] } }
};

test('ficha: junta lo de cada sección para el lote y nada de otros lotes', () => {
    var i = infoLote({ mr: 'Z2CC0278', lote: '498' }, FUENTES, '2026-11-19');
    assert.deepEqual(i.pendientes.map((p) => p.id), ['SUB-1', 'SUB-2']);
    assert.deepEqual(i.visitas.map((v) => v.id), ['SUB-1', 'SUB-2', 'SUB-3']);
    // Plazos: sectores sin intervenir 5 días (visita hace 2 → quedan 3); barrido el mismo día (hace 9 → vencido)
    assert.equal(i.pendientes[0].plazo.resta, 3);
    assert.ok(i.pendientes[1].plazo.descuento);
    assert.equal(i.pendientes[0].items[0].plazo, 'Plazo: 5 días');
    // El reporte más reciente que lo trae: el del 17 nombra la microrruta sin lote y cuenta (se reporta la microrruta completa);
    // el del 18 es de otra microrruta
    assert.deepEqual(i.reporte, { fecha: '2026-11-17', cuad: '4', dias: 2, origen: 'cruce' });
    assert.equal(i.areaDescontada, 176);
    assert.equal(i.auditoria.quincena, 'Q2 C4');
    assert.deepEqual(i.auditoria.novedades, [], 'la última auditoría (aprobada, SN) no tiene novedad');
    assert.equal(i.requerimientos[0].radicado, 'EVM-2026-0045');
    assert.deepEqual(i.pqrs.map((p) => p.radicado), ['441181'], '«lote 4980» no es el lote 498');
    assert.equal(i.propuesta[0].n, 2);
});

test('ficha: un lote sin número se busca por su microrruta', () => {
    var i = infoLote({ mr: 'Z2CC0278', lote: 'NA' }, Object.assign({}, FUENTES, { visitas: [visita('SUB-7', 3, 'PENDIENTE', ['PLATEO'], 'Z2CC0278', 'NA')] }), '2026-11-19');
    assert.deepEqual(i.pendientes.map((p) => p.id), ['SUB-7']);
    assert.equal(i.reporte.fecha, '2026-11-17');
    var vacio = infoLote({ mr: 'Z9CC0009', lote: '9' }, FUENTES, '2026-11-19');
    assert.equal(vacio.pendientes.length + vacio.descuentos.length + vacio.requerimientos.length + vacio.pqrs.length, 0);
    assert.equal(vacio.reporte, null);
    assert.equal(htmlAvisos(vacio), '');
    assert.equal(htmlMas(vacio), '');
    assert.match(chipReporte(vacio), /Sin reporte de ejecución/);
});

test('ficha: el HTML dice el plazo de cada pendiente y no deja pasar texto sin escapar', () => {
    var f = Object.assign({}, FUENTES, { requerimientos: [{ radicado: '<b>x</b>', fecha: '2026-11-15', estado: 'Enviado', novedades: [{ micro: 'Z2CC0278', lote: '498' }] }] });
    var i = infoLote({ mr: 'Z2CC0278', lote: '498' }, f, '2026-11-19'), h = htmlAvisos(i);
    assert.match(h, /Quedan 3 días/);
    assert.match(h, /Plazo vencido hace \d+ días → descuento/);
    assert.match(h, /Área descontada: 176 m²/);
    assert.match(h, /1 PQR que nombran el lote · 1 abierta/);
    assert.doesNotMatch(h, /<b>x<\/b>/);
    assert.match(htmlMas(i), /Propuesta por cercanía · 2026-11[\s\S]*parada 2 de 5[\s\S]*Con 497, 502/);
    assert.match(chipReporte(i), /Ejecutado 17\/11 · C4 · hace 2 días/);
    assert.equal(iso('03/11/2026'), '2026-11-03');
    assert.equal(corto('2026-11-03'), '03/11');
    assert.ok(hoyIso().length === 10);
});

test('ficha: el lote puesto en la pre-ruta cuenta como ejecutado (con su fecha) aunque no esté en 📊 Cruce', () => {
    var base = { reportes: [], rutas: [{ id: 'Z2CC0339', fecha: '18/11/2026', cuad: 'C4' }, { id: '498', fecha: '2026-11-15', cuad: '4' }, { id: '777', fecha: '', cuad: '2' }] };
    var sinLote = infoLote({ mr: 'Z2CC0339', lote: 'NA' }, base, '2026-11-19');
    assert.deepEqual(sinLote.reporte, { fecha: '2026-11-18', cuad: '4', dias: 1, origen: 'preruta' });
    assert.match(chipReporte(sinLote), /Ejecutado 18\/11 · C4 · hace 1 día</);
    assert.equal(infoLote({ mr: 'Z2CC0278', lote: '498' }, base, '2026-11-19').reporte.fecha, '2026-11-15');
    // Gana lo más nuevo entre Cruce y la pre-ruta
    var ambos = infoLote({ mr: 'Z2CC0278', lote: '498' }, Object.assign({}, base, { reportes: [{ fecha: '2026-11-17', cuad: '4', items: [{ mr: 'Z2CC0278', lote: '498' }] }] }), '2026-11-19');
    assert.equal(ambos.reporte.origen, 'cruce');
    // Todos los reportes, en orden, para ubicarlos en su quincena de la programación
    assert.deepEqual(ambos.reportes, ['2026-11-15', '2026-11-17']);
    // En la pre-ruta sin fecha de ejecución: lo dice, no «sin reporte»
    var sinFecha = infoLote({ mr: 'Z1CC0700', lote: '777' }, base, '2026-11-19');
    assert.equal(sinFecha.reporte, null);
    assert.match(chipReporte(sinFecha), /En la pre-ruta · C2 · sin fecha de ejecución/);
});

test('ficha: las adiciones de área suman y no se cuentan como descontadas; el lote nuevo no sale', () => {
    var f = Object.assign({}, FUENTES, { descuentos: FUENTES.descuentos.concat([
        { id: 'a1', tipo: 'adicion_ampliacion', fecha: '2026-12-01', estado: 'borrador', filas: [{ mr: 'Z2CC0278', lote: '498', areaBase: 17748, areaDescontar: 300 }] },
        { id: 'a2', tipo: 'adicion_zona_nueva', fecha: '2026-12-02', estado: 'borrador', filas: [{ mr: 'Z2CC0278', lote: '', nuevo: true, areaBase: 0, areaDescontar: 260 }] }]) });
    var i = infoLote({ mr: 'Z2CC0278', lote: '498' }, f, '2026-12-12');
    assert.equal(i.areaDescontada, 176);
    assert.equal(i.areaAdicionada, 300);
    assert.equal(i.adiciones[0].tipo, 'Ampliación del lote');
    assert.equal(i.areaBase, 17748);
    var html = htmlAvisos(i);
    assert.match(html, /Área descontada: 176 m²/);
    assert.match(html, /Área adicionada: 300 m²/);
    assert.match(html, /Ver en Descuentos y adiciones/);
});

test('ficha: resumen de una línea de los avisos (sección plegada) e historial plegable que recuerda su estado', () => {
    var i = infoLote({ mr: 'Z2CC0278', lote: '498' }, FUENTES, '2026-11-19');
    assert.equal(resumenAvisos(i), '⚠ 2 pendientes · 💸 −176 m² · 📨 1 requerimiento · 📝 1 PQR (1 sin responder)');
    var vacio = infoLote({ mr: 'Z9CC9999', lote: '1' }, FUENTES, '2026-11-19');
    assert.equal(resumenAvisos(vacio), '');
    assert.match(htmlMas(i), /^<details class="mas-f" data-sec="hist"><summary>/);
    assert.match(htmlMas(i, true), /^<details class="mas-f" data-sec="hist" open><summary>/);
});

