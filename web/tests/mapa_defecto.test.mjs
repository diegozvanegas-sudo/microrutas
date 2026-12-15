// Pruebas de la ⭐ configuración por defecto del Mapa rápido (src/mapa/defecto.js). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLAVES, capturar, resumen, iguales } from '../src/mapa/defecto.js';

const equipo = (o) => (k, d) => (k in o ? o[k] : d);

test('defecto: guarda solo las preferencias del mapa que hay en el equipo', () => {
    const d = capturar(equipo({ rapido_cuadrillas: ['2', '4'], rapido_capas: ['espartillos'], rapido_vencidos: true, rapido_ficha_grande: true, otra: 1,
        rapido_filtro_ruta: { est: ['pendiente'], cuad: ['2', '4'] } }));
    assert.deepEqual(Object.keys(d).sort(), ['rapido_capas', 'rapido_cuadrillas', 'rapido_filtro_ruta', 'rapido_vencidos']);
    assert.ok(Object.keys(d).every((k) => Object.values(CLAVES).includes(k)), 'nada fuera de la lista (la ficha grande no entra)');
});
test('defecto: el resumen dice en palabras lo que queda prendido', () => {
    const r = Object.fromEntries(resumen({ rapido_cuadrillas: ['2', 'sin'], rapido_capas: ['espartillos'], rapido_tramos: true, rapido_predios: { publico: true, cbml: false },
        rapido_vencidos: true, rapido_precision: false, rapido_filtro_ruta: { est: ['pendiente', 'vencido'], cuad: ['4'] } },
    { capa: (k) => ({ espartillos: 'Espartillos' })[k] || k, predio: (k) => ({ publico: '🏛️ ¿Es público?' })[k] || k }));
    assert.equal(r.Cuadrillas, 'C2, Sin cuadrilla');
    assert.equal(r.Capas, 'Espartillos, 🚶 Tramos, 🏛️ ¿Es público?');
    assert.equal(r.Herramientas, '⏰ Vencidos');
    assert.equal(r['Ruta de Subsanaciones'], 'por revisar, pasaron el plazo · C4');
    assert.equal(Object.fromEntries(resumen({}))['Herramientas'], '◎ Precisión GPS', 'la precisión viene prendida de fábrica');
    assert.equal(r.Modo, '🔀 Todo', 'sin modo guardado: todo junto');
    assert.equal(Object.fromEntries(resumen({ rapido_modo: 'aseo' })).Modo, '🧹 Aseo');
    assert.ok(Object.keys(capturar(equipo({ rapido_modo: 'cesped', rapido_modo_guardado: { aseo: { tramos: true } } }))).length === 2, 'el modo entra en ⭐ Por defecto');
});
test('defecto: iguales sin importar el orden de las claves', () => {
    assert.ok(iguales({ a: 1, b: { y: 2, x: 1 } }, { b: { x: 1, y: 2 }, a: 1 }));
    assert.ok(!iguales({ a: [1, 2] }, { a: [2, 1] }), 'el orden de una lista sí cuenta');
    assert.ok(iguales(null, {}));
});
