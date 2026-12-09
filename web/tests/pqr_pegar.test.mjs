// PQR · pegar un pantallazo (web/src/pqr/pegar.js): qué imagen o texto se toma de lo pegado. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { imagenDePegado, leerPortapapeles } from '../src/pqr/pegar.js';

const archivo = (type) => ({ type, nombre: 'x' });
const item = (kind, type, f) => ({ kind, type, getAsFile: () => f });

test('imagenDePegado: toma la imagen; con solo texto o nada devuelve null', () => {
    const png = archivo('image/png');
    assert.equal(imagenDePegado({ items: [item('string', 'text/plain'), item('file', 'image/png', png)] }), png);
    assert.equal(imagenDePegado({ items: [item('string', 'text/plain')], files: [] }), null);
    assert.equal(imagenDePegado({ items: [], files: [archivo('application/pdf'), png] }), png);
    assert.equal(imagenDePegado(null), null);
});

const clip = (tipos) => ({ types: Object.keys(tipos), getType: async (t) => tipos[t] });

test('leerPortapapeles: la imagen gana sobre el texto; si no, el texto; vacío → null', async () => {
    const img = { size: 10 };
    assert.deepEqual(await leerPortapapeles([clip({ 'text/plain': new Blob(['441181']), 'image/png': img })]), { imagen: img });
    assert.deepEqual(await leerPortapapeles([clip({ 'text/plain': new Blob(['441181\nMARIA']) })]), { texto: '441181\nMARIA' });
    assert.equal(await leerPortapapeles([clip({ 'text/plain': new Blob(['  ']) })]), null);
    assert.equal(await leerPortapapeles([]), null);
});
