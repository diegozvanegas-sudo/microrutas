import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { armarLista } from '../src/mapa/lista_lotes.js';
import { icono } from '../src/mapa/iconos.js';

var caja = { sur: 6.2, norte: 6.3, oeste: -75.6, este: -75.5 };
var lote = (id, titulo, lat, lng) => ({ id: id, titulo: titulo, detalle: 'C2', lat: lat, lng: lng });

test('lista: vacía, sin recuadro o con datos malos no inventa lotes', () => {
    assert.deepEqual(armarLista(null, caja), { items: [], total: 0 });
    assert.deepEqual(armarLista([lote('a', 'Lote 1', 6.25, -75.55)], null), { items: [], total: 0 });
    assert.equal(armarLista([null, { titulo: 'sin id', lat: 6.25, lng: -75.55 }, { id: 'b', lat: 'x', lng: -75.55 }], caja).total, 0);
});

test('lista: el borde entra, lo de afuera no, y un id repetido se queda una vez', () => {
    var r = armarLista([
        lote('fuera', 'Fuera', 6.31, -75.55),
        lote('norte', 'Norte', 6.3, -75.55),
        lote('sur', 'Sur', 6.2, -75.5),
        lote('sur', 'Sur repetido', 6.25, -75.55),
        lote('medio', 'Medio', 6.25, -75.55)
    ], caja);
    assert.equal(r.total, 3);
    assert.deepEqual(r.items.map((x) => x.id), ['medio', 'norte', 'sur']);
    assert.equal(r.items[2].titulo, 'Sur');
});

test('lista: orden en español y tope, el total cuenta los que no se muestran', () => {
    var items = [];
    for (var i = 0; i < 45; i++) items.push(lote('id' + i, 'Lote ' + String(i).padStart(2, '0'), 6.25, -75.55));
    items.push(lote('n', 'Ñandú', 6.25, -75.55));
    items.push(lote('a', 'Área', 6.25, -75.55));
    var r = armarLista(items, caja);
    assert.equal(r.total, 47);
    assert.equal(r.items.length, 40);
    assert.equal(r.items[0].titulo, 'Área');
    assert.equal(armarLista(items, caja, 0).items.length, 0);
    assert.equal(armarLista(items, caja, 2).items.length, 2);
});

test('ícono: el trazo pedido y nada si el nombre no existe', () => {
    var svg = icono('foto');
    assert.match(svg, /^<svg class="icono" viewBox="0 0 24 24" aria-hidden="true"/);
    assert.match(svg, /<path /);
    assert.equal(icono('no-existe'), '');
    assert.equal(icono('girar'), icono('brujula'));
});

test('tokens: no repiten un color de cuadrilla y la página los importa', () => {
    var tokens = readFileSync(new URL('../src/mapa/tokens.css', import.meta.url), 'utf8');
    var css = readFileSync(new URL('../src/mapa/pagina.css', import.meta.url), 'utf8');
    ['#16a34a', '#2563eb', '#dc2626', '#9333ea', '#ea580c', '#0891b2', '#be123c', '#4d7c0f', '#ca8a04', '#0f766e', '#f9a8d4', '#64748b'].forEach(function (hex) {
        assert.equal(tokens.toLowerCase().includes(hex), false, hex);
    });
    assert.match(tokens, /--control: 36px/);
    assert.match(tokens, /--control: 44px/);
    assert.match(tokens, /--letra-sm: 12px/);
    assert.match(tokens, /--letra-xl: 20px/);
    assert.match(tokens, /--sombra:/);
    assert.match(tokens, /--sombra-alta:/);
    assert.match(css, /@import "\.\/tokens\.css"/);
});
