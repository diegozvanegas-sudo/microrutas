// Pruebas del filtro de la pre-ruta del Mapa rápido (public/js/filtro_ruta.js). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const ctx = { window: {} };
vm.runInNewContext(await readFile(new URL('../public/js/filtro_ruta.js', import.meta.url), 'utf8'), ctx);
const F = ctx.window.FiltroRuta;
const plano = (v) => JSON.parse(JSON.stringify(v));

test('filtro de la pre-ruta: se ven las elegidas y las demás quedan ocultas', () => {
    assert.deepEqual(plano(F.visibles(['2', '4'], ['1', '2', '3', '4', 'esp'])), ['2', '4']);
    assert.deepEqual(plano(F.ocultas(['2', '4'], ['1', '2', '3', '4', 'esp'])), ['1', '3', 'esp']);
});

test('filtro de la pre-ruta: sin ninguna elegida en la ruta se ven todas y ninguna queda oculta', () => {
    assert.deepEqual(plano(F.visibles([], ['1', '2'])), ['1', '2']);
    assert.deepEqual(plano(F.visibles(['7'], ['1', '2'])), ['1', '2']);
    assert.deepEqual(plano(F.ocultas(['7'], ['1', '2'])), []);
    assert.deepEqual(plano(F.visibles(['2'], [])), []);
});

test('filtro de la pre-ruta: cada toque muestra u oculta solo esa cuadrilla', () => {
    const p = ['1', '2', '3'];
    assert.deepEqual(plano(F.alternar(['2'], p, '1')), ['2', '1']);
    assert.deepEqual(plano(F.alternar(['1', '2'], p, '1')), ['2']);
    assert.deepEqual(plano(F.alternar([], p, '1')), ['2', '3'], 'se veían todas: se oculta solo la tocada');
    assert.deepEqual(plano(F.alternar(['2'], p, '2')), p, 'al ocultar la última vuelven todas');
    assert.deepEqual(plano(F.alternar(['7', '2'], p, '3')), ['7', '2', '3'], 'conserva lo elegido de otra ruta');
});

test('filtro de la pre-ruta: lo guardado dañado no rompe el mapa', () => {
    for (const malo of [null, {}, 'x', { est: 'pendiente', cuad: 2 }]) assert.deepEqual(plano(F.valido(malo)), { est: ['pendiente'], cuad: ['2', '4'] });
    assert.deepEqual(plano(F.valido({ est: [], cuad: [2] })), { est: [], cuad: ['2'] }, 'vacío a propósito se respeta');
});

test('Mapa rápido: la pre-ruta solo se suelta en soltarRuta y los lotes aparte no la reemplazan', async () => {
    const h = await readFile(new URL('../mapa_rapido.html', import.meta.url), 'utf8');
    const sueltas = h.split(/\r?\n/).filter((l) => /estadoRuta = null/.test(l) && !/^\s*var /.test(l));
    assert.equal(sueltas.length, 1, 'usar soltarRuta(): suelto deja la leyenda y los colores pegados');
    assert.ok(!/function \(\w+\) \{ ir\(\[/.test(h), 'recordatorios y descripciones abren con verAparte()');
});
