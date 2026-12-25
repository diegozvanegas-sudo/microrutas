// Copia de las visitas en el equipo, compacta (src/visitas_copia.js) y su lectura dentro de mapa_rapido.html. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { empacar, desempacar } from '../src/visitas_copia.js';

const COLS = Array.from({ length: 30 }, (_, i) => 'ÍTEM DE LA VISITA NÚMERO ' + i);
const visita = (n) => Object.assign({ ID: 'SUB-' + n, ESTADO: 'PENDIENTE', 'OBSERVACIONES NOVEDADES': '' }, Object.fromEntries(COLS.map((c) => [c, 'SI'])));
const copia = () => ({ t: 5, items: ['a'], rutas: [{ lote: '1' }], registros: [visita(1), { ID: 'OPE-2', LOCAL: true, nulo: null, cero: 0, lista: ['x'], solo: 'aquí' }, { ID: 'SUB-3' }] });
const pasar = (c) => JSON.parse(JSON.stringify(empacar(c)));

test('ida y vuelta exacta: columnas distintas, null, cero, listas y lo demás de la copia', () => {
    assert.deepEqual(desempacar(pasar(copia())), copia());
    assert.deepEqual(desempacar(pasar({ registros: [] })), { registros: [] });
});
test('las copias de antes y las vacías se leen igual', () => {
    assert.deepEqual(desempacar(copia()), copia());
    assert.equal(desempacar(null), null);
    assert.deepEqual(empacar({ rutas: [] }), { rutas: [] });
});
test('con 3.000 visitas ocupa menos de la mitad', () => {
    const c = { registros: Array.from({ length: 3000 }, (_, i) => visita(i)) };
    assert.ok(JSON.stringify(empacar(c)).length < JSON.stringify(c).length / 2);
});
test('mapa_rapido.html y manto_verde.html leen lo mismo', () => {
    ['mapa_rapido.html', 'manto_verde.html'].forEach((p) => {
        const h = readFileSync(new URL('../' + p, import.meta.url), 'utf8'), i = h.indexOf('function abrirCopia(c)');
        const abrir = new Function(h.slice(i, h.indexOf('\n    }', i) + 6) + '; return abrirCopia;')();
        assert.deepEqual(abrir(pasar(copia())).registros, copia().registros, p);
        assert.deepEqual(abrir(copia()), copia());
    });
});
