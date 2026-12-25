// Requerimientos: el listado en la base y en este equipo. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearListado, juntar, aFila, deFila } from '../src/requerimiento/listado.js';
import { base } from './ayuda_base.mjs';

let reloj = 0;
// La base de verdad pone la hora, quién y cuándo se creó
function baseReq(filas) {
    const b = base({ requerimientos: filas || [] }, ['id']), de = b.from;
    b.from = (t) => { const q = de(t), up = q.upsert; q.upsert = (f) => {
        const ya = b.tablas.requerimientos.find((r) => r.id === f.id);
        return up({ quien: 'Ana', usuario: 'yo', creado: '2026-12-0' + (++reloj % 9 + 1), ...ya, ...f, actualizado: 'h' + (++reloj) });
    }; return q; };
    return b;
}
const equipo = (ini) => { let v = ini || []; return { leer: () => structuredClone(v), guardar: (l) => { v = structuredClone(l); return true; }, ver: () => v }; };
const fila = (id, asunto, mas) => ({ id, asunto, estado: 'Borrador', creado: '2026-12-01T10:00:00Z', modificado: 'x', ...mas });

test('lo que estaba solo en un equipo sube, y en otro equipo aparece con quién lo hizo', async () => {
    const b = baseReq(), uno = equipo([fila('R001', 'Residuos', { radicado: '10' }), fila('R002', 'Árboles')]);
    const l = crearListado({ supabase: b, ...uno });
    assert.deepEqual(await l.sincronizar(), { donde: 'base', avisos: 0, error: '' });
    assert.equal(b.tablas.requerimientos.length, 2);
    assert.ok(l.lista().every((x) => !x.pendiente && x.visto));
    const otro = crearListado({ supabase: b, ...equipo() });
    await otro.sincronizar();
    assert.deepEqual(otro.lista().map((x) => [x.asunto, x.quien]).sort(), [['Residuos', 'Ana'], ['Árboles', 'Ana']]);
    assert.equal(otro.lista().find((x) => x.id === 'R001').radicado, '10');
});
test('sin señal queda en el equipo y sube después; borrado en otro equipo, no vuelve', async () => {
    const b = baseReq(), eq = equipo(), l = crearListado({ supabase: b, ...eq });
    await l.sincronizar();
    b.red(false);
    assert.ok(l.poner(fila('R010', 'Sin señal')));
    assert.match((await l.sincronizar()).error, /conexión/);
    assert.ok(eq.ver()[0].pendiente);
    await assert.rejects(async () => { b.red(true); await l.sincronizar(); b.red(false); await l.quitar('R010'); });
    assert.equal(l.lista().length, 1);   // no se quita de aquí si allá no se pudo borrar
    b.red(true);
    b.tablas.requerimientos = [];
    await l.sincronizar();
    assert.equal(l.lista().length, 0);
});
test('si otra persona lo cambió mientras tanto, quedan los dos y se avisa', async () => {
    const b = baseReq(), l = crearListado({ supabase: b, ...equipo([fila('R001', 'Original')]) });
    await l.sincronizar();
    l.poner({ ...l.lista()[0], asunto: 'Mi cambio' });
    Object.assign(b.tablas.requerimientos[0], { datos: { asunto: 'De otra' }, actualizado: 'otra-hora' });
    assert.equal((await l.sincronizar()).avisos, 1);
    assert.deepEqual(l.lista().map((x) => x.asunto).sort(), ['(Copia de este equipo) Mi cambio', 'De otra']);
    assert.equal((await l.sincronizar()).avisos, 0);
    assert.equal(b.tablas.requerimientos.length, 2);
});
test('lo que se guarda mientras otra subida va en camino también sube', async () => {
    const b = baseReq(), l = crearListado({ supabase: b, ...equipo([fila('R001', 'A')]) });
    const una = l.sincronizar();
    await Promise.resolve();
    l.poner(fila('R002', 'B'));
    await Promise.all([una, l.sincronizar()]);
    assert.equal(b.tablas.requerimientos.length, 2);
    assert.ok(l.lista().every((x) => !x.pendiente));
});
test('la subida que sí llegó pero sin respuesta no deja copia', () => {
    const x = { ...fila('R001', 'A', { rutas: [{ b: 1, a: 2 }] }), pendiente: true };
    const b = deFila({ ...aFila({ ...x, rutas: [{ a: 2, b: 1 }], modificado: 'y' }), creado: 'c', actualizado: 'h9' });
    assert.deepEqual(juntar([x], [b], () => 'N'), { lista: [b], subir: [], avisos: 0 });
});
test('sin la tabla en la base sigue como antes, solo en este equipo; lo ajeno no se borra; el tope no toca lo pendiente', async () => {
    const sin = { from: () => { const q = { select: () => q, order: () => q, range: async () => ({ error: { code: 'PGRST205', message: 'x' } }) }; return q; } };
    const eq = equipo([fila('R001', 'A')]), l = crearListado({ supabase: sin, ...eq });
    assert.deepEqual(await l.sincronizar(), { donde: 'equipo', avisos: 0, error: '' });
    l.poner(fila('R002', 'B'));
    await l.sincronizar();
    assert.ok(eq.ver().every((x) => !x.pendiente));   // no hay a dónde subir: no se anuncia como «sin subir»
    await l.quitar('R001');
    assert.equal(l.lista().length, 1);
    const b = baseReq([{ id: 'R9', ajeno: true, datos: {}, estado: 'Enviado', creado: '1', actualizado: 'h' }]), m = crearListado({ supabase: b, ...equipo() });
    await m.sincronizar();
    await assert.rejects(m.quitar('R9'), /otra persona/);
    const muchos = equipo(Array.from({ length: 260 }, (_, i) => fila('R' + (1000 + i), 'x', i < 230 ? { pendiente: true } : { visto: 'h' }))), g = crearListado({ supabase: null, ...muchos });
    g.poner(fila('R5', 'nuevo'));
    assert.equal(muchos.ver().filter((x) => x.pendiente).length, 231);
    assert.equal(muchos.ver().length, 231);
});
