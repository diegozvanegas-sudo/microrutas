import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NORMALES, TODOS, IPHONES, tamanos, resumen } from '../tools/captura_tamanos.mjs';

test('sin --todos siguen las dos capturas de siempre', function () {
    assert.deepEqual(tamanos(['a.html', 'x']).map(function (t) { return t.nombre + t.ancho; }), ['pc1280', 'cel390']);
    assert.equal(tamanos([]), NORMALES);
});
test('--todos trae 8 tamaños distintos y toca los dos lados de los cortes', function () {
    assert.deepEqual(tamanos(['a.html', 'x', '--todos']), TODOS);
    assert.equal(new Set(TODOS.map(function (t) { return t.nombre; })).size, 8);
    [400, 560, 760, 1000].forEach(function (c) {
        assert.ok(TODOS.some(function (t) { return t.ancho <= c; }) && TODOS.some(function (t) { return t.ancho > c; }), 'corte ' + c);
    });
    assert.ok(TODOS.some(function (t) { return t.ancho > 760 && t.alto <= 500 && t.dedo && t.fijo; }), 'celular acostado');
});
test('--iphone: nombres únicos, acostados con el alto fijo y se puede sumar a --todos', function () {
    assert.deepEqual(tamanos(['a.html', 'x', '--iphone']), IPHONES);
    assert.equal(tamanos(['--todos', '--iphone']).length, TODOS.length + IPHONES.length);
    assert.equal(new Set(TODOS.concat(IPHONES).map(function (t) { return t.nombre; })).size, TODOS.length + IPHONES.length);
    IPHONES.forEach(function (t) { assert.ok(t.dedo && t.nombre.startsWith(t.ancho + '-'), t.nombre); if (t.alto <= 500) assert.ok(t.fijo, t.nombre); });
});
test('el resumen nombra los tamaños malos, también si solo hay barra horizontal', function () {
    assert.match(resumen([{ nombre: 'a', total: 0, pagina: 320, vw: 320 }]), /^✓/);
    assert.match(resumen([{ nombre: 'a', total: 1, pagina: 320, vw: 320 }, { nombre: 'b', total: 0, pagina: 400, vw: 320 }, { nombre: 'c', total: 0, pagina: 9, vw: 9 }]), /2 de 3 tamaños: a, b$/);
});

var hayChrome = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].some(existsSync);
function correr(cuerpo, extra) {
    var dir = mkdtempSync(join(tmpdir(), 'captura-prueba-')), html = join(dir, 'p.html'), salida = join(dir, 's');
    writeFileSync(html, '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}</style><body>' + cuerpo);
    return { txt: execFileSync(process.execPath, ['tools/captura.mjs', html, salida].concat(extra), { encoding: 'utf8' }), salida: salida };
}
test('en Chrome: ve lo que se sale (aunque esté fijo), respeta las filas que se deslizan y simula el dedo', { skip: !hayChrome && 'sin Chrome', timeout: 120000 }, function () {
    var r = correr('<style>#dedo{display:none;width:3000px;height:9px;position:fixed}@media (max-height:500px) and (pointer:coarse){#dedo{display:block}}</style>' +
        '<div style="overflow-x:auto"><p id="desliza" style="width:3000px">x</p></div><div id="lector" style="position:absolute;left:-9999px">x</div>' +
        '<div id="ancho" style="position:fixed;top:0;width:400px;height:9px"><b id="hijo" style="display:block;width:400px">x</b></div><div id="dedo"></div>', ['--todos']);
    TODOS.forEach(function (t) { assert.ok(existsSync(r.salida + '-' + t.nombre + '.png'), t.nombre); });
    assert.match(r.txt, /4 de 8 tamaños: 320-cel-pequeno, 360-android, 390-cel-mediano, 844-cel-acostado/);
    assert.match(r.txt, /⚠ 320.*se salen 1: div#ancho \(0 a 400\)/);
    assert.match(r.txt, /⚠ 844.*div#dedo/);
    assert.doesNotMatch(r.txt, /desliza|lector|hijo/);
});
test('en Chrome: una página buena sale limpia y el modo normal no cambia', { skip: !hayChrome && 'sin Chrome', timeout: 120000 }, function () {
    assert.match(correr('<p>hola</p>', ['--todos']).txt, /✓ Nada se sale en los 8 tamaños/);
    var n = correr('<p>hola</p>', []);
    assert.equal(n.txt.trim().split('\n').length, 2);
    assert.ok(existsSync(n.salida + '-pc.png') && existsSync(n.salida + '-cel.png'));
});
