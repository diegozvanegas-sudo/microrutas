// 🫧 Burbuja de los menús (src/lente.js) y vidrio (src/lente.css). Uso: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { contraste } from '../src/mapa/colores_cuadrilla.js';

const leer = (f) => fs.readFileSync(new URL('../src/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
// lente.js importa su estilo, que Node no sabe leer: se prueba sin esa línea
const { desde } = await import('data:text/javascript,' + encodeURIComponent(leer('lente.js').replace("import './lente.css';", '')));

test('la burbuja se desliza solo al cambiar de opción', () => {
    const a = { clave: 'General', x: 100, y: 4, w: 600 }, b = { clave: 'Aseo', x: 300, y: 4, w: 600 };
    assert.deepEqual(desde(a, b), { x: 100, y: 4 });
    assert.equal(desde(null, b), null, 'la primera vez aparece en su puesto');
    assert.equal(desde(a, null), null);
    assert.equal(desde(a, { ...a, x: 140 }), null, 'la misma opción que se corrió no se desliza');
    assert.equal(desde(a, { ...b, w: 390 }), null, 'si cambió el ancho (se giró el celular) el lugar de antes no sirve');
    assert.equal(desde(a, { ...b, x: 100 }), null, 'mismo lugar, nada que mover');
});

test('los menús de vidrio se leen aunque por detrás pase algo oscuro o de color', () => {
    const css = leer('lente.css'), v = /--vidrio: rgba\((\d+), (\d+), (\d+), ([\d.]+)\)/.exec(css).slice(1).map(Number), lente = /--lente: (#[0-9a-f]{6})/.exec(css)[1];
    const sobre = (hex) => '#' + [0, 1, 2].map((i) => Math.round(v[i] * v[3] + parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) * (1 - v[3])).toString(16).padStart(2, '0')).join('');
    for (const atras of ['#ffffff', '#167a55', '#b91c1c', '#1f2937']) {
        for (const texto of ['#1f2937', '#9a3412']) assert.ok(contraste(texto, sobre(atras)) >= 4.5, texto + ' con ' + atras + ' detrás: ' + contraste(texto, sobre(atras)));
    }
    assert.ok(contraste('#167a55', lente) >= 4.5, 'la opción elegida sobre la burbuja: ' + contraste('#167a55', lente));
    assert.ok(contraste('#586779', '#eef4f1') >= 4.5, 'las demás pestañas sobre la cápsula');
});

test('la cápsula de las pestañas no lleva desenfoque: encerraría las listas, que son fijas', () => {
    for (const regla of leer('encabezado.css').match(/[^{}]*\.nav-app[^{}]*\{[^}]*\}/g)) {
        if (!/nav-menu-lista/.test(regla)) assert.doesNotMatch(regla, /[{;\s](-webkit-backdrop-filter|backdrop-filter|filter|transform):/, regla.trim().slice(0, 80));
    }
});
