import test from 'node:test';
import assert from 'node:assert/strict';
import { limpiarFicha, enlaceMapa, tieneFicha, recorte } from '../src/base/ficha.js';

test('ficha: limpia espacios y pide el texto', () => {
    assert.deepEqual(limpiarFicha({ texto: '  Av   San Juan ', mensaje: 'a\r\n\n\n\nb', direccion: ' Cl 44  # 70 ', foto: '' }).datos,
        { texto: 'Av San Juan', mensaje: 'a\n\nb', direccion: 'Cl 44 # 70', foto: '' });
    assert.match(limpiarFicha({ texto: '   ' }).error, /texto/);
    assert.match(limpiarFicha({ texto: 'x'.repeat(601) }).error, /largo/);
    assert.match(limpiarFicha({ texto: 'v', mensaje: 'x'.repeat(2001) }).error, /mensaje/);
});

test('ficha: el enlace de la foto queda en https', () => {
    assert.equal(limpiarFicha({ texto: 'v', foto: 'http://photos.app.goo.gl/abc' }).datos.foto, 'https://photos.app.goo.gl/abc');
    assert.equal(limpiarFicha({ texto: 'v', foto: 'drive.google.com/file/d/123/view' }).datos.foto, 'https://drive.google.com/file/d/123/view');
    assert.equal(limpiarFicha({ texto: 'v', foto: 'https://drive.google.com/file/d/1' }).datos.foto, 'https://drive.google.com/file/d/1');
    assert.match(limpiarFicha({ texto: 'v', foto: 'foto del puente' }).error, /https/);
    assert.match(limpiarFicha({ texto: 'v', foto: 'javascript:alert(1)' }).error, /https/);
});

test('ficha: enlace a Google Maps por dirección o coordenadas', () => {
    assert.equal(enlaceMapa(''), '');
    assert.equal(enlaceMapa('Calle 44 con Carrera 70'), 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Calle 44 con Carrera 70, Medellín, Antioquia'));
    assert.equal(enlaceMapa('6.2442, -75.5812'), 'https://www.google.com/maps/search/?api=1&query=6.2442%2C-75.5812');
    assert.equal(enlaceMapa('Parque Berrío, Medellín'), 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Parque Berrío, Medellín'));
});

test('ficha: tiene ficha y recorte', () => {
    assert.equal(tieneFicha({ texto: 'v' }), false);
    assert.equal(tieneFicha({ texto: 'v', direccion: 'Cl 1' }), true);
    assert.equal(recorte('hola  mundo', 20), 'hola mundo');
    assert.equal(recorte('abcdefghij', 5), 'abcd…');
});
