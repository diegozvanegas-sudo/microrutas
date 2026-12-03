import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registroSinNovedad, visitaDeHoy } from '../src/mapa/sinnovedad.js';

var base = { mr: 'z2cc0092', lote: '289', cuad: 'C2', area: '3400', ejec: '2026-12-01', interventor: 'DZ', usuario: 'diego', items: ['Corte', 'Bordeo'], hoy: '2026-12-03' };

test('sin novedad desde el mapa: visita de lote ejecutado con todo en SI', () => {
    var r = registroSinNovedad(base).registro;
    assert.equal(r.MICRORRUTA, 'Z2CC0092');
    assert.equal(r.LOTE, '289');
    assert.equal(r.ZONA, '2');
    assert.equal(r.CUADRILLA, '2');
    assert.equal(r['FECHA DE EJECUCIÓN'], '2026-12-01');
    assert.equal(r['FECHA DE LA VISITA'], '2026-12-03');
    assert.equal(r.INTERVENTOR, 'DZ');
    assert.equal(r.Corte, 'SI');
    assert.equal(r.Bordeo, 'SI');
    assert.equal(r['OBSERVACIONES NOVEDADES'], '');
    assert.equal(r.TIPO, 'EJECUCIÓN');
});

test('sin novedad desde el mapa: dice qué falta en vez de guardar a medias', () => {
    assert.deepEqual(registroSinNovedad(Object.assign({}, base, { interventor: ' ' })).falta, ['el interventor']);
    assert.deepEqual(registroSinNovedad(Object.assign({}, base, { ejec: '' })).falta, ['la fecha de ejecución']);
    // Reporte de otra quincena (más de 45 días) o futuro: no se pone solo
    assert.deepEqual(registroSinNovedad(Object.assign({}, base, { ejec: '2026-10-01' })).falta, ['la fecha de ejecución']);
    assert.deepEqual(registroSinNovedad(Object.assign({}, base, { ejec: '2026-12-04' })).falta, ['la fecha de ejecución']);
    assert.deepEqual(registroSinNovedad(Object.assign({}, base, { items: [] })).falta, ['los ítems de la visita']);
    assert.deepEqual(registroSinNovedad(Object.assign({}, base, { mr: '', lote: '' })).falta, ['el lote']);
});

test('sin novedad desde el mapa: lote NA queda solo con la microrruta', () => {
    var r = registroSinNovedad(Object.assign({}, base, { lote: 'NA' })).registro;
    assert.equal(r.LOTE, '');
    assert.equal(r.MICRORRUTA, 'Z2CC0092');
});

test('visita de hoy del lote (para no duplicar con un toque de más)', () => {
    var regs = [
        { ID: 'OPE-00001', LOTE: '289', 'FECHA DE LA VISITA': '03/12/2026' },
        { ID: 'SUB-00010', LOTE: '289', 'FECHA DE LA VISITA': '02/12/2026' },
        { ID: 'SUB-00011', MICRORRUTA: 'Z1CC0001', LOTE: '', 'FECHA DE LA VISITA': '03/12/2026' }
    ];
    assert.equal(visitaDeHoy(regs, 'Z2CC0092', '289', '2026-12-03'), '');
    assert.equal(visitaDeHoy(regs.concat([{ ID: 'SUB-00012', LOTE: '289', 'FECHA DE LA VISITA': '03/12/2026' }]), 'Z2CC0092', '289', '2026-12-03'), 'SUB-00012');
    assert.equal(visitaDeHoy(regs, 'z1cc0001', 'NA', '2026-12-03'), 'SUB-00011');
});
