import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { colorCuadrilla } from '../src/mapa/colores_cuadrilla.js';

test('Subsanaciones usa la misma paleta del mapa, sin una copia propia', () => {
    const app = fs.readFileSync(new URL('../src/subsanaciones/app.js', import.meta.url), 'utf8');
    assert.doesNotMatch(app, /COLORES_CUAD\b/);
    assert.match(app, /from '\.\.\/mapa\/colores_cuadrilla\.js'/);
});

test('C1 a C10 conservan su color y C11 no repite el de C1', () => {
    const antes = ['#16a34a', '#2563eb', '#dc2626', '#9333ea', '#ea580c', '#0891b2', '#be123c', '#4d7c0f', '#ca8a04', '#0f766e'];
    for (let c = 1; c <= 10; c++) assert.equal(colorCuadrilla(c), antes[c % 10]);
    assert.notEqual(colorCuadrilla(11), colorCuadrilla(1));
});
