// Posibles hallazgos y Buena operación encima del mapa (src/mapa/mensajes_datos.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { apagada, lotesAqui, vistaHallazgos, vistaBuenas } from '../src/mapa/mensajes_datos.js';
import { HALLAZGOS, hallazgosArbol } from '../src/subsanaciones/hallazgos.js';
import { BUENAS } from '../src/subsanaciones/buenaoperacion.js';

test('hallazgos: todos, por palabra, sin resultados y solo árboles con su dirección', () => {
    const n = (h) => (h.match(/data-mc-copiar/g) || []).length;
    const todo = vistaHallazgos('', false, '');
    assert.equal(n(todo.lista), HALLAZGOS.length);
    const nada = vistaHallazgos('zzzqqq', false, '');
    assert.equal(nada.lista, '');
    assert.equal(nada.conDir, false);
    assert.match(nada.cuenta, /Nada con/);
    const arb = vistaHallazgos('', true, 'Cra 50 <b>');
    assert.equal(n(arb.lista), hallazgosArbol().length);
    assert.equal(arb.conDir, true);
    assert.ok(arb.lista.includes('Cra 50 &#60;b&#62;') && !arb.lista.includes('Cra 50 <b>'), 'lo escrito no entra como HTML');
});

test('buena operación: marcados, solo marcados y sin marcados', () => {
    const x = vistaBuenas('', 'Las Palmas', [0, 2], false);
    assert.equal(x.lista.match(/ checked/g).length, 2);
    assert.match(x.cuenta, new RegExp('^' + BUENAS.length + ' mensajes · 2 marcados$'));
    assert.equal(vistaBuenas('', '', [2], true).lista.match(/data-mc-marcar/g).length, 1);
    assert.match(vistaBuenas('', '', [], true).cuenta, /No hay marcados/);
});

test('lotes de aquí: el de encima y los cercanos (300 m) con microrruta y dirección; sin datos no falla', () => {
    const d = {
        lotes: { Z1CC0001: { lote: '10', d: 'Calle 1' }, Z1CC0002: { lote: 'NA', d: 'Calle 2' }, Z1CC0003: { lote: '30', d: 'Lejos' } },
        centros: { 10: [6.25, -75.57], Z1CC0002: [6.251, -75.57], 30: [6.3, -75.57] },
        puntos: { 10: [[6.25, -75.57], [6.2501, -75.57]] }
    };
    const r = lotesAqui(d, 6.2502, -75.57, { lote: '10', mr: 'Z1CC0001', dist: 0 });
    assert.deepEqual(r.lote, { lote: '10', mr: 'Z1CC0001', d: 'Calle 1', dist: 0 });
    assert.deepEqual(r.cercanos.map((c) => [c.lote, c.mr, c.d]), [['10', 'Z1CC0001', 'Calle 1'], ['', 'Z1CC0002', 'Calle 2']]);
    assert.ok(r.cercanos[0].dist < 12);
    assert.deepEqual(lotesAqui({}, 6.25, -75.57, null), { lote: null, cercanos: [] });
});

test('permisos: lo que el administrador apagó no se abre; sin copia de permisos, sí', () => {
    assert.equal(apagada(null, 'hallazgos'), false);
    assert.equal(apagada({ ocultas: [] }, 'hallazgos'), false);
    assert.equal(apagada({ ocultas: ['hallazgos'] }, 'hallazgos'), true);
    assert.equal(apagada({ ocultas: ['subsanaciones'] }, 'buenas'), true);
    assert.equal(apagada({ admin: true, instalacion: ['buenas'] }, 'buenas'), true);
});

test('el mapa abre las dos encima y conserva el enlace por si el código no baja', () => {
    for (const p of ['mapa_rapido.html', 'manto_verde.html']) {
        const t = readFileSync(new URL('../' + p, import.meta.url), 'utf8');
        assert.match(t, /import\('\/src\/mapa\/mensajes_ui\.js'\)/);
        assert.match(t, /href="subsanaciones\.html\?herramienta=hallazgos" data-registrar="hallazgos"/);
    }
});
