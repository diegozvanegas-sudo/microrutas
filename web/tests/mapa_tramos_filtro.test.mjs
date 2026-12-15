import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../src/mapa/tramos_filtro.js';

const L = [
    { id: 'rz:z2-1', zona: 'Zona 2', tramo: 'Recorrido Zona 2 (1 de 2) · 14.1 km: Carrera 103 → Calle 64' },
    { id: 'rz:z1-10', zona: 'Zona 1', tramo: 'Recorrido Zona 1 (10 de 11) · 14.4 km: Calle 73' },
    { id: 'rz:z1-2', zona: 'zona 1', tramo: 'Recorrido Zona 1 (2 de 11) · 11.2 km: Carrera 37 → Carrera 30' },
    { id: 'x1', zona: '', tramo: 'alrededores de La Macarena' },
    { id: 'rz:z2-2', zona: '2', tramo: 'Recorrido Zona 2 (2 de 2) · 15.5 km: Calle 65' },
];

test('zonas: normaliza el nombre, cuenta y ordena (sin zona al final)', () => {
    assert.equal(F.zonaDe({ zona: 'zona 04' }), 'Zona 4');
    assert.equal(F.zonaDe({ zona: '' }), 'Sin zona');
    assert.deepEqual(F.zonas(L), [{ zona: 'Zona 1', n: 2 }, { zona: 'Zona 2', n: 2 }, { zona: 'Sin zona', n: 1 }]);
});

test('sin filtro se ven todos; con zonas solo esas; los ocultos no', () => {
    const p0 = { zonas: [], ocultos: [] };
    assert.equal(L.filter((t) => F.visible(t, p0)).length, 5);
    const p1 = F.alternarZona(F.alternarZona(p0, 'Zona 1'), 'Zona 2');
    assert.deepEqual(L.filter((t) => F.visible(t, p1)).map((t) => t.id).sort(), ['rz:z1-10', 'rz:z1-2', 'rz:z2-1', 'rz:z2-2']);
    const p2 = F.alternarTramo(p1, 'rz:z2-1');
    assert.equal(F.visible(L[0], p2), false);
    assert.equal(F.visible(L[0], p2, 'rz:z2-1'), true, 'el del enlace se ve igual');
    assert.equal(F.visible(L[0], F.alternarTramo(p2, 'rz:z2-1')), true);
    assert.deepEqual(p0, { zonas: [], ocultos: [] }, 'no cambia el pref que recibe');
});

test('deLasZonas ordena por zona y número de tramo (10 después de 2)', () => {
    assert.deepEqual(F.deLasZonas(L, { zonas: [], ocultos: [] }).map((t) => t.id), ['rz:z1-2', 'rz:z1-10', 'rz:z2-1', 'rz:z2-2', 'x1']);
    assert.deepEqual(F.deLasZonas(L, { zonas: ['Zona 2'] }).map((t) => t.id), ['rz:z2-1', 'rz:z2-2']);
});

test('solo este, mostrar y ocultar todos los de las zonas elegidas', () => {
    const solo = F.soloEste({ zonas: ['Zona 1'], ocultos: [] }, L, 'rz:z2-2');
    assert.deepEqual(L.filter((t) => F.visible(t, solo)).map((t) => t.id), ['rz:z2-2']);
    assert.deepEqual(solo.zonas, ['Zona 1', 'Zona 2']);
    const nada = F.todos({ zonas: ['Zona 1'], ocultos: ['rz:z2-1'] }, L, false);
    assert.deepEqual(nada.ocultos.sort(), ['rz:z1-10', 'rz:z1-2', 'rz:z2-1']);
    const todo = F.todos(nada, L, true);
    assert.deepEqual(todo.ocultos, ['rz:z2-1'], 'los de otras zonas quedan como estaban');
});

test('sinViejos quita los que ya no están, salvo con la lista vacía', () => {
    const p = { zonas: [], ocultos: ['rz:z1-2', 'viejo'] };
    assert.deepEqual(F.sinViejos(p, L).ocultos, ['rz:z1-2']);
    assert.deepEqual(F.sinViejos(p, []).ocultos, ['rz:z1-2', 'viejo']);
    assert.deepEqual(F.sinViejos(null, L), { zonas: [], ocultos: [] });
});

test('etiqueta separa el título del recorrido y recorta lo demás', () => {
    assert.deepEqual(F.etiqueta(L[2]), { titulo: 'Recorrido Zona 1 (2 de 11) · 11.2 km', resto: 'Carrera 37 → Carrera 30' });
    assert.deepEqual(F.etiqueta(L[3]), { titulo: 'alrededores de La Macarena', resto: '' });
    const largo = F.etiqueta({ tramo: 'T: ' + 'x'.repeat(300) });
    assert.ok(largo.resto.length <= 110 && largo.resto.endsWith('…'));
});

test('colorZona: uno distinto por zona y gris sin zona', () => {
    const cs = ['Zona 1', 'Zona 2', 'Zona 3', 'Zona 4', 'Zona 5', 'Zona 6', 'Zona 7'].map(F.colorZona);
    assert.equal(new Set(cs).size, 7);
    assert.ok(!cs.includes('#0288d1') && !cs.includes('#f97316'), 'no se confunde con los puntos críticos');
    assert.equal(F.colorZona('Sin zona'), '#64748b');
    assert.equal(F.colorZona(F.zonaDe({ zona: 'zona 3' })), '#16a34a');
});
