// La corrección hecha sin señal en Descuentos y Cruce se sube al volver y no la pisa lo viejo de la base. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearGuardado as descuentos } from '../src/descuentos/guardado.js';
import { crearGuardado as cruce } from '../src/cruce/guardado.js';
import { almacen, base, desc, rep } from './ayuda_base.mjs';

test('descuentos: la corrección hecha sin señal se sube al volver, no la pisa lo viejo de la base', async () => {
    const b = base({ descuentos: [desc('a')] }, ['id']), g = descuentos(b, almacen());
    const l = (await g.leer()).lista;
    b.red(false);
    assert.equal((await g.guardar({ ...l[0], sector: 'CORREGIDO' })).donde, 'equipo');
    b.red(true);
    const r = await g.leer();
    assert.equal(r.lista[0].sector, 'CORREGIDO');
    assert.equal(b.tablas.descuentos[0].sector, 'CORREGIDO');
    assert.ok(!r.lista[0].pendiente);
});

test('descuentos: si otra persona lo cambió después, queda el de ella y se avisa', async () => {
    const b = base({ descuentos: [desc('a')] }, ['id']), g = descuentos(b, almacen());
    const l = (await g.leer()).lista;
    b.red(false);
    await g.guardar({ ...l[0], sector: 'MIO' });
    b.red(true);
    Object.assign(b.tablas.descuentos[0], { sector: 'DE OTRA', actualizado: '2999-01-01T00:00:00Z' });
    const r = await g.leer();
    assert.equal(r.lista[0].sector, 'DE OTRA');
    assert.match(r.aviso, /otra persona/i);
    assert.equal((await g.leer()).aviso, '');   // se avisa una sola vez
});

test('descuentos: con el reloj del celular adelantado, igual se nota que otra persona lo cambió', async () => {
    const b = base({ descuentos: [desc('a')] }, ['id']), g = descuentos(b, almacen());
    const l = (await g.leer()).lista;
    b.red(false);
    await g.guardar({ ...l[0], sector: 'MIO' });
    await g.guardar({ ...l[0], sector: 'MIO OTRA VEZ' });
    b.red(true);
    Object.assign(b.tablas.descuentos[0], { sector: 'DE OTRA', actualizado: '2026-12-21T10:00:00Z' });   // antes que la hora de este equipo
    const r = await g.leer();
    assert.equal(r.lista[0].sector, 'DE OTRA');
    assert.match(r.aviso, /otra persona/i);
});

test('cruce: el reporte corregido sin señal se sube al volver; si otro lo cambió después, queda el de él', async () => {
    const fila = { fecha: '2026-12-23', cuadrilla: '4', items: rep(1).items, texto: 'viejo', actualizado: '2026-12-23T10:00:00Z' };
    const b = base({ reportes_ejecucion: [{ ...fila }] }, ['fecha', 'cuadrilla']), g = cruce(b, almacen());
    await g.leer();
    b.red(false);
    await g.guardar([rep(2, 'corregido')]);
    b.red(true);
    let r = await g.leer();
    assert.equal(r.reportes[0].items.length, 2);
    assert.equal(b.tablas.reportes_ejecucion[0].items.length, 2);
    assert.deepEqual([r.reportes[0].pendiente, r.reportes[0].cambiado], [undefined, undefined]);
    b.red(false);
    await g.guardar([rep(3, 'otra vez')]);
    b.red(true);
    Object.assign(b.tablas.reportes_ejecucion[0], { items: rep(5).items, actualizado: '2999-01-01T00:00:00Z' });
    r = await g.leer();
    assert.equal(r.reportes[0].items.length, 5);
    assert.match(r.aviso, /otra persona/i);
});

test('sin señal al subir: lo pendiente sigue pendiente y a la vista', async () => {
    const b = base({ descuentos: [desc('a')] }, ['id']), g = descuentos(b, almacen());
    const l = (await g.leer()).lista;
    b.red(false);
    await g.guardar({ ...l[0], sector: 'CORREGIDO' });
    const r = await g.leer();
    assert.equal(r.lista[0].sector, 'CORREGIDO');
    assert.equal(r.lista[0].pendiente, true);
});
