// Pruebas de la 📚 Base de información (src/base_info.js): vías por zona y frases para los reportes.
// Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { viasPorZona, mensajesDe, viasMarcadas, marcarVia, viaMarcada, marcarVias, agregarRenglon, alternarRenglon, tieneRenglon } from '../src/base_info.js';
import { textoZonasDespacho, textoDomingo, textoDetalle, textoActividades } from '../src/revision/comun.js';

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

// Casos reales: una vía con coma dentro del paréntesis (se partía en dos) y una con coma suelta
const CARABOBO = 'Carabobo (Carrera 52, costados oriental y occidental)', CENTRO = [CARABOBO, 'Barbacoas', 'Avenida Oriental', 'Calle 10, costado norte'];
test('base: una vía con coma se marca, se reconoce, no se repite y se quita', () => {
    for (const v of [CARABOBO, 'Calle 10, costado norte']) {
        const t = marcarVia('Zona 7: Barbacoas', '7', v, true);
        assert.equal(t, 'Zona 7: Barbacoas, ' + v);
        assert.ok(viaMarcada(t, '7', v)); assert.ok(!viaMarcada(t, '4', v));
        assert.equal(marcarVia(t, '7', v, true), t);
        assert.equal(marcarVia(t, '7', v, false), 'Zona 7: Barbacoas');
    }
});
test('base: marcar todas dos veces no repite, y quitar todas deja solo lo escrito a mano', () => {
    const t = marcarVias('Zona 7: Vía a mano\nRecorrido libre', '7', CENTRO, true);
    assert.equal(marcarVias(t, '7', CENTRO, true), t);
    assert.ok(CENTRO.every((v) => viaMarcada(t, '7', v)));
    assert.equal(marcarVias(t, '7', CENTRO, false), 'Zona 7: Vía a mano\nRecorrido libre');
    assert.equal(marcarVias(marcarVias('', '7', CENTRO, true), '7', CENTRO, false), '');
});
test('base: lo que ya había quedado repetido se limpia al tocar y al quitar', () => {
    const roto = 'Zona 7: ' + [CARABOBO, 'Barbacoas', CARABOBO, 'barbacoas'].join(', ');
    assert.equal(marcarVia(roto, '7', 'Avenida Oriental', true), 'Zona 7: ' + [CARABOBO, 'Barbacoas', 'Avenida Oriental'].join(', '));
    assert.equal(marcarVias(roto, '7', CENTRO, false), '');
});
test('base: un paréntesis sin cerrar no se traga las demás vías', () => {
    assert.deepEqual(viasMarcadas('Zona 7: Carabobo (Carrera 52, Barbacoas', '7'), ['Carabobo (Carrera 52', 'Barbacoas']);
});
test('reporte: cada vía sale una vez y entera en todos los formatos', () => {
    const vias = 'Zona 4: Av San Juan, Avenida Oriental\nZona 7: ' + [CARABOBO, 'Avenida Oriental', CARABOBO, 'Barbacoas'].join(', '), op = { fecha: '2026-12-27', vias };
    assert.ok(textoDomingo([], op).includes('tales como:\n- Av San Juan\n- Avenida Oriental\n- ' + CARABOBO + '\n- Barbacoas\n'));
    assert.ok(textoDetalle([], op).includes('*Vías principales*:\nAv San Juan, Avenida Oriental, ' + CARABOBO + ', Barbacoas\n'));
    const z = textoZonasDespacho([], op), a = textoActividades([], op);
    assert.ok(z.includes('tales como, ' + CARABOBO + ', Avenida Oriental, Barbacoas.'));
    assert.ok(z.includes('Av San Juan, Avenida Oriental.'), 'la misma vía sí sale en cada zona donde se recorrió');
    assert.equal(a.split(CARABOBO).length, 2);
    assert.ok(textoActividades([], { vias: 'Recorrido por la 80, y otra vez por la 80, sin novedad.' }).includes('Recorrido por la 80, y otra vez por la 80, sin novedad.'), 'lo escrito a mano no se toca');
});
