import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filtrarReportes, porDia, resumenReportes, textoDetalle, origenReporte, TEXTO_PRERUTA } from '../src/cruce/detalle.js';

const REPS = [
    { fecha: '2026-12-13', cuad: '4', items: [{ mr: 'Z1CC0125', lote: '98' }], texto: 'REPORTE MICRORRUTAS EJECUTADAS\nFecha: 13-12-2026' },
    { fecha: '2026-12-15', cuad: '4', items: [{ mr: 'Z1CC0010', lote: '43' }, { mr: 'Z1CC0011', lote: '44' }], texto: TEXTO_PRERUTA },
    { fecha: '2026-12-15', cuad: '2', items: [{ mr: 'Z2CC0339', lote: 'NA' }], texto: 'REPORTE' },
];

test('detalle: más reciente primero y por cuadrilla, con su origen', () => {
    const l = filtrarReportes(REPS, {});
    assert.deepEqual(l.map((r) => r.fecha + '/' + r.cuad), ['2026-12-15/2', '2026-12-15/4', '2026-12-13/4']);
    assert.deepEqual(l.map((r) => r.origen), ['whatsapp', 'preruta', 'whatsapp']);
    assert.equal(origenReporte({}), 'whatsapp');
    assert.deepEqual(porDia(l).map((d) => d.reportes.length), [2, 1]);
    assert.deepEqual(resumenReportes(l), { reportes: 3, items: 4, dias: 2, cuadrillas: 2 });
});

test('detalle: filtros de cuadrilla, origen y búsqueda por lote o microrruta', () => {
    assert.equal(filtrarReportes(REPS, { cuad: '4' }).length, 2);
    assert.deepEqual(filtrarReportes(REPS, { origen: 'preruta' }).map((r) => r.cuad), ['4']);
    const b = filtrarReportes(REPS, { buscar: '043' });   // «043» es el lote 43
    assert.equal(b.length, 1);
    assert.deepEqual(b[0].items.map((i) => i.lote), ['43']);
    assert.equal(b[0].total, 2);
    assert.equal(filtrarReportes(REPS, { buscar: 'z2cc0339, 98' }).length, 2);
    assert.equal(filtrarReportes(REPS, { buscar: 'Z9CC9999' }).length, 0);
    assert.equal(REPS[1].items.length, 2);   // no cambia los reportes originales
});

test('detalle: texto para WhatsApp (lote o, si no tiene, la microrruta)', () => {
    const t = textoDetalle(filtrarReportes(REPS, { fecha: '' }));
    assert.match(t, /\*mar 15\/12 · C4\* \(2, pre-ruta\): 43, 44/);
    assert.match(t, /\*mar 15\/12 · C2\* \(1\): Z2CC0339/);
});
