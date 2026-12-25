// 🕘 Historial y 🗑 papelera en palabras. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detalleCambio, resumenBorrado, diasQueQuedan, nombreTabla } from '../src/cambios.js';

test('visita: cada ítem que cambió, sin repetir lo calculado ni mostrar campos internos', () => {
    const l = detalleCambio({ antes: { estado: 'PENDIENTE', respuestas: { PLATEO: 'NO', BORDEO: 'SI' }, items_subsanados: [], fecha_subsanacion: null, evidencia: [], loquesea: 1 },
        despues: { estado: 'SUBSANADO', respuestas: { PLATEO: 'SI', BORDEO: 'SI' }, items_subsanados: ['PLATEO'], fecha_subsanacion: '2026-12-24', evidencia: ['https://x/1', 'https://x/2'], loquesea: 2 } });
    assert.deepEqual(l, [{ campo: 'Estado', antes: 'PENDIENTE', despues: 'SUBSANADO' }, { campo: 'PLATEO', antes: 'NO', despues: 'SI' },
        { campo: 'Fecha de subsanación', antes: 'vacío', despues: '24/12/2026' }, { campo: 'Evidencia', antes: 'vacío', despues: 'https://x/1, https://x/2' }]);
});
test('descuento: el área en números y lo dibujado sin detalle; textos largos se cortan', () => {
    const l = detalleCambio({ antes: { area_descontar: 1200, filas: [{}], textos: {} }, despues: { area_descontar: 900.5, filas: [{}, {}], textos: { a: 1 } } });
    assert.deepEqual(l.map((x) => x.antes + '>' + x.despues), ['1.200>900,5', '1>2', '>se corrigieron']);
    assert.equal(detalleCambio({ antes: { filas: [{ a: 1 }] }, despues: { filas: [{ a: 2 }] } })[0].despues, 'se corrigieron');
    assert.equal(detalleCambio({ antes: { observaciones: 'x'.repeat(400) }, despues: { observaciones: '' } })[0].antes.length, 158);
    assert.deepEqual(detalleCambio({ antes: null, despues: null }), []);
});
test('papelera: qué era cada cosa y cuántos días quedan', () => {
    assert.equal(resumenBorrado({ tabla: 'visitas', antes: { id: 'SUB-00001', lote: '98', microrruta: 'Z1', fecha_visita: '2026-12-20', estado: 'PENDIENTE' } }), 'SUB-00001 · lote 98 · Z1 · 20/12/2026 · PENDIENTE');
    assert.equal(resumenBorrado({ tabla: 'pqrs', antes: {} }), 'ID sin radicado');
    assert.equal(resumenBorrado({ tabla: 'requerimientos', antes: { datos: { asunto: 'Residuos' } } }), 'sin radicado · Residuos');
    assert.equal(resumenBorrado({ tabla: 'descuentos', antes: { filas: [{ lote: '7' }, { mr: 'Z2' }] } }), 'lote 7, Z2');
    const h = Date.parse('2026-12-24T12:00:00Z');
    assert.deepEqual([diasQueQuedan('2026-12-24T12:00:00Z', h), diasQueQuedan('2026-11-25T12:00:00Z', h), diasQueQuedan('2026-10-01T00:00:00Z', h)], [30, 1, 0]);
    assert.equal(nombreTabla('visitas'), '📋 Visita');
});
