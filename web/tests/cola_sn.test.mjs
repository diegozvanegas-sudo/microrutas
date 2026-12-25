// ✅ Sin novedad del mapa sin señal (src/mapa/cola_sn.js). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ponerSN, quitarSN, enSN, filasSN, subirSN } from '../src/mapa/cola_sn.js';
import { sinSubir } from '../src/sin_subir.js';
import { almacen } from './ayuda_base.mjs';

function base(responder) {
    const hechas = [];
    return { hechas, from: (tabla) => ({ upsert: (fila) => ({ select: () => ({ single: async () => { const e = responder(fila, tabla); if (e) return { error: e }; hechas.push([tabla, fila]); return { data: fila }; } }) }) }) };
}
test('sin señal queda en el equipo; al volver sube cada uno a su tabla y sale de la cola', async () => {
    const a = almacen();
    assert.equal(ponerSN(a, 'rev', { id: 'r1', ruta: 'Z2R208' }), true);
    ponerSN(a, 'tramo', { id: 't1', tramo: 'Cl 50' });
    assert.equal(enSN(a, 'tramo', 't1'), true); assert.equal(filasSN(a, 'rev').length, 1);
    assert.equal(sinSubir(a)[0].n, 2);
    const sin = base(() => new TypeError('Failed to fetch'));
    assert.deepEqual(await subirSN(a, sin, 'u1'), { subidas: [], error: '' });
    assert.equal(sinSubir(a)[0].n, 2);
    const con = base(() => null), r = await subirSN(a, con, 'u1');
    assert.equal(r.subidas.length, 2);
    assert.deepEqual(con.hechas.map((x) => x[0]).sort(), ['revisiones', 'tramos_revisar']);
    assert.equal(con.hechas.find((x) => x[0] === 'tramos_revisar')[1].usuario, 'u1');
    assert.equal(sinSubir(a).length, 0);
});
test('lo que la base rechaza se queda y lo dice, sin frenar a los demás; deshacer lo saca', async () => {
    const a = almacen();
    ponerSN(a, 'rev', { id: 'malo' }); ponerSN(a, 'rev', { id: 'bueno' });
    const r = await subirSN(a, base((f) => (f.id === 'malo' ? { message: 'sin permiso' } : null)), 'u1');
    assert.equal(r.error, 'sin permiso'); assert.equal(r.subidas.length, 1);
    assert.equal(enSN(a, 'rev', 'malo'), true);
    quitarSN(a, 'rev', 'malo'); assert.equal(enSN(a, 'rev', 'malo'), false);
    ponerSN(a, 'rev', { id: 'x' });
    assert.equal((await subirSN(a, base(() => null), '')).subidas.length, 0, 'sin sesión no intenta');
    assert.equal(ponerSN({ getItem: () => null, setItem() { throw new Error('lleno'); } }, 'rev', { id: 'y' }), false);
});
