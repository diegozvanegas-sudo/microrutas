import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { contraste, colorCuadrilla, colorTextoCuadrilla } from '../src/mapa/colores_cuadrilla.js';

const leer = (f) => fs.readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');

test('el gris de los textos secundarios se lee (4,5) sobre blanco, el fondo y los verdes suaves', () => {
    for (const f of ['contrato', 'diario', 'pqr', 'subsanaciones']) {
        const gris = /--muted: (#[0-9a-f]{6})/.exec(leer(f + '/estilos.css'))[1];
        for (const fondo of ['#ffffff', '#f3f6f5', '#e7f6ee', '#f1f5f9']) assert.ok(contraste(gris, fondo) >= 4.5, f + ' ' + gris + ' sobre ' + fondo);
    }
});

test('el botón verde de WhatsApp se lee con letra blanca', () => {
    for (const f of ['subsanaciones/estilos.css', 'mapa/rapido.css']) {
        const verde = /\.wa \{ color: #fff; background: (#[0-9a-f]{6})/.exec(leer(f))[1];
        assert.ok(contraste('#ffffff', verde) >= 4.5, f + ' ' + verde);
    }
});

test('la etiqueta de cada cuadrilla, de C1 a C11, se lee', () => {
    for (let c = 1; c <= 11; c++) assert.ok(contraste(colorTextoCuadrilla(c), colorCuadrilla(c)) >= 4.5, 'C' + c);
});
