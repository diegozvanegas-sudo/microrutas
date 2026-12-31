// ✏️ Editor de Manto Verde: secciones, cortes, uniones y el texto completo. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abrir, cerrar, area, unir, restar, organizar, agregarParte, pasarParte, conDibujos, limpiarDoc, faltaDoc, descripcionCompleta, areaDoc, anilloSeCruza, puntoDentro, aGrados, deGrados, MAX } from '../src/mapa/manto_lote.js';

const KY = .1111949, KX = KY * Math.cos(6.28 * Math.PI / 180);
const c = (x, y, w, h) => { const f = (a, b) => [Math.round((a + 5000) / KX), Math.round((b + 5000) / KY)]; return [f(x, y), f(x + w, y), f(x + w, y + h), f(x, y + h), f(x, y)]; };
const cerca = (a, b, e = 8) => assert.ok(Math.abs(a - b) <= e, `${a} no es ${b}`);
const doc = (secciones) => ({ mr: 'Z1CC0001', descripcion: 'Parque', direccion: '', estado: 'revisar', nota: '', secciones, dibujos: [] });
const sec = (id, ...ps) => ({ id, nombre: '', texto: 'texto ' + id, g: cerrar(ps.map((r) => [r])) });

test('manto lote: comprimir y abrir da lo mismo, y los grados van y vuelven', () => {
    const m = [[c(0, 0, 20, 10), c(5, 2, 5, 5)]];
    assert.deepEqual(abrir(cerrar(m)), m);
    assert.deepEqual(deGrados(aGrados([123, -45])), [123, -45]);
    cerca(area(m), 175);
});
test('manto lote: unir y quitar; quitar por dentro deja un hueco y lo lejano no cambia', () => {
    const a = [c(0, 0, 20, 10)];
    cerca(area(unir([a, [c(10, 0, 20, 10)]])), 300);
    assert.equal(unir([a, [c(20, 0, 20, 10)]]).length, 1);
    const h = restar([a], [[c(5, 2, 5, 5)]]);
    assert.equal(h[0].length, 2); cerca(area(h), 175);
    assert.deepEqual(restar([a], [[c(500, 500, 5, 5)]]), [a]);
    assert.deepEqual(restar([a], [[c(-5, -5, 50, 50)]]), []);
    assert.deepEqual(unir([]), []);
});
test('manto lote: organizar junta por texto, da lo montado a la más pequeña y conserva la que queda sin sitio', () => {
    const s = organizar([{ clave: 'grande', g: [[c(0, 0, 40, 40)]] }, { clave: 'chica', g: [[c(0, 0, 10, 10)]] }, { clave: 'grande', g: [[c(40, 0, 10, 40)]] }, { clave: 'copia', g: [[c(0, 0, 10, 10)]] }]);
    const de = (k) => s.find((x) => x.clave === k);
    assert.equal(s.length, 3); cerca(area(de('grande').m), 1900, 25); assert.equal(de('grande').m.length, 1);
    cerca(area(de('chica').m) + area(de('copia').m), 100);
    assert.equal(s.at(-1).m.length, 0);
});
test('manto lote: agregar no cuenta dos veces lo de otra sección, y se une a la suya si se tocan', () => {
    const d = doc([sec('a', c(0, 0, 10, 10)), sec('b', c(100, 0, 10, 10))]);
    assert.equal(agregarParte(d, [c(5, 0, 15, 10)], 'a'), 'a'); assert.equal(d.secciones[0].g.length, 1); cerca(areaDoc(d), 300);
    const n = agregarParte(d, [c(95, 0, 20, 10)], ''); cerca(areaDoc(d), 400); assert.equal(d.secciones.find((s) => s.id === n).nombre, 'Parte nueva');
    assert.equal(agregarParte(d, [c(1, 1, 5, 5)], ''), '');
});
test('manto lote: pasar una parte a otra sección no cambia el área', () => {
    const d = doc([sec('a', c(0, 0, 10, 10), c(30, 0, 10, 10)), sec('b', c(100, 0, 10, 10))]), antes = areaDoc(d);
    assert.equal(pasarParte(d, 'a', 1, 'b'), true); assert.deepEqual(d.secciones.map((s) => s.g.length), [1, 2]); cerca(areaDoc(d), antes, 1);
    assert.equal(pasarParte(d, 'a', 9, 'b'), false); assert.equal(pasarParte(d, 'a', 0, 'a'), false);
});
test('manto lote: lo de «Dibujar parte» entra una sola vez y no toca el original', () => {
    const d = doc([sec('a', c(0, 0, 10, 10))]), f = (r) => r.slice(0, -1).map(aGrados), ds = [{ id: '1', tipo: 'agregar', forma: f(c(50, 0, 10, 10)) }, { id: '2', tipo: 'quitar', forma: f(c(0, 0, 5, 10)) }];
    const r = conDibujos(d, ds);
    cerca(areaDoc(r), 150); cerca(areaDoc(d), 100); assert.deepEqual(r.dibujos, ['1', '2']); assert.equal(conDibujos(r, ds), r);
});
test('manto lote: detecta líneas cruzadas y el número cae dentro, aun con hueco', () => {
    assert.equal(anilloSeCruza(c(0, 0, 10, 10)), false);
    const q = c(0, 0, 10, 10); assert.equal(anilloSeCruza([q[0], q[2], q[1], q[3], q[0]]), true);
    const m = [[c(0, 0, 30, 30), c(5, 5, 20, 20)]], p = puntoDentro(m); cerca(area(restar(m, [[[[p[0] - 5, p[1] - 5], [p[0] + 5, p[1] - 5], [p[0] + 5, p[1] + 5], [p[0] - 5, p[1] + 5], [p[0] - 5, p[1] - 5]]]])), 500 - 1.2, 2);
});
test('manto lote: el texto completo separa cada sección', () => {
    const d = doc([sec('a', c(0, 0, 10, 10)), { id: 'b', nombre: 'Talud', texto: '', g: [] }]);
    assert.match(descripcionCompleta(d), /^Parque\n\nSECCIÓN 1 \((99|100|101) m²\): texto a\n\nSECCIÓN 2 · Talud \(sin dibujo\): Por describir\.$/);
    const solo = doc([{ ...sec('a', c(0, 0, 10, 10)), texto: 'PARQUE' }]); assert.equal(descripcionCompleta(solo), 'Parque');
    assert.equal(descripcionCompleta(doc([])), 'Parque');
    const larga = 'Zona verde '.repeat(40), dos = { ...doc([{ ...sec('a', c(0, 0, 10, 10)), texto: larga.slice(0, 250) }, sec('b', c(50, 0, 5, 5))]), descripcion: larga };
    assert.match(descripcionCompleta(dos), /SECCIÓN 1 .*Zona principal/);
});
test('manto lote: qué falta para guardar', () => {
    const d = doc([sec('a', c(0, 0, 10, 10)), { id: 'v', nombre: ' ', texto: '', g: [] }]);
    assert.equal(limpiarDoc(d).secciones.length, 1); assert.equal(faltaDoc(limpiarDoc(d)), null);
    assert.equal(faltaDoc(limpiarDoc({ ...d, descripcion: '  ' })).campo, 'descripcion');
    assert.equal(faltaDoc({ ...d, secciones: [{ ...d.secciones[0], texto: 'x'.repeat(MAX.texto + 1) }] }).id, 'a');
});
