// Pruebas de la 📚 Base de información (src/base_info.js): vías por zona y frases para los reportes.
// Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { viasPorZona, mensajesDe, viasMarcadas, marcarVia, agregarRenglon, alternarRenglon, tieneRenglon } from '../src/base_info.js';
import { textoZonasDespacho } from '../src/revision/comun.js';

const BASE = [
    { clase: 'via', zona: '4', texto: 'Carrera 70', orden: 2 }, { clase: 'via', zona: '4', texto: 'Av San Juan', orden: 1 },
    { clase: 'via', zona: '2', texto: 'Carrera 65', orden: 1 }, { clase: 'via', zona: '4', texto: 'Calle 48', orden: 3, activo: false },
    { clase: 'rcd', zona: '', texto: 'Se reportan RCD en el grupo.', orden: 1 },
    { clase: 'rcd', zona: '4', texto: 'RCD sobre la Av 80, reportados.', orden: 1 },
    { clase: 'rcd', zona: '7', texto: 'RCD en el centro.', orden: 1 }
];

test('base: vías por zona en su orden y sin las ocultas', () => {
    assert.deepEqual(viasPorZona(BASE), { 4: ['Av San Juan', 'Carrera 70'], 2: ['Carrera 65'] });
});
test('base: las frases de la zona del día primero, luego las generales y luego las demás', () => {
    assert.deepEqual(mensajesDe(BASE, 'rcd', ['4']), ['RCD sobre la Av 80, reportados.', 'Se reportan RCD en el grupo.', 'RCD en el centro.']);
    assert.deepEqual(mensajesDe(BASE, 'rcd', []), ['Se reportan RCD en el grupo.', 'RCD en el centro.', 'RCD sobre la Av 80, reportados.']);
    assert.deepEqual(mensajesDe(BASE, 'vegetal', ['4']), []);
});
test('base: marcar y desmarcar vías escribe el renglón «Zona N: …» en orden de zonas', () => {
    let t = marcarVia('', '4', 'Av San Juan', true);
    assert.equal(t, 'Zona 4: Av San Juan');
    t = marcarVia(t, '4', 'Carrera 70', true);
    t = marcarVia(t, '2', 'Carrera 65', true);
    assert.equal(t, 'Zona 2: Carrera 65\nZona 4: Av San Juan, Carrera 70');
    assert.equal(marcarVia(t, '4', 'av san juan', true), t, 'no la repite (sin importar mayúsculas)');
    assert.deepEqual(viasMarcadas(t, '4'), ['Av San Juan', 'Carrera 70']);
    t = marcarVia(t, '2', 'Carrera 65', false);
    assert.equal(t, 'Zona 4: Av San Juan, Carrera 70', 'sin vías, el renglón se va');
    assert.equal(marcarVia('Recorrido por la Oriental', '4', 'Calle 48', true), 'Zona 4: Calle 48\nRecorrido por la Oriental', 'lo escrito a mano se respeta');
});
test('base: lo marcado sale en el reporte por zonas igual que escrito a mano', () => {
    const r = { tipo: 'lv', ruta: 'Z4R01', zona: '4', control: '', items: {}, operarios: [], novedad: '', enlace: '' };
    let vias = marcarVia('', '4', 'Av San Juan', true); vias = marcarVia(vias, '4', 'Carrera 70', true);
    assert.equal(textoZonasDespacho([r], { fecha: '2026-12-13', vias }), textoZonasDespacho([r], { fecha: '2026-12-13', vias: 'Zona 4: Av San Juan, Carrera 70' }));
});
test('base: tocar una frase la pone y tocarla otra vez la quita', () => {
    let t = agregarRenglon('Algo escrito', 'Se reportan RCD en el grupo.');
    assert.equal(t, 'Algo escrito\nSe reportan RCD en el grupo.');
    assert.equal(agregarRenglon(t, 'se reportan rcd en el grupo.'), t);
    assert.ok(tieneRenglon(t, 'Se reportan RCD en el grupo.'));
    assert.equal(alternarRenglon(t, 'Se reportan RCD en el grupo.'), 'Algo escrito');
    assert.equal(alternarRenglon('', 'Hola'), 'Hola');
});
