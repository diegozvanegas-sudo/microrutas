import test from 'node:test';
import assert from 'node:assert/strict';
import { sinSubir, htmlSinSubir } from '../src/sin_subir.js';

function almacen(d) { const k = Object.keys(d); return { length: k.length, key: (i) => k[i], getItem: (x) => (x in d ? (typeof d[x] === 'string' ? d[x] : JSON.stringify(d[x])) : null) }; }

test('sin nada pendiente no hay aviso', () => {
    assert.deepEqual(sinSubir(almacen({})), []);
    assert.deepEqual(sinSubir(almacen({ subsanaciones_visitas_cola: [], revisiones_cola: {}, descuentos_lista: [{ id: 1 }] })), []);
    assert.equal(htmlSinSubir([]), '');
});

test('cuenta lo de todas las secciones y lleva a cada una', () => {
    const r = sinSubir(almacen({
        subsanaciones_visitas_cola: [{ id: 'LOCAL-1' }, { id: 'LOCAL-2' }], revisiones_cola: { a: {} }, informes_sin_subir: { '2026-12-24': 1 },
        tramos_locales: { t: {} }, tramos_geo_pend: { t: {} }, criticos_locales: { c: {} },
        descuentos_lista: [{ id: 1, pendiente: true }, { id: 2 }], cruce_reportes: [{ id: 1, pendiente: true }],
        'despacho_2026-12-24': {}, 'despacho_2026-12-24_sin_enviar': '1'
    }));
    assert.equal(r.length, 9);
    assert.equal(r[0].texto, '2 visitas');
    assert.equal(r.find((x) => x.href === 'revision.html').texto, '1 revisión de LV o RyT');
    assert.equal(r.reduce((s, x) => s + x.n, 0), 10);
    assert.match(htmlSinSubir(r), /10 cosas sin subir/);
});

test('una copia dañada no rompe el encabezado', () => {
    assert.deepEqual(sinSubir(almacen({ subsanaciones_visitas_cola: '{mal', descuentos_lista: '"pendiente":true' })), []);
});
