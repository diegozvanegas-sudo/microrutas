// Evidencia (PDF de fotos) guardada sin señal. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dejarEvidencia, leerEvidencias, pasarEvidencias, subirEvidencias, quitarEvidencia, CLAVE_EV } from '../src/evidencia_cola.js';
import { sinSubir } from '../src/sin_subir.js';
import { almacen } from './ayuda_base.mjs';

function banco(visitas) {
    const pdf = new Map(), hechos = [], dep = { almacen: almacen(), guardarPdf: async (k, b) => { pdf.set(k, b); }, leerPdf: async (k) => pdf.get(k), borrarPdf: async (k) => { pdf.delete(k); },
        espera: () => false, subir: async (b, n) => { hechos.push('drive ' + n); return { enlace: 'https://d/' + n }; }, visita: (id) => visitas[id] || null, actualizar: async (id, c) => { hechos.push('visita ' + id); return { ID: id, ...c }; } };
    return { dep, pdf, hechos };
}
const una = (visita, nombre) => ({ visita, nombre, fecha: '2026-12-24', destino: 'Subsanaciones', bytes: new Uint8Array([1, 2]) });
test('evidencia: espera a que la visita del equipo tenga número, sube, pone el enlace y limpia', async () => {
    const { dep, pdf, hechos } = banco({});
    await dejarEvidencia(dep, una('LOCAL-1', 'a.pdf'), 1);
    assert.equal(sinSubir(dep.almacen)[0].texto, '1 PDF de fotos');
    assert.deepEqual([(await subirEvidencias(dep)).esperan, hechos.length], [1, 0]);
    pasarEvidencias(dep.almacen, [{ id: 'LOCAL-1', ok: false }, { id: 'otra', ok: true, registro: { ID: 'S-9' } }]);
    assert.equal(leerEvidencias(dep.almacen)[0].visita, 'LOCAL-1');
    pasarEvidencias(dep.almacen, [{ id: 'LOCAL-1', ok: true, registro: { ID: 'S-7' } }]);
    const r = await subirEvidencias(dep);
    assert.deepEqual([r.subidas[0], hechos, pdf.size, dep.almacen.getItem(CLAVE_EV)], [{ ID: 'S-7', EVIDENCIA: 'https://d/a.pdf' }, ['drive a.pdf', 'visita S-7'], 0, null]);
});
test('evidencia: si se cae entre Drive y la visita, al volver no sube el PDF dos veces', async () => {
    const { dep, hechos } = banco({}), bien = dep.actualizar;
    await dejarEvidencia(dep, una('S-1', 'a.pdf'), 1); await dejarEvidencia(dep, una('S-2', 'b.pdf'), 2);
    dep.actualizar = async () => { throw new Error('Failed to fetch'); };
    assert.ok((await subirEvidencias(dep)).error);
    assert.equal(leerEvidencias(dep.almacen).length, 2);
    dep.actualizar = bien;
    assert.equal((await subirEvidencias(dep)).subidas.length, 2);
    assert.deepEqual(hechos, ['drive a.pdf', 'visita S-1', 'drive b.pdf', 'visita S-2']);
});
test('evidencia: no pisa un enlace que ya estaba, y avisa si el PDF se perdió', async () => {
    const { dep, pdf, hechos } = banco({ 'S-1': { EVIDENCIA: 'https://otro' } });
    await dejarEvidencia(dep, una('S-1', 'a.pdf'), 1);
    assert.deepEqual([(await subirEvidencias(dep)).conEnlace, hechos], [['S-1'], ['drive a.pdf']]);
    const otro = banco({ 'S-1': { EVIDENCIA: 'https://viejo' } });   // el que ya tenía al subsanar sí se reemplaza
    await dejarEvidencia(otro.dep, { ...una('S-1', 'a.pdf'), antes: 'https://viejo' }, 1);
    otro.dep.espera = () => true;   // la visita sigue en cola: al subir borraría el enlace
    assert.deepEqual([(await subirEvidencias(otro.dep)).esperan, otro.hechos.length], [1, 0]);
    otro.dep.espera = () => false;
    assert.equal((await subirEvidencias(otro.dep)).subidas[0].EVIDENCIA, 'https://d/a.pdf');
    const id = await dejarEvidencia(dep, una('S-3', 'c.pdf'), 3); pdf.clear();
    assert.match((await subirEvidencias(dep)).error.message, /ya no está en este equipo/);
    await quitarEvidencia(dep, id);
    assert.equal(leerEvidencias(dep.almacen).length, 0);
});
test('evidencia: sin espacio no queda a medias', async () => {
    const { dep, pdf } = banco({});
    dep.almacen.setItem = () => { throw new Error('lleno'); };
    await assert.rejects(dejarEvidencia(dep, una('S-1', 'a.pdf'), 1));
    assert.equal(pdf.size, 0);
});
