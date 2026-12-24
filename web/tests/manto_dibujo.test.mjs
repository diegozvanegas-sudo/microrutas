// ✏️ Dibujar parte en Manto Verde: áreas, dibujos que no sirven y permisos. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { areaNeta, areaForma, falta, seCruza, insertar, deFilas, puedeCambiar, esDeManto, redondear, MAX_PUNTOS } from '../src/mapa/manto_dibujo.js';
import { leerManto, areaPol } from '../tools/generar_manto_verde.mjs';

const KY = 111194.9, KX = KY * Math.cos(6.28 * Math.PI / 180);
const m = (x, y) => [-75.55 + x / KX, 6.27 + y / KY];                      // metros → [lon, lat]
const caja = (x, y, w, h) => [m(x, y), m(x + w, y), m(x + w, y + h), m(x, y + h)];
const cerca = (a, b, e = 0.5) => assert.ok(Math.abs(a - b) <= e, `${a} no es ${b}`);

test('dibujar parte: agregar suma y quitar resta', () => {
    const lote = [[caja(0, 0, 20, 10)]];
    cerca(areaNeta(lote), 200);
    cerca(areaNeta(lote, [[caja(30, 0, 5, 10)]]), 250);
    cerca(areaNeta(lote, [], [[caja(0, 0, 5, 10)]]), 150);
    cerca(areaNeta(lote, [[caja(30, 0, 5, 10)]], [[caja(0, 0, 5, 10)]]), 200);
});

test('dibujar parte: lo montado no se cuenta dos veces y quitar por fuera no resta', () => {
    const lote = [[caja(0, 0, 20, 10)]];
    cerca(areaNeta(lote, [[caja(15, 0, 10, 10)]]), 250);
    cerca(areaNeta(lote, [[caja(0, 0, 20, 10)]]), 200);
    cerca(areaNeta(lote, [], [[caja(-5, 0, 10, 10)]]), 150);
    cerca(areaNeta(lote, [], [[caja(100, 0, 10, 10)]]), 200);
    cerca(areaNeta(lote, [], [[caja(0, 0, 10, 10)], [caja(5, 0, 10, 10)]]), 50);
    cerca(areaNeta(lote, [], [[caja(-5, -5, 50, 50)]]), 0);
});

test('dibujar parte: respeta los huecos (una cancha) y se puede llenar', () => {
    const lote = [[caja(0, 0, 20, 10), caja(5, 2, 10, 5)]];
    cerca(areaNeta(lote), 150);
    cerca(areaNeta(lote, [[caja(5, 2, 10, 5)]]), 200);
    cerca(areaNeta(lote, [], [[caja(5, 2, 10, 5)]]), 150);
});

test('dibujar parte: un lote sin dibujo y sin partes da 0; con una parte da la parte', () => {
    assert.equal(areaNeta([], [], []), 0);
    assert.equal(areaNeta([], [], [[caja(0, 0, 5, 5)]]), 0);
    cerca(areaNeta([], [[caja(0, 0, 5, 5)]]), 25);
});

test('dibujar parte: con los lotes reales da la misma área que Manto Verde', () => {
    for (const mr of ['Z1CC0089', 'Z1CC0050', 'Z1CC0072']) {
        const d = leerManto().microrrutas[mr], real = d.partes.reduce((a, p) => a + areaPol(p.g), 0);
        assert.ok(Math.abs(areaNeta(d.partes.map((p) => p.g)) - real) < real * .01, mr);
    }
});

test('dibujar parte: dice por qué no se puede guardar', () => {
    assert.match(falta([]), /3 esquinas/);
    assert.match(falta([m(0, 0), m(5, 0)]), /3 esquinas/);
    assert.equal(falta(caja(0, 0, 5, 5)), '');
    assert.match(falta([m(0, 0), m(5, 5), m(5, 0), m(0, 5)]), /se cruzan/);
    assert.match(falta(caja(0, 0, .5, .5)), /muy pequeño/);
    assert.match(falta([m(0, 0), m(5, 0), m(10, 0)]), /muy pequeño/);
    assert.equal(falta(caja(0, 0, 440, 440)), '');
    assert.match(falta(caja(0, 0, 450, 450)), /demasiado grande/);
    assert.match(falta(Array.from({ length: MAX_PUNTOS + 1 }, (_, i) => m(i, i * i))), /demasiadas/);
    assert.equal(seCruza([m(0, 0), m(10, 0), m(10, 10), m(5, 2), m(0, 10)]), false);   // entrante, sin cruce
});

test('dibujar parte: al corregir, la esquina nueva entra en el lado más cercano', () => {
    const c = caja(0, 0, 10, 10), p = m(10.5, 5), q = m(-.5, 5);
    assert.deepEqual(insertar(c, p), [c[0], c[1], p, c[2], c[3]]);
    assert.deepEqual(insertar(c, q), [...c, q]);                          // el lado que cierra
    assert.deepEqual(insertar([c[0]], p), [c[0], p]);
    cerca(areaForma(insertar(c, p)), 102.5);
    assert.deepEqual(redondear([-75.123456789, 6.123456789]), [-75.1234568, 6.1234568]);
});

test('dibujar parte: una fila dañada de la base se salta', () => {
    const bien = { id: 'a', mr: 'z1cc0089', tipo: 'agregar', forma: caja(0, 0, 5, 5), quien: null };
    const r = deFilas([bien, null, { ...bien, tipo: 'otro' }, { ...bien, forma: 'x' }, { ...bien, forma: [[1, 2], [3, 4]] },
        { ...bien, forma: [[1, 2], [3, '<b>'], [4, 5]] }, { ...bien, forma: [[1, 2], [3, 400], [4, 5]] }, { ...bien, mr: '' }]);
    assert.equal(r.length, 1);
    assert.equal(r[0].mr, 'Z1CC0089');
    assert.equal(r[0].quien, '');
    assert.deepEqual(deFilas(null), []);
});

test('dibujar parte: cada uno corrige lo suyo y el administrador todo', () => {
    assert.equal(puedeCambiar({ usuario: 'a' }, 'a', false), true);
    assert.equal(puedeCambiar({ usuario: 'a' }, 'b', false), false);
    assert.equal(puedeCambiar({ usuario: 'a' }, 'b', true), true);
    assert.equal(puedeCambiar({ usuario: '' }, '', false), false);        // cuenta eliminada y sin sesión
    assert.equal(puedeCambiar({ usuario: '' }, 'b', true), true);
});

test('dibujar parte: las cuadrillas que se dibujan en Manto Verde son las que esa página redibuja', () => {
    const w = {};
    vm.runInNewContext(fs.readFileSync(new URL('../public/js/manto_verde.js', import.meta.url), 'utf8'), { window: w, document: {} });
    for (let c = 1; c <= 11; c++) assert.equal(esDeManto(String(c)), w.MantoVerde.archivo('lotes_' + c) !== 'lotes_' + c, 'cuadrilla ' + c);
    for (const v of ['', null, undefined, '14']) assert.equal(esDeManto(v), false);
});
