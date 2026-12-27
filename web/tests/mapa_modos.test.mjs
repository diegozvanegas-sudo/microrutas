// Pruebas de los 🔀 modos del Mapa rápido (public/js/mapa_modos.js: Todo, 🌿 Césped, 🧹 Aseo). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const ctx = { window: {}, URLSearchParams };
vm.runInNewContext(await readFile(new URL('../public/js/mapa_modos.js', import.meta.url), 'utf8'), ctx);
const M = ctx.window.MapaModos;
const plano = (v) => JSON.parse(JSON.stringify(v));
const enlace = (o) => (k) => o[k] || null;

test('modos: qué secciones, capas y herramientas salen en cada uno', () => {
    assert.equal(M.valido('raro'), 'todo');
    for (const id of ['cuad', 'predios', 'especiales', 'guia', 'tramos', 'rutas', 'capas']) assert.ok(M.veSeccion('todo', id), 'Todo muestra ' + id);
    assert.ok(M.veSeccion('cesped', 'cuad') && !M.veSeccion('cesped', 'tramos') && !M.veSeccion('cesped', 'guia'));
    assert.ok(M.veSeccion('aseo', 'tramos') && !M.veSeccion('aseo', 'cuad') && !M.veSeccion('aseo', 'predios'));
    assert.ok(M.veSeccion('aseo', 'modos') && M.veSeccion('cesped', 'rutas'), 'Herramientas y Microrrutas en los dos');
    assert.ok(M.veCapa('cesped', 'rutas_lv') && M.veCapa('aseo', 'rutas_ryt') && M.veCapa('aseo', 'comunas'), 'LV, RyT y comunas en los dos');
    assert.ok(!M.veCapa('cesped', 'barrido_tarde') && !M.veCapa('cesped', 'puntos_criticos') && !M.veCapa('aseo', 'espartillos') && !M.veCapa('aseo', 'tentativos'));
    assert.ok(!M.veHerramienta('aseo', 'sel') && M.veHerramienta('cesped', 'vencidos') && M.veHerramienta('aseo', 'gps'));
    assert.ok(!M.veHerramienta('aseo', 'revdesc') && M.veHerramienta('cesped', 'revdesc') && M.veHerramienta('todo', 'revdesc'), '📝 Revisar descripciones solo con lotes');
});

test('modos: al pasar a 🧹 Aseo lo de césped se apaga y vuelve igual al regresar', () => {
    const antes = { cuadrillas: ['2', '4'], capas: ['espartillos', 'barrido_tarde', 'comunas'], predios: { publico: true, cbml: false }, especiales: true, vencidos: true,
        tramos: false, guia: { on: [], hoy: false } };
    const a = M.cambiar(antes, {}, 'aseo');
    assert.deepEqual(plano(a.estado.cuadrillas), []);
    assert.deepEqual(plano(a.estado.capas), ['barrido_tarde', 'comunas'], 'quedan las de aseo y las de los dos');
    assert.equal(a.estado.especiales, false); assert.equal(a.estado.vencidos, false); assert.equal(a.estado.predios.publico, false);
    assert.deepEqual(plano(a.guardado.cesped.cuadrillas), ['2', '4']);
    assert.deepEqual(antes.cuadrillas, ['2', '4'], 'no cambia lo que recibe');
    const b = M.cambiar(a.estado, a.guardado, 'cesped');
    assert.deepEqual(plano(b.estado.cuadrillas), ['2', '4']);
    assert.deepEqual(plano(b.estado.capas), ['comunas', 'espartillos'], 'sale el barrido y vuelven los espartillos');
    assert.ok(b.estado.especiales && b.estado.vencidos && b.estado.predios.publico);
    assert.equal(b.guardado.cesped, undefined, 'lo de césped ya volvió');
    assert.deepEqual(plano(b.guardado.aseo.capas), ['barrido_tarde'], 'el barrido queda guardado para 🧹 Aseo');
    const c = M.cambiar(b.estado, b.guardado, 'todo');
    assert.deepEqual(plano(c.estado.capas).sort(), ['barrido_tarde', 'comunas', 'espartillos'], '🔀 Todo trae todo de vuelta');
    assert.deepEqual(plano(c.guardado), {});
});

test('modos: tramos y guía se guardan al pasar a 🌿 Césped; sin nada prendido no se borra lo guardado', () => {
    const a = M.cambiar({ cuadrillas: [], capas: ['puntos_criticos'], tramos: true, guia: { on: ['llantas'], hoy: true } }, {}, 'cesped');
    assert.equal(a.estado.tramos, false);
    assert.deepEqual(plano(a.estado.guia), { on: [], hoy: false });
    assert.deepEqual(plano(a.guardado.aseo), { capas: ['puntos_criticos'], tramos: true, guia: { on: ['llantas'], hoy: true } });
    const b = M.cambiar(a.estado, a.guardado, 'cesped');
    assert.deepEqual(plano(b.guardado), plano(a.guardado), 'repetir el mismo modo no pierde nada');
    const c = M.cambiar(M.cambiar(a.estado, a.guardado, 'aseo').estado, {}, 'cesped');
    assert.equal(c.estado.tramos, false);
});

