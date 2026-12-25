// PQR · borradores en el equipo (web/src/pqr/borrador.js). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearBorradores, cambio, hayAlgo } from '../src/pqr/borrador.js';
import { almacen } from './ayuda_base.mjs';

test('borradores: uno por PQR, el más reciente primero; quitar uno no toca los demás', () => {
    const a = almacen(), b = crearBorradores(a);
    assert.equal(b.poner('', { queja: 'nueva' }), true);
    assert.equal(b.poner('p1', { queja: 'corregida' }, '2026-12-24T10:00:00Z'), true);
    assert.equal(b.de('').fila.queja, 'nueva');
    assert.equal(crearBorradores(a).de('p1').desde, '2026-12-24T10:00:00Z');   // sigue al recargar
    assert.equal(b.lista().length, 2);
    b.quitar('');
    assert.deepEqual(b.lista().map((x) => x.id), ['p1']);
    b.borrarTodo();
    assert.equal(a.getItem('pqr_borradores'), null);
});
test('borradores: sin espacio dice que no, y con la copia dañada empieza vacío', () => {
    assert.equal(crearBorradores({ getItem: () => null, setItem: () => { throw new Error('lleno'); }, removeItem() {} }).poner('', { queja: 'x' }), false);
    assert.deepEqual(crearBorradores({ getItem: () => '{mal', setItem() {}, removeItem() {} }).lista(), []);
});
test('cambio: la hora y la zona que se llena sola no cuentan; la queja y la visita sí', () => {
    const f = { queja: 'a', visita: { zona: '', area: '' }, actualizado: '1' };
    assert.equal(cambio(f, { ...f, actualizado: '2', visita: { zona: '4', area: '' } }), false);
    assert.equal(cambio(f, { ...f, queja: 'b' }), true);
    assert.equal(cambio(f, { ...f, visita: { zona: '', area: '20' } }), true);
});
test('hayAlgo: un formulario vacío no deja borrador', () => {
    assert.equal(hayAlgo({ queja: '  ', visita: { resultado: 'ejecutado' } }), false);
    assert.equal(hayAlgo({ telefono: '300' }), true);
});
