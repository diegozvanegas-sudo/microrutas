// Reglas puras del Mapa rápido (ruta_estado.js y buscar_codigo.js) y que el script grande no repita un var.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { estadoDeVisita, inicioQuincena, fechaProgramada } from '../src/mapa/ruta_estado.js';
import { codigoBarrido, codigoRuta, sinTildes, todasLasPalabras, codigoMicrorruta, numeroLote, partesBusqueda, sugerir } from '../src/mapa/buscar_codigo.js';
import { fechaPlan } from '../src/subsanaciones/programacion.js';

const espree = createRequire(new URL('../package.json', import.meta.url))('espree');

test('ruta: el estado de la visita elige el color de la pre-ruta', () => {
    assert.equal(estadoDeVisita('PENDIENTE'), 'subsanar');
    assert.equal(estadoDeVisita('CERRADO'), 'cerrado');
    assert.equal(estadoDeVisita('SIN NOVEDAD'), 'hecho');
    assert.equal(estadoDeVisita('SUBSANADO'), 'hecho');
    assert.equal(estadoDeVisita(''), 'hecho');
});

test('ruta: la quincena corta el 1 y el 16', () => {
    assert.equal(inicioQuincena(new Date(2026, 11, 23)).getDate(), 16);
    assert.equal(inicioQuincena(new Date(2026, 11, 15)).getDate(), 1);
    assert.equal(inicioQuincena(new Date(2026, 11, 1)).getMonth(), 11);
});

test('ruta: la fecha programada es la de fechaPlan, y sin semana o día no hay fecha', () => {
    ['2026-01', '2026-02', '2026-03', '2026-11', '2024-09'].forEach((mes) => {
        for (let semana = 1; semana <= 6; semana++) {
            for (let dia = 1; dia <= 6; dia++) assert.equal(fechaProgramada(mes, semana, dia), fechaPlan(mes, semana, dia), mes + ' s' + semana + ' d' + dia);
        }
    });
    assert.equal(fechaProgramada('2026-12', null, 1), '');
    assert.equal(fechaProgramada('2026-12', 1, null), '');
});

test('buscar: código de barrido, de ruta y palabras sin tilde', () => {
    assert.deepEqual(codigoBarrido('Z7R191B_DOM'), { n: '191', l: 'B' });
    assert.deepEqual(codigoBarrido('R191'), { n: '191', l: '' });
    assert.equal(codigoBarrido('532'), null);
    assert.equal(codigoRuta('Z7R215_DOM'), 'Z7R215_DOM');
    assert.equal(codigoRuta('Z7R417NOC'), 'Z7R417NOC');
    assert.equal(codigoRuta('R191'), false);
    assert.equal(sinTildes('Área'), 'AREA');
    assert.equal(todasLasPalabras('Zona 3 · lunes · Z1R01', ['zona', 'lunes']), true);
    assert.equal(todasLasPalabras('Zona 3 · lunes', ['zona', 'martes']), false);
    assert.equal(todasLasPalabras('', []), true);
});

test('buscar: lote con palabra, microrruta con espacios o guiones, y sugerencia sin tilde', () => {
    assert.equal(numeroLote('lote 532'), '532');
    assert.equal(numeroLote('L532'), '532');
    assert.equal(numeroLote('l 0532'), '532');
    assert.equal(numeroLote('532'), '');
    assert.equal(numeroLote('LV'), '');
    assert.equal(codigoMicrorruta('z2cc327'), 'Z2CC0327');
    assert.equal(codigoMicrorruta('z2 cc 0327'), 'Z2CC0327');
    assert.equal(codigoMicrorruta('Z2-CC-0327'), 'Z2CC0327');
    assert.equal(codigoMicrorruta('Z7R191B'), '');
    assert.equal(codigoMicrorruta('Z2CC10000'), '');
    assert.deepEqual(partesBusqueda('lote 532, L491'), ['532', '491']);
    assert.deepEqual(partesBusqueda('z2 cc 0327'), ['Z2CC0327']);
    assert.deepEqual(partesBusqueda('Z7R191B'), ['Z7R191B']);
    assert.deepEqual(partesBusqueda('532 491'), ['532', '491']);
    var san = sugerir('san javier', { barrios: [{ t: 'Comuna 13 – San Javier', cuads: ['7'] }, { t: 'Comuna 7 – Robledo', cuads: ['1'] }] });
    assert.equal(san.length, 1);
    assert.equal(san[0].tipo, 'barrio');
    assert.equal(san[0].valor, 'Comuna 13 – San Javier');
    assert.equal(sugerir('SAN JAVIER', { barrios: [{ t: 'Comuna 13 – San Javier', cuads: ['7'] }] })[0].valor, 'Comuna 13 – San Javier');
    var lotes = sugerir('lote 53', { lotes: { '53': '4', '532': '2', '12': '1' } });
    assert.equal(lotes[0].valor, '53');
    assert.ok(lotes.some((x) => x.valor === '532'));
    assert.equal(sugerir('z2cc327', { mrs: { Z2CC0327: '1', Z2CC0328: '2' } })[0].valor, 'Z2CC0327');
    assert.equal(sugerir('13', { lotes: { '13': '4' }, barrios: [{ t: 'Comuna 13 – San Javier', cuads: ['7'] }] }).some((x) => x.tipo === 'barrio'), false);
    assert.equal(sugerir('a', { barrios: [{ t: 'Comuna 13 – San Javier', cuads: ['7'] }] }).length, 0);
});

