// Copia del equipo y solo lo nuevo (src/delta.js). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pideCompleto, plan, marcaDe, mezclar, aplicar, masNueva } from '../src/delta.js';

const marca = { desde: '2026-12-15T10:00:00.123456+00:00', usuario: 'u1', completo: '2026-12-15' };

test('delta: cuándo se baja todo', () => {
    assert.equal(pideCompleto(marca, 'u1', '2026-12-15'), false);
    assert.equal(pideCompleto(marca, 'u1', '2026-12-16'), true, 'una vez al día, para lo borrado');
    assert.equal(pideCompleto(marca, 'u2', '2026-12-15'), true, 'otra cuenta');
    assert.equal(pideCompleto(null, 'u1', '2026-12-15'), true);
    assert.equal(plan(marca, 'u1', '2026-12-15', [{ id: 'a' }]).completo, false);
    assert.equal(plan(marca, 'u1', '2026-12-15', []).completo, true, 'sin copia no hay con qué mezclar');
    assert.equal(plan(marca, 'u1', '2026-12-15', [{ id: 'a' }]).desde, marca.desde);
});

test('delta: la marca es el cambio más nuevo, tal cual llega', () => {
    assert.equal(marcaDe([{ actualizado: '2026-12-01T00:00:00+00:00' }, { actualizado: '2026-12-14T08:30:00.5+00:00' }]), '2026-12-14T08:30:00.5+00:00');
    assert.equal(marcaDe([]), null);
    assert.equal(masNueva('2026-12-14T08:30:00.5+00:00', '2026-12-01T00:00:00+00:00'), '2026-12-14T08:30:00.5+00:00');
});

test('delta: lo nuevo reemplaza por id y lo viejo que no vino se queda', () => {
    const viejas = [{ id: 'a', lote: '1' }, { id: 'b', lote: '2' }];
    const nuevas = [{ id: 'b', lote: '9' }, { id: 'c', lote: '3' }];
    const r = mezclar(viejas, nuevas);
    assert.deepEqual(r.map((f) => f.id), ['a', 'b', 'c']);
    assert.equal(r[1].lote, '9');
    assert.equal(mezclar(viejas, nuevas).length, 3, 'sin tope: el historial no se corta');
});

test('delta: la visita usa ID y la marca cruda, no la fecha visible', () => {
    const copia = [{ ID: 'SUB-00001', LOTE: '1' }, { ID: 'SUB-00002', LOTE: '2' }];
    const llegaron = [{ ID: 'SUB-00002', LOTE: '8' }];
    const ap = aplicar(copia, llegaron, false, marca, 'u1', '2026-12-15', 'ID', '2026-12-15T12:00:00+00:00');
    assert.deepEqual(ap.filas.map((f) => f.ID), ['SUB-00001', 'SUB-00002']);
    assert.equal(ap.filas[1].LOTE, '8');
    assert.equal(ap.marca.desde, '2026-12-15T12:00:00+00:00');
    assert.equal(ap.marca.completo, '2026-12-15', 'un delta no adelanta el día del completo');
    const lleno = aplicar(copia, [{ ID: 'SUB-00009', LOTE: '9' }], true, marca, 'u1', '2026-12-16', 'ID', '2026-12-16T01:00:00+00:00');
    assert.deepEqual(lleno.filas.map((f) => f.ID), ['SUB-00009'], 'el completo reemplaza: así sale lo borrado');
    assert.equal(lleno.marca.completo, '2026-12-16');
    const vacio = aplicar(copia, [], false, marca, 'u1', '2026-12-15', 'ID', null);
    assert.equal(vacio.filas.length, 2);
    assert.equal(vacio.marca.desde, marca.desde, 'si no cambió nada, la marca sigue');
});
