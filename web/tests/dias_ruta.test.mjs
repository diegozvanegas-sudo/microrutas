// Pre-ruta con varios días en un mismo texto: fecha por lote, repetidos, en ejecución y Cruce.
// Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsearMensaje, separarDias } from '../src/subsanaciones/mensaje.js';
import { juntarDias } from '../src/subsanaciones/dias_ruta.js';

const LOTES = { Z2CC0278: { lote: '498' }, Z2CC0248: { lote: '468' }, Z2CC0339: { lote: 'NA' }, Z1CC0106: { lote: '116' }, Z1CC0105: { lote: '115' } };
const dias = (t) => separarDias(t).map((d) => ({ fecha: d.fecha, p: parsearMensaje(d.texto, LOTES) }));
const ultimoCurso = (ds) => ds[ds.length - 1].p.enCurso;

// Reporte real de la cuadrilla 4 (01 al 04/12), como lo manda el supervisor
const C4 = 'Estos son los reportes de la Cuadrilla 4 de esta semana.\n\n' +
    'Martes 01/12/2026 (17:32)\nZ2CC0339\nZ2CC0248 (468)\nZ2CC0278 (498) – iniciado\n\n' +
    'Miércoles 02/12/2026 (18:55)\nZ2CC0278 (498)\n\n' +
    'Viernes 04/12/2026 (16:35)\nLotes ejecutados\nZ1CC0105 (115)\nEn ejecución:\nZ1CC0106 (116)';

test('varios días: cada lote con la fecha de su día', () => {
    const ds = dias(C4), r = juntarDias(ds, [], [], {}, ultimoCurso(ds));
    assert.deepEqual(ds.map((d) => d.fecha), ['2026-12-01', '2026-12-02', '2026-12-04']);
    assert.deepEqual(r.lista, ['Z2CC0339', '468', '498', '115', '116']);
    assert.deepEqual(r.fechaDe, { Z2CC0339: '2026-12-01', 468: '2026-12-01', 498: '2026-12-02', 115: '2026-12-04', 116: '2026-12-04' });
    assert.deepEqual(r.cuads, ['4']);
    assert.deepEqual(r.pendientes, []);
    assert.deepEqual(r.cruceExtra, []);
    // Solo lo del último día queda en ejecución ahora
    assert.deepEqual(r.cursoIds, ['116']);
    // Si se marca «Ejecutados» (sin en ejecución), el 116 queda ejecutado el 04/12
    assert.deepEqual(juntarDias(ds, [], [], {}, []).cursoIds, []);
});

test('varios días: el que estaba en ejecución se queda con el día en que se terminó', () => {
    const t = 'Lotes 01/12/2026\n532\nEn ejecución: 371\n\nLotes 02/12/2026\nLotes ejecutados 371\n363';
    const ds = dias(t), r = juntarDias(ds, [], [], {}, ultimoCurso(ds));
    assert.equal(r.fechaDe['371'], '2026-12-02');
    assert.deepEqual(r.pendientes, []);
    assert.deepEqual(r.cruceExtra, []);   // el 01/12 no se terminó: no cuenta ese día
});

test('varios días: ejecutado en dos días se pregunta, y en el Cruce cuenta en los dos', () => {
    const t = 'Ejecutados 02/12/2026 cuadrilla #2\nZ2CC0209 (426)\n424\n\nEjecutados 04/12/2026\nZ2CC0209 (426)\n302';
    const ds = dias(t);
    let r = juntarDias(ds, [], [], {}, []);
    assert.deepEqual(r.pendientes, [{ id: '426', fechas: ['2026-12-02', '2026-12-04'] }]);
    assert.equal(r.fechaDe['426'], undefined);
    r = juntarDias(ds, [], [], { 426: '2026-12-04' }, []);
    assert.deepEqual(r.pendientes, []);
    assert.equal(r.fechaDe['426'], '2026-12-04');
    assert.deepEqual(r.cruceExtra, [{ id: '426', fecha: '2026-12-02' }]);
    // Una elección que no es de ese lote no sirve: sigue pendiente
    assert.equal(juntarDias(ds, [], [], { 426: '2026-12-03' }, []).pendientes.length, 1);
});

test('varios días: quitar con × y agregar a mano (al último día)', () => {
    const t = 'Ejecutados 02/12/2026\n424\n426\n\nEjecutados 04/12/2026\n302';
    const r = juntarDias(dias(t), ['426'], ['999'], {}, []);
    assert.deepEqual(r.lista, ['424', '302', '999']);
    assert.equal(r.fechaDe['999'], '2026-12-04');
    assert.deepEqual(r.porDia.map((d) => d.ids), [['424'], ['302', '999']]);
});

test('varios días: cuadrillas distintas en el texto', () => {
    const r = juntarDias(dias('cuadrilla #2 01/12/2026\n532\n\ncuadrilla #4 02/12/2026\n371'), [], [], {}, []);
    assert.deepEqual(r.cuads, ['2', '4']);
});
