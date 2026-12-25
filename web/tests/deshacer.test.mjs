// «↶ Deshacer» después de borrar: la fila vuelve completa y con su mismo id. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { borrarFila, reponerFila } from '../src/borrar.js';
import { crearApi } from '../src/api.js';
import { base } from './ayuda_base.mjs';

const conInsertar = (b) => { const de = b.from; b.from = (t) => { const q = de(t); q.insert = (f) => q.upsert(f); return q; }; return b; };
test('borrar entrega la fila completa y reponerla la deja igual; lo ajeno no se borra ni ofrece deshacer', async () => {
    const mia = { id: 'a', radicado: '441181', queja: 'Pasto alto', creado: '2026-12-01T10:00:00Z' };
    const b = conInsertar(base({ pqrs: [{ ...mia }, { id: 'b', ajeno: true }] }, ['id']));
    let fila = null;
    assert.equal(await borrarFila(b, 'pqrs', 'a', (f) => { fila = f; }), 'borrado');
    assert.deepEqual([fila, b.tablas.pqrs.length], [mia, 1]);
    assert.deepEqual(await reponerFila(b, 'pqrs', fila), mia);
    fila = null;
    assert.equal(await borrarFila(b, 'pqrs', 'b', (f) => { fila = f; }), 'ajeno');
    assert.equal(fila, null);
    b.red(false);
    await assert.rejects(reponerFila(b, 'pqrs', mia), /Failed to fetch/);
});
test('visita: vuelve con su mismo número; la de otra persona no, porque quedaría a nombre de quien la recupera', async () => {
    const b = conInsertar(base({ visitas: [{ id: 'SUB-00007', tipo: 'EJECUCION', lote: '98', creado_por: 'yo', respuestas: {} }, { id: 'SUB-00008', tipo: 'EJECUCION', creado_por: 'otra', respuestas: {} }], items: [] }, ['id']));
    b.auth = { getUser: async () => ({ data: { user: { id: 'yo' } } }) };
    const api = crearApi(b), d = await api.enviar('eliminar', { id: 'SUB-00007' });
    assert.deepEqual([d.propia, b.tablas.visitas.length], [true, 1]);
    assert.equal((await api.enviar('restaurar', { fila: d.fila })).registro.ID, 'SUB-00007');
    const otra = await api.enviar('eliminar', { id: 'SUB-00008' });
    assert.equal(otra.propia, false);
    await assert.rejects(api.enviar('restaurar', { fila: otra.fila }), /otra persona/);
});
