// Pruebas de los enlaces largos al Mapa rápido (src/enlace_mapa.js y public/js/mapa_modos.js). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { TOPE_ENLACE, enlaceMapa, volverDe, pedido, hashLimpio } from '../src/enlace_mapa.js';
import { urlMapa } from '../src/subsanaciones/ubicardir.js';

const ctx = { window: {}, URLSearchParams, encodeURIComponent };
vm.runInNewContext(await readFile(new URL('../public/js/mapa_modos.js', import.meta.url), 'utf8'), ctx);
const M = ctx.window.MapaModos;
const partes = (u) => { const x = new URL(u, 'https://ejemplo.com/'); return { search: x.search, hash: x.hash }; };
const lotes = Array.from({ length: 700 }, (_, i) => String(1000 + i));
const larga = 'lote=' + lotes.join(',');

test('enlace corto: queda igual que siempre', () => {
    assert.equal(enlaceMapa('mapa_rapido.html?lote=532,371&hechos=371'), 'mapa_rapido.html?lote=532,371&hechos=371');
    assert.equal(enlaceMapa('mapa_rapido.html'), 'mapa_rapido.html');
    assert.equal(M.enlace('mapa_rapido.html', '?lote=532'), 'mapa_rapido.html?lote=532');
    assert.equal(M.enlace('/x/mapa_rapido.html', ''), '/x/mapa_rapido.html');
});
test('enlace largo: nada llega al servidor y el mapa lee todos los lotes', () => {
    const p = partes(enlaceMapa('mapa_rapido.html?' + larga));
    assert.equal(p.search, '');
    assert.deepEqual(new URLSearchParams(M.busqueda(p)).get('lote').split(','), lotes);
});
test('el tope es el mismo en los dos archivos, y justo en el borde todavía va con «?»', () => {
    assert.equal(M.TOPE_ENLACE, TOPE_ENLACE);
    const justo = 'lote=' + '1'.repeat(TOPE_ENLACE - 5);
    for (const [q, sep] of [[justo, '?'], [justo + '1', '#?']]) {
        assert.equal(enlaceMapa('mapa_rapido.html?' + q), 'mapa_rapido.html' + sep + q);
        assert.equal(M.enlace('mapa_rapido.html', q), 'mapa_rapido.html' + sep + q);
    }
});
test('un «#» cualquiera no se confunde con lo pedido', () => {
    assert.equal(M.busqueda({ search: '?lote=5', hash: '#12/6.2/-75.5' }), '?lote=5');
    assert.equal(M.busqueda({ search: '', hash: '' }), '');
});
test('ida a Subsanaciones y regreso: corto con &volver, largo con #volver', () => {
    for (const q of ['lote=532&abrir=532', larga + '&abrir=1000']) {
        const mapa = M.enlace('mapa_rapido.html', q), p = partes(M.conVolver('subsanaciones.html?subsanar=SUB-1', mapa));
        assert.ok(p.search.length < 2000);
        assert.equal(new URLSearchParams(p.search).get('subsanar'), 'SUB-1');
        assert.equal(volverDe(p.search, p.hash), mapa);
        assert.equal(hashLimpio(p.hash), '');
    }
});
test('solo se regresa al mapa: otra dirección no se acepta; los demás «#» se conservan', () => {
    for (const mala of ['https://otra.com', 'javascript:alert(1)', 'mapa_rapido.html.otra.com', 'mapa_rapido.html#x']) {
        assert.equal(volverDe('?volver=' + encodeURIComponent(mala), ''), '');
        assert.equal(volverDe('', '#volver=' + encodeURIComponent(mala)), '');
    }
    assert.equal(volverDe('', '#volver=%E0%A4%A'), '');
    assert.equal(hashLimpio('#auditar'), '#auditar');
});
test('Ubicar direcciones: con muchos lotes también sale con «#?»', () => {
    const u = urlMapa([{ lotes: lotes.map((l) => ({ lote: l })) }]);
    assert.ok(u.startsWith('mapa_rapido.html#?lote='));
});
test('crear pre-ruta con muchos lotes: Subsanaciones los lee todos y limpia el enlace', () => {
    const consulta = 'preruta=' + encodeURIComponent(lotes.join(',')) + '&cuad=2';
    for (const u of [enlaceMapa('subsanaciones.html?' + consulta), M.enlace('subsanaciones.html', consulta)]) {
        const p = partes(u), q = new URLSearchParams(pedido(p.search, p.hash));
        assert.equal(p.search, '');
        assert.deepEqual(q.get('preruta').split(','), lotes);
        assert.equal(q.get('cuad'), '2');
        assert.equal(hashLimpio(p.hash), '');
    }
    assert.equal(pedido('?preruta=5', '#auditar'), '?preruta=5');
});
