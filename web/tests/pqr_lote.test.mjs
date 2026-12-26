// pqr.html · 📷 Varias fotos: un PQR por foto (src/pqr/lote.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
// El lector de direcciones lo carga pqr.html (js/direcciones.js) antes del módulo
globalThis.window = globalThis;
createRequire(import.meta.url)('../public/js/direcciones.js');
const { camposDeTexto, revisarLote, sePuedeGuardar, filaDeLote } = await import('../src/pqr/lote.js');

const QUEJA = '441181\n2026-10-21\nNOMBRE APELLIDO\n3000000000\nCR 38 # 91 83 MANRIQUE CENTRAL No.2\nSOLICITO LA LIMPIEZA DEL FRENTE';

test('camposDeTexto saca los datos de la queja como el formulario', () => {
    const c = camposDeTexto(QUEJA);
    assert.equal(c.campos.id, '441181');
    assert.equal(c.campos.fecha, '2026-10-21');
    assert.equal(c.campos.nombre, 'NOMBRE APELLIDO');
    assert.equal(c.campos.telefono, '3000000000');
    assert.match(c.campos.direccion, /^CR 38 # 91 83/);
    assert.equal(c.texto, QUEJA);
});

test('revisarLote: nuevo, ya guardado, repetido en el lote, sin ID y sin texto', () => {
    const otra = QUEJA.replace('441181', '441200');
    const items = [camposDeTexto(QUEJA), camposDeTexto(otra), camposDeTexto(QUEJA.replace('NOMBRE APELLIDO', 'PEDRO PEREZ')),
        camposDeTexto('SOLICITO CORTE\nCR 50 # 10 20'), { texto: '', campos: {}, error: 'no tiene texto' }];
    const guardados = [{ id: 'x', radicado: '441200' }];
    const r = revisarLote(items, guardados);
    assert.deepEqual(r.map(x => x.estado), ['nuevo', 'existe', 'repetida', 'sinid', 'error']);
    assert.equal(r[1].ya.id, 'x');
    assert.equal(r[2].de, 1);   // el mismo ID de la foto 1
    assert.ok(r[3].faltan.includes('fecha'));
    assert.deepEqual(r[0].faltan, []);
});

test('revisarLote: al escribir el ID que faltaba pasa a nuevo', () => {
    const it = camposDeTexto('SOLICITO CORTE\nCR 50 # 10 20');
    assert.equal(revisarLote([it], [])[0].estado, 'sinid');
    it.campos.id = '450001';
    assert.equal(revisarLote([it], [])[0].estado, 'nuevo');
});

test('sePuedeGuardar: solo nuevos o sin ID', () => {
    assert.deepEqual(['nuevo', 'sinid', 'existe', 'repetida', 'error'].map(sePuedeGuardar), [true, true, false, false, false]);
});

test('filaDeLote: PQR abierto con la queja leída y sin visita inventada', () => {
    const f = filaDeLote(camposDeTexto(QUEJA), '2026-12-02T10:00:00.000Z');
    assert.equal(f.radicado, '441181');
    assert.equal(f.fecha_pqr, '2026-10-21');
    assert.equal(f.estado, 'abierto');
    assert.equal(f.respuesta, '');
    assert.equal(f.queja, QUEJA);
    assert.equal(f.visita.resultado, undefined);
    assert.equal(f.visita.fechaVisita, undefined);
    assert.equal(typeof f.visita.cobro, 'boolean');
    assert.equal(filaDeLote({ texto: 'x', campos: { id: '1' } }).fecha_pqr, null);
});
