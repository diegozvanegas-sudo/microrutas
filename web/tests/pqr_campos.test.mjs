// PQR · qué campos se llenan al cambiar la queja (web/src/pqr/campos.js). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { camposDe } from '../src/pqr/campos.js';
import { leerPqr } from '../src/pqr/plantillas.js';

const lleno = { id: '440001', fecha: '2026-12-13', nombre: 'Ana Peláez', telefono: '6040000000', direccion: 'CR 65 # 48 - 1', barrio: 'Laureles' };
const vacio = { id: '', fecha: '', nombre: '', telefono: '', direccion: '', barrio: '' };

test('camposDe: corregir la queja de un PQR guardado no cambia ni borra nada', () => {
    assert.deepEqual(camposDe(leerPqr('El pasto está alto y con maleza'), lleno, {}, { guardado: true, escribiendo: true }).valores, lleno);
    assert.deepEqual(camposDe(leerPqr('441181\nMARIA GOMEZ'), lleno, {}, { guardado: true, escribiendo: true }).valores, lleno);
    assert.deepEqual(camposDe(leerPqr(''), lleno, {}, { guardado: true }).valores, lleno);
});

test('camposDe: una foto o un texto pegado llena lo vacío y respeta lo que ya hay', () => {
    const r = camposDe({ id: '441181', nombre: 'MARIA GOMEZ', telefono: '3001234567' }, { ...lleno, telefono: '' }, {}, { guardado: true });
    assert.equal(r.valores.telefono, '3001234567');
    assert.equal(r.valores.id, '440001');
    assert.equal(r.valores.nombre, 'Ana Peláez');
});

test('camposDe: en uno nuevo, lo escrito a mano antes de la queja se queda', () => {
    const r = camposDe(leerPqr('No han cortado el pasto hace meses'), { ...vacio, id: '440500', direccion: 'CL 10 # 40 - 5' }, {}, { escribiendo: true });
    assert.equal(r.valores.id, '440500');
    assert.equal(r.valores.direccion, 'CL 10 # 40 - 5');
});

test('camposDe: lo llenado solo sigue al texto; si se corrige a mano, deja de seguirlo', () => {
    const uno = camposDe({ id: '44118', direccion: 'CR 38 # 9' }, vacio, {}, { escribiendo: true });
    const dos = camposDe({ id: '441181', direccion: 'CR 38 # 91 83' }, uno.valores, uno.automaticos, { escribiendo: true });
    assert.equal(dos.valores.id, '441181');
    assert.equal(dos.valores.direccion, 'CR 38 # 91 83');
    // Otra queja sin dirección: no quedan mezclados los datos de la anterior
    assert.equal(camposDe({ id: '441200' }, dos.valores, dos.automaticos, { escribiendo: true }).valores.direccion, '');
    const mano = { ...dos.valores, id: '999999' };
    assert.equal(camposDe({ id: '441200' }, mano, dos.automaticos, { escribiendo: true }).valores.id, '999999');
});

test('camposDe: una queja corta no termina en el nombre', () => {
    assert.equal(camposDe(leerPqr('maleza muy alta'), vacio, {}, { escribiendo: true }).valores.nombre, '');
    assert.equal(camposDe(leerPqr('441181\nMARIA GOMEZ'), vacio, {}, { escribiendo: true }).valores.nombre, 'MARIA GOMEZ');
});
