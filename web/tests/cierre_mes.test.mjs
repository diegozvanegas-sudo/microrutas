// 📄 Cierre del mes por cuadrilla (Cruce). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cierreMes, comparar, soloCuads, mesAnterior, textoDifMes, hojasCierre, textoCierreMes } from '../src/cruce/cierre_mes.js';
import { fijarItems } from '../src/subsanaciones/estado.js';

fijarItems(['PLATEO', 'BORDEO'], []);
const x = (fila, mr, lote, cuad, semana, dia) => ({ fila, mr, lote, cuad, semana, dia, hecho: false, fecha: '' });
const prog = (mes) => ({ mes, q1: [x(1, 'Z1CC0001', '1', '1', 1, 1), x(2, 'Z1CC0002', '2', '1', 1, 2), x(3, 'Z2CC0003', '3', '4', 1, 1)], q2: [x(4, 'Z1CC0001', '1', '1', 3, 1)] });
const rep = (fecha, cuad, ...mrs) => ({ fecha, cuad, items: mrs.map((mr) => ({ mr, lote: '' })) });
const vis = (fecha, CUADRILLA, ESTADO, no) => ({ ID: 'SUB-1', TIPO: 'EJECUCIÓN', 'FECHA DE LA VISITA': fecha, CUADRILLA, ESTADO, PLATEO: no ? 'NO' : 'SI' });
const base = { prog: prog('2026-10'), reportes: [rep('2026-10-05', '1', 'Z1CC0001'), rep('2026-10-05', '4', 'Z2CC0003')], hoy: '2026-12-24',
    visitas: [vis('06/10/2026', 'C1', 'PENDIENTE', true), vis('07/10/2026', '4', 'SIN NOVEDAD'), vis('07/09/2026', '1', 'PENDIENTE', true)],
    descuentos: [{ tipo: 'cerramiento', fecha: '2026-10-20', filas: [{ mr: 'a', cuad: '1', areaDescontar: 100, manual: true }, { mr: 'b', cuad: 'C1', areaDescontar: 50, manual: true }] },
        { tipo: 'adicion_zona', fecha: '2026-10-21', filas: [{ mr: 'c', cuad: '4', areaDescontar: 30, manual: true }] }, { tipo: 'cerramiento', fecha: '2026-09-20', filas: [{ mr: 'a', cuad: '1', areaDescontar: 999, manual: true }] }] };

test('junta cumplimiento, visitas vencidas y descuentos del mes, por cuadrilla', () => {
    const c = cierreMes(base), [uno, cuatro] = c.filas;
    assert.deepEqual([c.abierto, c.filas.length], [false, 2]);
    assert.deepEqual([uno.cuad, uno.debian, uno.hechos, uno.pct, uno.faltan.length], ['1', 3, 1, 33, 2]);
    assert.deepEqual([uno.visitas, uno.pendientes, uno.vencidas, uno.descuentos, uno.m2], [1, 1, 1, 1, 150]);
    assert.deepEqual([cuatro.pct, cuatro.visitas, cuatro.vencidas, cuatro.m2, cuatro.adicionado], [100, 1, 0, 0, 30]);
});
test('mes abierto: lo que todavía no toca no cuenta como sin ejecutar', () => {
    const c = cierreMes({ ...base, hoy: '2026-10-06' });
    assert.ok(c.abierto);
    assert.deepEqual([c.filas[0].prog, c.filas[0].debian, c.filas[0].hechos], [3, 2, 1]);
});
test('compara con el mes anterior; sin programación de ese mes no inventa la diferencia', () => {
    const antes = cierreMes({ ...base, prog: prog('2026-09'), reportes: [] });
    const c = comparar(cierreMes(base), antes);
    assert.deepEqual(c.filas.map((f) => f.dif), [33, 100]);
    assert.equal(textoDifMes(c.filas[0]), '▲ 33 pts');
    assert.equal(c.total.pct, 50);
    const sin = comparar(cierreMes(base), null);
    assert.deepEqual([sin.total.dif, textoDifMes(sin.total)], [null, '—']);
    assert.deepEqual([mesAnterior('2027-01'), mesAnterior('2026-10')], ['2026-12', '2026-09']);
});
test('filtro de cuadrillas, Excel y texto', () => {
    const c = comparar(soloCuads(cierreMes(base), ['1']), null), h = hojasCierre(c);
    assert.equal(c.total.m2, 150);
    assert.deepEqual(h.map((y) => [y.nombre, y.filas.length]), [['Cierre 2026-10', 2], ['Sin ejecutar', 2]]);
    h.forEach((y) => y.filas.forEach((f) => assert.equal(f.v.length, y.cab.length)));
    assert.match(textoCierreMes(c), /Cierre de octubre de 2026\*\n\*C1\*: 1 de 3 \(33 %\) · 1 visita vencida · 150 m² descontados\n\*Total\*/);
    assert.deepEqual(cierreMes({ prog: { mes: '2026-10', q1: [], q2: [] }, reportes: [], hoy: '2026-12-24' }).filas, []);
});