function scriptDelMapa() {
    const html = fs.readFileSync(new URL('../mapa_rapido.html', import.meta.url), 'utf8');
    const partes = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
    return partes.filter((p) => !/\ssrc\s*=/.test(p[1])).sort((a, b) => b[2].length - a[2].length)[0][2];
}

// var y function de la función de afuera. Dentro de una función anidada (también una flecha) el nombre puede repetirse.
function repetidos(codigo, como) {
    const ast = espree.parse(codigo, { ecmaVersion: 2022, sourceType: como || 'script' });
    const llamada = ast.body.find((n) => n.type === 'ExpressionStatement' && n.expression.type === 'CallExpression' && n.expression.callee.type === 'FunctionExpression');
    const fn = llamada.expression.callee;
    const vars = [];
    const funcs = [];
    function meter(p, lista) {
        if (!p) return;
        if (p.type === 'Identifier') lista.push(p.name);
        else if (p.type === 'AssignmentPattern') meter(p.left, lista);
        else if (p.type === 'RestElement') meter(p.argument, lista);
        else if (p.type === 'ObjectPattern') p.properties.forEach((pr) => meter(pr.type === 'RestElement' ? pr.argument : pr.value, lista));
        else if (p.type === 'ArrayPattern') p.elements.forEach((e) => meter(e, lista));
    }
    function rec(nodo) {
        if (!nodo || typeof nodo !== 'object' || !nodo.type) return;
        if (nodo.type === 'FunctionDeclaration') { if (nodo.id) funcs.push(nodo.id.name); return; }
        if (nodo.type === 'FunctionExpression' || nodo.type === 'ArrowFunctionExpression') return;
        if (nodo.type === 'VariableDeclaration' && nodo.kind === 'var') nodo.declarations.forEach((d) => meter(d.id, vars));
        for (const k of Object.keys(nodo)) {
            if (k === 'type' || k === 'start' || k === 'end' || k === 'loc' || k === 'range') continue;
            const v = nodo[k];
            if (Array.isArray(v)) v.forEach(rec);
            else if (v && typeof v === 'object' && v.type) rec(v);
        }
    }
    fn.body.body.forEach(rec);
    const mas = (lista) => [...new Set(lista.filter((n, i) => lista.indexOf(n) !== i))].sort();
    return { vars: mas(vars), funcs: mas(funcs) };
}

test('detector: un var repetido en la función de afuera se ve; dentro de otra función, no', () => {
    const r = repetidos('(function () { var plegadas = 1; if (1) { var plegadas = 2; } function interna() { var plegadas = 3; } const xs = []; xs.forEach(() => { var plegadas = 4; }); })();');
    assert.deepEqual(r.vars, ['plegadas']);
    const f = repetidos('(function () { function pintar() {} function pintar() {} function otra() { function pintar() {} } })();');
    assert.deepEqual(f.funcs, ['pintar']);
});

test('mapa: la función grande no declara dos veces el mismo var ni la misma function', () => {
    const r = repetidos(scriptDelMapa(), 'module');
    assert.deepEqual(r.vars, [], 'var repetido: ' + r.vars.join(', '));
    assert.deepEqual(r.funcs, [], 'function repetida: ' + r.funcs.join(', '));
});

test('mapa: esas reglas salen del módulo, no siguen escritas en la página', () => {
    const html = fs.readFileSync(new URL('../mapa_rapido.html', import.meta.url), 'utf8');
    assert.match(html, /from '\/src\/mapa\/ruta_estado\.js'/);
    assert.match(html, /from '\/src\/mapa\/buscar_codigo\.js'/);
    assert.equal(html.includes('function estadoDeVisita'), false);
    assert.equal(html.includes('function inicioQuincena'), false);
    assert.equal(html.includes('function fechaProgramada'), false);
    assert.equal(html.includes('function codigoBarrido'), false);
    assert.equal(html.includes('function codigoRuta'), false);
    assert.equal(html.includes('function sinTildes'), false);
});
