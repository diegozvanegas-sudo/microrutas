import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mezclarParadas, porCuadrilla, aCopia, idParada, cuadDe, momentoTexto } from '../src/mapa/preruta.js';

var filas = [
    { cuadrilla: '2', lote: '371', fecha_ejecucion: '2026-12-01', orden: 2, cargada: '2026-12-01T13:00:00+00:00', en_curso: null, sin_fotos: 'Orden público', despues: true, por_llegada: false },
    { cuadrilla: '2', lote: '289', fecha_ejecucion: '2026-11-28', orden: 1, cargada: '2026-11-28T15:30:00+00:00', en_curso: '2026-11-28T16:00:00+00:00', sin_fotos: null, despues: false, por_llegada: false }
];

test('pre-ruta desde el mapa: suma lotes nuevos y conserva lo que tenía cada parada', () => {
    var m = mezclarParadas(filas, [{ id: '0532', fecha: '2026-12-03' }], '2026-12-03T14:00:00.000Z');
    assert.deepEqual(m.agregados, ['532']);
    assert.deepEqual(m.paradas.map(function (p) { return p.lote; }), ['289', '371', '532']);   // en el orden guardado
    assert.equal(m.paradas[0].encurso, '2026-11-28T16:00:00+00:00');
    assert.equal(m.paradas[1].sinfotos, 'Orden público');
    assert.equal(m.paradas[1].despues, true);
    assert.equal(m.paradas[2].cargada, '2026-12-03T14:00:00.000Z');
    assert.equal(m.paradas[2].fecha, '2026-12-03');
});

test('pre-ruta desde el mapa: lote repetido queda con la fecha de ejecución más reciente', () => {
    var m = mezclarParadas(filas, [{ id: '289', fecha: '2026-12-02' }, { id: '371', fecha: '2026-11-20' }], 'x');
    assert.deepEqual(m.actualizados, ['289']);
    assert.deepEqual(m.iguales, ['371']);
    assert.equal(m.paradas.length, 2);
    assert.equal(m.paradas[0].fecha, '2026-12-02');
    assert.equal(m.paradas[1].fecha, '2026-12-01');
});

test('pre-ruta desde el mapa: el orden «por llegada» de la cuadrilla se mantiene en las nuevas', () => {
    var m = mezclarParadas([Object.assign({}, filas[0], { por_llegada: true })], [{ id: 'z2cc0067', fecha: '2026-12-03' }], 'x');
    assert.equal(m.paradas[1].lote, 'Z2CC0067');
    assert.equal(m.paradas[1].llegada, true);
    assert.equal(m.paradas[0].llegada, true);
    assert.deepEqual(mezclarParadas([], [{ id: '7', fecha: '' }], 'x').paradas.map(function (p) { return p.lote; }), ['7']);
});

test('pre-ruta desde el mapa: grupos por cuadrilla, identificadores y copia del equipo', () => {
    assert.equal(idParada(' 0289 '), '289');
    assert.equal(cuadDe('C 4'), '4');
    var g = porCuadrilla([{ id: '1', cuad: '2' }, { id: '2', cuad: 'C7' }, { id: '3', cuad: '2' }]);
    assert.deepEqual(g.map(function (x) { return [x.cuad, x.lotes.length]; }), [['2', 2], ['7', 1]]);
    assert.equal(momentoTexto('2026-12-03T14:05:09Z'), '03/12/2026 09:05:09');
    var c = aCopia([filas[1]])[0];
    assert.equal(c.fecha, '28/11/2026');
    assert.equal(c.lote, '289');
    assert.equal(c.cargada, '28/11/2026 10:30:00');
    assert.equal(c.orden, '1');
});

// ✕ Quitar de la pre-ruta desde la ficha del mapa
import { quitarParadas, cuadrillasConLote } from '../src/mapa/preruta.js';

test('quitarParadas saca solo ese lote y conserva el orden y lo demás', () => {
    var base = [
        { lote: '0297', fecha_ejecucion: '2026-12-01', orden: 2, cargada: 'a', sin_fotos: 'x', despues: true },
        { lote: '371', fecha_ejecucion: '2026-12-02', orden: 1 },
        { lote: 'z2cc0100', orden: 3 },
    ];
    var q = quitarParadas(base, '297');
    assert.equal(q.quitado, true);
    assert.deepEqual(q.paradas.map((p) => p.lote), ['371', 'Z2CC0100']);
    assert.deepEqual(q.antes.map((p) => p.lote), ['371', '297', 'Z2CC0100']);
    assert.equal(q.antes[1].sinfotos, 'x');
    assert.equal(quitarParadas(base, 'Z2CC0100').paradas.length, 2);
});

test('quitarParadas: si no estaba, no cambia nada; si era el único, queda vacía', () => {
    assert.equal(quitarParadas([{ lote: '371' }], '297').quitado, false);
    var q = quitarParadas([{ lote: '297' }], '297');
    assert.equal(q.quitado, true);
    assert.deepEqual(q.paradas, []);
});

test('cuadrillasConLote mira la copia de Subsanaciones', () => {
    var rutas = [{ cuadrilla: '2', lote: '297' }, { cuadrilla: 'C5', lote: '0297' }, { cuadrilla: '2', lote: '371' }];
    assert.deepEqual(cuadrillasConLote(rutas, '297'), ['2', '5']);
    assert.deepEqual(cuadrillasConLote(rutas, '999'), []);
    assert.deepEqual(cuadrillasConLote(null, '297'), []);
});
