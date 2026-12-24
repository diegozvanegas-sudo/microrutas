// 🌱 Manto Verde: la página sale del Mapa rápido sin tocarlo y solo cambian los lotes revisados. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { mantoHtml } from '../tools/manto_html.mjs';
import { armar, conPintado, leerManto, leerLotes, decodificar, areaPol } from '../tools/generar_manto_verde.mjs';
import { puede, clavePagina } from '../src/secciones.js';

const lee = (r) => fs.readFileSync(new URL('../' + r, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const manto = leerManto();
const base = leerLotes(lee('public/data/rapido/lotes_4.js'));
function lotesManto() {
    const w = {}; let d;
    vm.runInNewContext(lee('public/data/rapido/manto_4.js'), { window: w, cargarLotes: (c, x) => { assert.equal(c, '4'); d = x; } });
    return { antes: JSON.parse(JSON.stringify(w.mantoAntes)), d: JSON.parse(JSON.stringify(d)) };
}
function script() {
    const w = {};
    vm.runInNewContext(lee('public/js/mapa_modos.js'), { window: w, URLSearchParams });
    vm.runInNewContext(lee('public/js/manto_verde.js'), { window: w, document: {} });
    return w;
}
const plano = (x) => JSON.parse(JSON.stringify(x));

test('manto verde: la página está al día con el Mapa rápido', () => {
    assert.equal(lee('manto_verde.html'), mantoHtml(lee('mapa_rapido.html')), 'Corra: node tools/generar_manto_verde.mjs');
});

test('manto verde: el Mapa rápido tiene el botón para entrar (solo con permiso) y Manto Verde no se enlaza a sí misma', () => {
    const boton = lee('mapa_rapido.html').match(/<a [^>]*id="btn-manto"[^>]*>/g);
    assert.equal(boton?.length, 1);
    assert.match(boton[0], /href="manto_verde\.html"/);
    assert.match(boton[0], /data-seccion="manto"/);
    assert.ok(!lee('manto_verde.html').includes('id="btn-manto"'));
    assert.match(lee('manto_verde.html'), /id="btn-completo" href="mapa_rapido\.html"/);
});

test('manto verde: si el Mapa rápido cambia donde se engancha, avisa cuál (no sale una página a medias)', () => {
    assert.throws(() => mantoHtml(lee('mapa_rapido.html').replace('<title>Mapa</title>', '<title>Otro</title>')), /se esperaba 1 vez y hay 0.*title/);
});

test('manto verde: los lotes sin revisar quedan idénticos y ninguna microrruta se pierde', () => {
    const { d } = lotesManto(), sin = (l) => !manto.microrrutas[l.m];
    assert.deepEqual(d.lotes.filter(sin), base.lotes.filter(sin));
    assert.deepEqual(d.t, base.t);
    assert.deepEqual([...new Set(d.lotes.map((l) => l.m))].sort(), [...new Set(base.lotes.map((l) => l.m))].sort());
    assert.ok(d.lotes.filter(sin).every((l) => !l.v));
});

test('manto verde: no falta ninguna microrruta de la cuadrilla 4 por revisar, y cada una dice por qué', () => {
    const faltan = [...new Set(base.lotes.map((l) => l.m))].filter((mr) => !manto.microrrutas[mr]);
    assert.deepEqual(faltan, []);
    for (const [mr, x] of Object.entries(manto.microrrutas)) {
        assert.ok(['clara', 'confirmar', 'sin_dibujo'].includes(x.estado), mr + ': estado');
        assert.ok(x.nota?.length > 20 && x.fuente, mr + ': sin motivo o sin fuente');
    }
});

test('manto verde: los archivos generados corresponden a manto_verde.json', () => {
    const o = {};
    new Function('o', lee('public/data/direcciones_lotes.js').replace(/^\uFEFF/, '').replace('var direccionesLotes', 'o.d'))(o);
    const r = plano(armar(base, manto, o.d)), g = lotesManto();
    assert.deepEqual(g.d, r.datos);
    assert.deepEqual(g.antes, r.antes);
    assert.ok(lee('public/data/rapido/manto_resumen.js').includes(JSON.stringify(r.resumen)));
    assert.equal(r.resumen.total, 143);
});

test('manto verde: cada dibujo es válido, está en Medellín y su área cuadra', () => {
    for (const [mr, d] of Object.entries(manto.microrrutas)) {
        assert.ok(['clara', 'confirmar', 'sin_dibujo'].includes(d.estado), mr);
        assert.ok(d.nota.length > 20 && d.fuente, mr);
        assert.ok(d.partes.length, mr);
        let suma = 0;
        for (const p of d.partes) {
            for (const r of p.g) {
                assert.ok(r.length >= 4, mr);
                assert.deepEqual(r[0], r.at(-1), mr);
                r.forEach(([x, y]) => assert.ok(x > -75.6 && x < -75.53 && y > 6.25 && y < 6.32, mr));
            }
            suma += areaPol(p.g);
        }
        assert.ok(Math.abs(suma - d.area) <= Math.max(3, d.area * .01), mr + ' ' + suma + ' ' + d.area);
    }
});

test('manto verde: lo guardado tiene la misma forma que lo dibujado (error menor a 20 cm)', () => {
    const { d } = lotesManto();
    for (const [mr, m] of Object.entries(manto.microrrutas)) {
        const ls = d.lotes.filter((l) => l.m === mr);
        assert.equal(ls.length, m.partes.length, mr);
        ls.forEach((l, i) => decodificar(l.g[0][0]).forEach(([x, y], k) => {
            const o = m.partes[i].g[0][k];
            assert.ok(Math.hypot(x - o[0], y - o[1]) < 2e-6, mr);
        }));
        assert.ok(ls.every((l) => !l.u), mr + ': ya no es aproximado');
    }
});

test('manto verde: lo pintado por la interventoría se suma sin tocar lo ya dibujado', () => {
    const cuadro = (x) => [[x, 6.27], [x + .0001, 6.27], [x + .0001, 6.2701], [x, 6.2701], [x, 6.27]];
    const m = { cuadrilla: '4', microrrutas: { A: { estado: 'clara', nota: 'vieja', fuente: 'f', area: 100, partes: [{ nueva: 0, g: [cuadro(-75.55)] }] }, B: { area: 1, partes: [] } } };
    const copia = plano(m), r = conPintado(m, { A: { partes: [cuadro(-75.56), cuadro(-75.57)] } });
    assert.deepEqual(m, copia);
    assert.equal(r.microrrutas.A.partes.length, 3);
    assert.deepEqual(r.microrrutas.A.partes[0], m.microrrutas.A.partes[0]);
    assert.ok(r.microrrutas.A.partes.slice(1).every((p) => p.nueva === 1));
    assert.ok(Math.abs(r.microrrutas.A.area - 346) < 2, String(r.microrrutas.A.area));
    assert.equal(r.microrrutas.A.nota, 'vieja');
    assert.equal(r.microrrutas.B, m.microrrutas.B);
    assert.deepEqual(conPintado(m, {}), m);
    assert.throws(() => conPintado(m, { Z: { partes: [] } }), /Z no está/);
});

test('manto verde: El Pomar tiene el lote y las tres franjas que pintó la interventoría', () => {
    const ls = lotesManto().d.lotes.filter((l) => l.m === 'Z1CC0089');
    assert.equal(ls.length, 9);
    assert.ok(Math.abs(manto.microrrutas.Z1CC0089.area - 10452) <= 5);
    assert.ok(ls.slice(-4).every((l) => l.v.n === 1 && +l.a > 100));
});

test('manto verde: un lote que no existe se rechaza', () => {
    assert.throws(() => armar(base, { cuadrilla: '4', microrrutas: { Z9CC9999: { partes: [] } } }, {}), /Z9CC9999/);
});

test('manto verde: solo zonas verdes; el Mapa rápido conserva sus modos', () => {
    const { MapaModos: M } = script(), orig = {};
    vm.runInNewContext(lee('public/js/mapa_modos.js'), { window: orig, URLSearchParams });
    assert.equal(M.valido('aseo'), 'cesped');
    assert.equal(M.deEnlace((k) => (k === 'modo' ? 'aseo' : null), 'todo'), 'cesped');
    for (const s of ['tramos', 'guia', 'rutas', 'filtro']) assert.equal(M.veSeccion('cesped', s), false, s);
    for (const s of ['cuad', 'capas', 'predios', 'especiales', 'modos']) assert.equal(M.veSeccion('cesped', s), true, s);
    for (const c of ['barrido_dom', 'puntos_criticos', 'rutas_lv', 'rutas_ryt', 'rutas_sif']) assert.equal(M.veCapa('cesped', c), false, c);
    for (const c of ['comunas', 'espartillos', 'tentativos']) assert.equal(M.veCapa('cesped', c), true, c);
    assert.equal(orig.MapaModos.valido('aseo'), 'aseo');
});

test('manto verde: preferencias aparte y solo cambia el archivo de la cuadrilla 4', () => {
    const { MantoVerde: V } = script();
    assert.equal(V.clave('rapido_capas'), 'manto_capas');
    assert.equal(V.clave('subsanaciones_cache'), 'subsanaciones_cache');
    assert.equal(V.archivo('lotes_4'), 'manto_4');
    assert.equal(V.archivo('lotes_1'), 'lotes_1');
    assert.equal(V.archivo('capa_comunas'), 'capa_comunas');
});

test('manto verde: estilo y ficha según el estado; el texto se escapa', () => {
    const { MantoVerde: V } = script(), b = { color: 'x' }, esc = (s) => String(s).replace(/</g, '&lt;');
    assert.equal(V.estilo({ c: '1' }, b), b);
    assert.equal(V.estilo({ v: { e: 'inventado' } }, b), b);
    assert.equal(V.estilo({ v: { e: 'clara' } }, b).dashArray, null);
    assert.equal(V.estilo({ v: { e: 'clara', n: 1 } }, b).dashArray, '7 5');
    assert.equal(V.ficha({ c: '1' }, esc), '');
    assert.match(V.ficha({ c: '4' }, esc), /Todavía no se ha revisado/);
    const h = V.ficha({ c: '4', v: { e: 'confirmar', t: '<b>', f: 'x', a: 1200, h: 0, n: 1 } }, esc);
    assert.ok(h.includes('&lt;b>') && h.includes('Sin dibujo') && h.includes('Parte nueva') && h.includes('—'));
    assert.deepEqual(plano(V.contar([{ e: 'clara' }, { e: 'clara' }, { e: 'confirmar' }])), { clara: 2, confirmar: 1, sin_dibujo: 0 });
});

test('manto verde: quien no puede ver el mapa tampoco ve Manto Verde', () => {
    assert.equal(clavePagina('https://x/microrutas/manto_verde.html?lote=67'), 'manto');
    assert.equal(puede({ ocultas: [] }, 'manto'), true);
    assert.equal(puede({ ocultas: ['mapa'] }, 'manto'), false);
    assert.equal(puede({ ocultas: ['manto'] }, 'mapa'), true);
});
