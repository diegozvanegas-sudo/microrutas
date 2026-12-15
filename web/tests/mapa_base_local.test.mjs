// Pruebas de la copia de auditorías del Mapa rápido (src/mapa/base_local.js): solo lo que cambió. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pideCompleto, marcaDe, mezclar } from '../src/mapa/base_local.js';

test('base local: cuándo se baja todo', () => {
    const m = { desde: '2026-12-15T10:00:00.123456+00:00', usuario: 'u1', completo: '2026-12-15' };
    assert.equal(pideCompleto(m, 'u1', '2026-12-15'), false, 'mismo día y misma cuenta: solo lo nuevo');
    assert.equal(pideCompleto(m, 'u1', '2026-12-16'), true, 'una vez al día todo (para lo borrado)');
    assert.equal(pideCompleto(m, 'u2', '2026-12-15'), true, 'otra cuenta en el equipo');
    assert.equal(pideCompleto(null, 'u1', '2026-12-15'), true, 'primera vez');
    assert.equal(pideCompleto({ usuario: 'u1', completo: '2026-12-15' }, 'u1', '2026-12-15'), true, 'sin marca de fecha');
});

test('base local: la marca es el cambio más nuevo, tal cual llega', () => {
    assert.equal(marcaDe([{ actualizado: '2026-12-01T00:00:00+00:00' }, { actualizado: '2026-12-14T08:30:00.5+00:00' }, {}]), '2026-12-14T08:30:00.5+00:00');
    assert.equal(marcaDe([]), null);
});

test('base local: lo nuevo reemplaza por id, en orden y con tope', () => {
    const viejas = [{ id: 'a', lote: '1', actualizado: '2026-12-10T00:00:00Z' }, { id: 'b', lote: '2', actualizado: '2026-12-09T00:00:00Z' }];
    const nuevas = [{ id: 'b', lote: '2', novedad: 'corregida', actualizado: '2026-12-15T00:00:00Z' }, { id: 'c', lote: '3', actualizado: '2026-12-12T00:00:00Z' }];
    const r = mezclar(viejas, nuevas, 5000);
    assert.deepEqual(r.map((f) => f.id), ['b', 'c', 'a'], 'la más nueva primero, sin repetir');
    assert.equal(r[0].novedad, 'corregida');
    assert.equal(mezclar(viejas, nuevas, 2).length, 2, 'tope como la consulta completa');
    assert.equal(mezclar(null, nuevas).length, 2);
});
