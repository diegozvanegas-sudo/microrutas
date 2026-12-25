// 📐 Pasar a Descuentos una visita vencida (src/descuentos/visita.js) y su efecto en la ficha del mapa. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { descuentoDeVisita } from '../src/descuentos/visita.js';
import { revisar } from '../src/descuentos/descuentos.js';
import { fijarItems } from '../src/subsanaciones/estado.js';
import * as ficha from '../src/mapa/ficha.js';

const hace = (n) => { const d = new Date(Date.now() - n * 864e5); return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); };
const LOTES = { Z6CC0153: { lote: '1027', area: 3072.4, cuad: '11', d: 'Cl 10 cr 67' } };
const VACIO = { id: 'n', tipo: 'cerramiento', filas: [], campos: {}, textos: {}, sector: 'la comuna Robledo', estado: 'borrador' };
const v = (mas) => ({ ID: 'SUB-1', TIPO: 'EJECUCIÓN', MICRORRUTA: 'Z6CC0153', LOTE: '1027', ESTADO: 'PENDIENTE', 'FECHA DE LA VISITA': hace(9), Corte: 'NO', Barrido: 'SI', 'Afectación árboles': 'SI', 'OBSERVACIONES NOVEDADES': 'PENDIENTE POR SUBSANAR - franja sin cortar.', ...mas });
fijarItems(['Corte', 'Barrido', 'Afectación árboles'], []);

test('visita vencida: lote, fecha, novedad y plazo; solo falta el área', () => {
    const d = descuentoDeVisita(v(), LOTES, VACIO).descuento;
    assert.equal(d.tipo, 'no_subsanado');
    assert.equal(d.fecha, hace(9).split('/').reverse().join('-'));
    assert.deepEqual([d.filas[0].mr, d.filas[0].lote, d.filas[0].areaBase, d.filas[0].areaDescontar], ['Z6CC0153', '1027', 3072, 0]);
    assert.equal(d.campos.novedad, 'corte: franja sin cortar');
    assert.match(d.textos.intro, /La novedad no fue corregida en el plazo de 5 días\.$/);
    assert.doesNotMatch(JSON.stringify(d.textos), /\[falta/);
    assert.equal(revisar(d).length, 1); assert.match(revisar(d)[0], /área a descontar/);
});
test('el motivo cambia: mismo día y árboles', () => {
    assert.match(descuentoDeVisita(v({ Corte: 'SI', Barrido: 'NO', 'OBSERVACIONES NOVEDADES': '' }), LOTES, VACIO).descuento.campos.motivo, /mismo día/);
    assert.match(descuentoDeVisita(v({ 'Afectación árboles': 'NO' }), LOTES, VACIO).descuento.campos.motivo, /no se puede subsanar/);
});
test('no arma nada si está en plazo, ya se subsanó o el lote no existe', () => {
    assert.match(descuentoDeVisita(v({ 'FECHA DE LA VISITA': hace(1) }), LOTES, VACIO).error, /en plazo/);
    assert.match(descuentoDeVisita(v({ ESTADO: 'SUBSANADO' }), LOTES, VACIO).error, /ya no está pendiente/);
    assert.match(descuentoDeVisita(v({ MICRORRUTA: 'Z9CC9999' }), LOTES, VACIO).error, /no está en los datos/);
});
test('ficha del mapa: se ve, pero no achica el lote', () => {
    const fila = (tipo) => ({ id: tipo, tipo, fecha: '2026-12-01', estado: 'emitido', filas: [{ mr: 'Z6CC0153', lote: '1027', areaBase: 3072, areaDescontar: 100 }] });
    const armar = Object.values(ficha).find((f) => typeof f === 'function' && /enPreruta/.test(String(f)) && /areaDescontada/.test(String(f)));
    const i = armar({ mr: 'Z6CC0153', lote: '1027' }, { descuentos: [fila('no_subsanado'), fila('obra')] }, '2026-12-24');
    assert.equal(i.descuentos.length, 2);
    assert.equal(i.areaDescontada, 100);
});
