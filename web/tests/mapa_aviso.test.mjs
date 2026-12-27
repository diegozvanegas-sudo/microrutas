import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resumenSubida, motivoDe, textoCuadrillasFallidas, fechaMasNueva, fechaLegible, textoSinSenal } from '../src/mapa/aviso_mapa.js';
import { colorCuadrilla, colorTextoCuadrilla, contraste, COLORES_CUADRILLA, COLOR_C11 } from '../src/mapa/colores_cuadrilla.js';

function lum(hex) {
    function lin(c) { c = c / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

test('visitas sin subir: nada que avisar si la base aceptó todo', () => {
    assert.equal(resumenSubida([], []), null);
    assert.equal(resumenSubida([{ ok: true, id: 'a' }], [{ id: 'a', pendiente: false }]), null);
    assert.equal(resumenSubida(null, null), null);
});

test('visitas sin subir: una rechazada, varias y el corte del motivo', () => {
    var una = resumenSubida([{ ok: false, error: new Error('Esa visita ya existe') }], [{ id: 'L', pendiente: true }]);
    assert.equal(una.n, 1);
    assert.equal(una.red, false);
    assert.equal(una.texto, '1 sin subir. Esa visita ya existe');
    var varias = resumenSubida([
        { ok: false, error: 'Fecha imposible' },
        { ok: true },
        { ok: false, error: 'Fecha imposible' },
        { ok: false, error: 'Sin permiso' }
    ], [{ pendiente: true }, { pendiente: true }, { pendiente: true }]);
    assert.equal(varias.n, 3);
    assert.equal(varias.texto, '3 sin subir. Fecha imposible Sin permiso');
    assert.equal(motivoDe('x'.repeat(200)).length, 180);
    assert.equal(resumenSubida([{ ok: false }], [{ pendiente: true }]).texto, '1 sin subir. La base no la aceptó.');
});

test('visitas sin subir: sin red cuenta las que no se intentaron y no enseña el error técnico', () => {
    var r = resumenSubida(
        [{ ok: false, red: true, error: new TypeError('Failed to fetch') }],
        [{ pendiente: true }, { pendiente: true }, { pendiente: true }]
    );
    assert.equal(r.n, 3);
    assert.equal(r.red, true);
    assert.equal(r.texto, '3 sin subir. Sin conexión.');
    assert.equal(resumenSubida([], [{ pendiente: true }]).texto, '1 sin subir. Siguen en este equipo.');
});

test('cuadrilla que no carga: una, varias y la que no tiene número', () => {
    assert.equal(textoCuadrillasFallidas([]), '');
    assert.equal(textoCuadrillasFallidas(['3']), 'No se pudo cargar la cuadrilla 3. Se reintenta al volver la señal.');
    assert.equal(textoCuadrillasFallidas(['3', 'sin']), 'No se pudieron cargar las cuadrillas 3 y sin cuadrilla. Se reintenta al volver la señal.');
});

test('sin señal: la fecha más nueva, el día suelto no se corre y sin fecha no se inventa una', () => {
    assert.equal(fechaMasNueva([null, 'no-es-fecha', '2026-12-01', '2026-12-23T18:00:00Z']), '2026-12-23T18:00:00Z');
    assert.equal(fechaMasNueva([]), null);
    assert.equal(fechaLegible('2026-12-23'), '23 dic 2026');
    assert.equal(fechaLegible('2026-12-24T02:30:00Z'), '23 dic 2026');
    assert.equal(fechaLegible(''), '');
    assert.equal(textoSinSenal(''), 'Sin señal. Los datos son los de este equipo.');
    assert.equal(textoSinSenal('23 dic 2026'), 'Sin señal. Datos guardados el 23 dic 2026.');
});

test('cuadrilla 11 tiene color propio y las demás no se mueven', () => {
    COLORES_CUADRILLA.forEach(function (hex, i) {
        var n = i === 0 ? 10 : i;
        assert.equal(colorCuadrilla(n), hex);
    });
    assert.equal(colorCuadrilla(1), '#2563eb');
    assert.notEqual(colorCuadrilla(11), colorCuadrilla(1));
    assert.equal(colorCuadrilla(11), COLOR_C11);
    assert.equal(COLORES_CUADRILLA.indexOf(COLOR_C11), -1);
    assert.ok(lum(COLOR_C11) > lum('#2563eb') + 0.2);
    assert.equal(colorCuadrilla('sin'), '#64748b');
    assert.equal(colorCuadrilla(21), COLORES_CUADRILLA[1]);
});

test('la letra sobre C4, C8 y C10 llega a contraste 4,5 y el relleno no cambia', () => {
    assert.equal(colorCuadrilla(4), '#ea580c');
    assert.equal(colorCuadrilla(8), '#ca8a04');
    assert.equal(colorCuadrilla(10), '#16a34a');
    [4, 8, 10, 1, 11, 'sin'].forEach(function (c) {
        assert.ok(contraste(colorTextoCuadrilla(c), colorCuadrilla(c)) >= 4.5, 'cuadrilla ' + c);
    });
});

test('el mapa quita el tope de zoom y trata como celular una pantalla táctil baja', () => {
    var html = readFileSync(new URL('../mapa_rapido.html', import.meta.url), 'utf8');
    var css = readFileSync(new URL('../src/mapa/pagina.css', import.meta.url), 'utf8');
    var corte = '(max-width: 760px), (max-height: 500px) and (pointer: coarse)';
    assert.equal(html.includes('maximum-scale'), false);
    assert.ok(html.includes(corte));
    assert.ok(css.includes(corte));
    assert.ok(css.includes('@media (pointer: coarse)'));
    assert.ok(css.includes('min-height: 44px'));
    // Táctil y bajo (celular acostado): la barra va al lado, porque abajo dejaría muy poco mapa
    assert.ok(readFileSync(new URL('../src/mapa/barra_mapa.css', import.meta.url), 'utf8').includes('(max-width: 760px) and (min-height: 501px), (max-width: 760px) and (pointer: fine)'));
});