test('modos: quitar la pre-ruta de césped la saca del enlace y deja lo de aseo', () => {
    const q = new URLSearchParams(M.sinRutaCesped('lote=1,2&mr=Z1&c=2&hechos=1&cerrados=3&curso=4&vencidos=5&subsanar=2&visitas=1:SUB&abrir=1&tramo=rz:1&modo=aseo&guia=llantas&critico=c:1'));
    for (const k of M.RUTA_CESPED) assert.equal(q.get(k), null, k);
    assert.equal(q.get('tramo'), 'rz:1');
    assert.equal(q.get('modo'), 'aseo');
    assert.equal(q.get('guia'), 'llantas');
    assert.equal(q.get('critico'), 'c:1');
    assert.equal(M.tieneRutaCesped('?lote=5'), true);
    assert.equal(M.tieneRutaCesped('?tramo=rz:1&modo=aseo'), false);
});

test('modos: el enlace decide con qué modo abre', () => {
    assert.equal(M.deEnlace(enlace({ modo: 'aseo' }), 'cesped'), 'aseo', '?modo= manda');
    assert.equal(M.deEnlace(enlace({ lote: '532' }), 'aseo'), 'cesped', 'un lote no abre en aseo');
    assert.equal(M.deEnlace(enlace({ lote: '532' }), 'todo'), 'todo');
    assert.equal(M.deEnlace(enlace({ tramo: 'rz:1' }), 'cesped'), 'aseo');
    assert.equal(M.deEnlace(enlace({ critico: 'c:1', lote: '5' }), 'aseo'), 'todo', 'si pide de los dos, todo');
    assert.equal(M.deEnlace(enlace({}), 'aseo'), 'aseo', 'sin enlace sigue el que tenía');
});

test('modos: para mostrar algo del otro trabajo se cambia de modo, sin perder la pre-ruta', () => {
    assert.equal(M.destino('cesped', 'aseo', false), 'aseo');
    assert.equal(M.destino('cesped', 'aseo', true), 'todo', 'con pre-ruta no pasa a Aseo, que la quitaría');
    assert.equal(M.destino('aseo', 'cesped', true), 'cesped');
    assert.equal(M.destino('cesped', 'ambos', false), 'cesped');
    assert.equal(M.destino('todo', 'aseo', true), 'todo');
});

test('modos: una capa de aseo que quedó prendida en Césped se apaga y se suma a lo guardado', () => {
    const g = { aseo: { capas: ['barrido_tarde'], tramos: true, guia: { on: ['llantas'], hoy: false } } };
    const r = M.cambiar({ cuadrillas: ['2'], capas: ['barrido_dom', 'comunas'], tramos: false, guia: { on: [], hoy: false } }, g, 'cesped');
    assert.deepEqual(plano(r.estado.capas), ['comunas']);
    assert.deepEqual(plano(r.estado.cuadrillas), ['2']);
    assert.deepEqual(plano(r.guardado.aseo), { capas: ['barrido_tarde', 'barrido_dom'], tramos: true, guia: { on: ['llantas'], hoy: false } });
    const a = M.cambiar({ cuadrillas: ['3'], capas: [], predios: {}, vencidos: false }, { cesped: { capas: ['espartillos'], cuadrillas: ['2'], predios: { publico: true }, especiales: true, vencidos: false } }, 'aseo');
    assert.deepEqual(plano(a.guardado.cesped), { capas: ['espartillos'], cuadrillas: ['2', '3'], predios: { publico: true }, especiales: true, vencidos: false });
});

test('modos: la pre-ruta abre sin barrido y el barrido vuelve al abrir el mapa sin ella', () => {
    const capas = ['barrido_dom', 'comunas', 'barrido_noche', 'puntos_criticos', 'rutas_lv'];
    const r = M.sinBarrido(capas, {});
    assert.deepEqual(plano(r.capas), ['comunas', 'puntos_criticos', 'rutas_lv'], 'solo sale el barrido');
    assert.equal(capas.length, 5, 'no cambia lo que recibe');
    const otra = M.sinBarrido(r.capas, r.guardado);
    assert.deepEqual(plano(otra), plano(r), 'abrir otra pre-ruta no pierde ni repite lo guardado');
    const v = M.cambiar({ capas: r.capas, cuadrillas: ['2'], tramos: true, guia: { on: ['llantas'], hoy: false } }, r.guardado, 'todo');
    assert.deepEqual(plano(v.estado.capas).sort(), capas.slice().sort());
    assert.ok(v.estado.tramos && v.estado.guia.on.length === 1, 'tramos y guía siguen como estaban');
    assert.deepEqual(plano(v.guardado), {});
});

test('modos: sin barrido prendido no se guarda nada, y se suma a lo ya guardado de aseo', () => {
    assert.deepEqual(plano(M.sinBarrido([], null)), { capas: [], guardado: {} });
    assert.deepEqual(plano(M.sinBarrido(['comunas'], {})), { capas: ['comunas'], guardado: {} });
    const g = M.sinBarrido(['barrido_dom', 'barrido_tarde'], { aseo: { capas: ['barrido_tarde'], tramos: true, guia: { on: ['llantas'], hoy: true } } }).guardado;
    assert.deepEqual(plano(g.aseo), { capas: ['barrido_tarde', 'barrido_dom'], tramos: true, guia: { on: ['llantas'], hoy: true } });
});

test('modos: una capa apagada a mano no vuelve sola', () => {
    const g = M.olvidarCapa({ aseo: { capas: ['barrido_dom', 'barrido_tarde'], tramos: true } }, 'barrido_dom');
    assert.deepEqual(plano(g), { aseo: { capas: ['barrido_tarde'], tramos: true } });
    assert.deepEqual(plano(M.olvidarCapa(null, 'barrido_dom')), {});
});
