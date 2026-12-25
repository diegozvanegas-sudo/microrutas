// Borrar solo lo que la base borró (web/src/borrar.js y Descuentos). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { borrarFila } from '../src/borrar.js';
import { crearGuardado as descuentos } from '../src/descuentos/guardado.js';
import { almacen, base, desc } from './ayuda_base.mjs';

test('borrarFila: dice si lo borró, si es de otra persona o si ya no estaba; sin señal lanza el error', async () => {
    const b = base({ pqrs: [{ id: 'mio' }, { id: 'de-otro', ajeno: true }] }, ['id']);
    assert.equal(await borrarFila(b, 'pqrs', 'mio'), 'borrado');
    assert.equal(await borrarFila(b, 'pqrs', 'de-otro'), 'ajeno');
    assert.deepEqual(b.tablas.pqrs.map((x) => x.id), ['de-otro']);
    assert.equal(await borrarFila(b, 'pqrs', 'ya-no-esta'), 'borrado');
    b.red(false);
    await assert.rejects(borrarFila(b, 'pqrs', 'de-otro'), /fetch/);
});

test('descuentos: borrar uno ajeno lo dice y no lo quita; uno propio sí se va', async () => {
    const b = base({ descuentos: [desc('a', { ajeno: true }), desc('b')] }, ['id']), g = descuentos(b, almacen());
    await g.leer();
    await assert.rejects(g.borrar('a'), /otra persona/);
    assert.deepEqual((await g.leer()).lista.map((d) => d.id).sort(), ['a', 'b']);
    assert.deepEqual((await g.borrar('b')).lista.map((d) => d.id), ['a']);
});

test('descuentos: borrar uno que solo está en este equipo no depende de la base', async () => {
    const b = base({ descuentos: [] }, ['id']), g = descuentos(b, almacen());
    b.red(false);
    await g.guardar(desc('nuevo'));
    b.red(true);
    assert.equal((await g.borrar('nuevo')).lista.length, 0);
});
