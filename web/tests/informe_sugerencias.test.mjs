import test from 'node:test';
import assert from 'node:assert/strict';
import { fraseTramos, frasesRevisiones, fraseCriticos, frasesDescuentos } from '../src/diario/comun.js';

test('sin nada registrado no se sugiere nada', () => {
    assert.equal(fraseTramos([]), '');
    assert.deepEqual(frasesRevisiones([], () => false), []);
    assert.equal(fraseCriticos([]), '');
    assert.deepEqual(frasesDescuentos([]), []);
});

test('tramos: cuántos, en qué zonas y si hubo novedades', () => {
    assert.equal(fraseTramos([{ zona: 'Zona 4', hallazgos: [] }]), 'Se realizó recorrido de verificación por un tramo de la zona 4, sin novedades.');
    assert.equal(fraseTramos([{ zona: 'Zona 4', hallazgos: ['rcd'] }, { zona: 'Zona 02' }, { zona: '' }]),
        'Se realizó recorrido de verificación por 3 tramos de las zonas 2 y 4; las novedades identificadas se reportaron en los grupos correspondientes para su gestión.');
});

test('revisiones: una frase por tipo, con sus rutas', () => {
    const r = frasesRevisiones([{ tipo: 'ryt', ruta: '415500', mal: 1 }, { tipo: 'ryt', ruta: '415501' }, { tipo: 'lv', ruta: '' }], (x) => !!x.mal);
    assert.equal(r.length, 2);
    assert.equal(r[0].texto, 'Se realizó en campo la revisión de una ruta de limpieza vial, sin novedades.');
    assert.equal(r[1].texto, 'Se realizó en campo la revisión de 2 rutas de recolección y transporte (415500 y 415501); se reportaron las novedades encontradas al grupo correspondiente.');
});

test('puntos críticos: con muchos sitios se resume', () => {
    assert.match(fraseCriticos([{ nombre: 'Parque A' }]), /identificó un punto crítico por arrojo de residuos en Parque A; se reportó/);
    assert.match(fraseCriticos(['A', 'B', 'C', 'D', 'E', 'F'].map((nombre) => ({ nombre }))), /6 puntos críticos .* en A, B, C, D y 2 más; se reportaron/);
});

test('descuentos y adiciones van por separado', () => {
    const r = frasesDescuentos([{ tipo: 'cerramiento', filas: [{ lote: '532' }, { lote: '532' }] }, { tipo: 'adicion_zona_nueva', filas: [{ mr: '', lote: '' }] }]);
    assert.equal(r.length, 2);
    assert.match(r[0].texto, /en el lote 532 y se elaboró el documento de descuento/);
    assert.equal(r[1].texto, 'Se realizó verificación de áreas verdes para evaluar su inclusión en la base de datos de corte de césped.');
});
