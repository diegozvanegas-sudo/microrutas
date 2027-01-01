// 🌱 Manto Verde: la página sale del Mapa rápido sin tocarlo y solo cambian los lotes revisados. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { mantoHtml } from '../tools/manto_html.mjs';
import { armar, armarTodo, versionResumen, arreglarTexto, conPintado, leerManto, leerLotes, areaPol, textoArchivo, textoResumen } from '../tools/generar_manto_verde.mjs';
import { abrir, area, unir } from '../src/mapa/manto_lote.js';
import { avance } from '../src/mapa/manto_editor_html.js';
import { puede, clavePagina } from '../src/secciones.js';

const lee = (r) => fs.readFileSync(new URL('../' + r, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const manto = leerManto();
const base = leerLotes(lee('public/data/rapido/lotes_4.js'));
const RAPIDO = fileURLToPath(new URL('../public/data/rapido/', import.meta.url)), todo = armarTodo(RAPIDO);
const CUADS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];
function script() {
    const w = {};
    vm.runInNewContext(lee('public/js/mapa_modos.js'), { window: w, URLSearchParams });
    vm.runInNewContext(lee('src/mapa/manto_verde.js'), { window: w, document: {} });
    return w;
}
const plano = (x) => JSON.parse(JSON.stringify(x));

test('manto verde: la página está al día con el Mapa rápido', () => {
    assert.equal(lee('manto_verde.html'), mantoHtml(lee('mapa_rapido.html'), versionResumen()), 'Corra: node tools/generar_manto_verde.mjs');
});

test('manto verde: el Mapa rápido tiene el botón para entrar (solo con permiso) y Manto Verde no se enlaza a sí misma', () => {
    const boton = lee('mapa_rapido.html').match(/<a [^>]*id="btn-manto"[^>]*>/g);
    assert.equal(boton?.length, 1);
    assert.match(boton[0], /href="manto_verde\.html"/);
    assert.match(boton[0], /data-seccion="manto"/);
    assert.ok(!lee('manto_verde.html').includes('id="btn-manto"'));
});

test('manto verde: solo verificar y sacar el Excel; nada lleva a otra sección', () => {
    const h = lee('manto_verde.html'), cuerpo = h.slice(h.indexOf('<body'), h.indexOf('<script src="js/leaflet.js">'));
    assert.deepEqual(cuerpo.match(/href="[^"]*"/g), ['href="mapa_rapido.html"']);   // «Salir», solo en la app instalada
    for (const x of ['data-registrar=', '>Subsanar<', '>Hallazgo<', '>PQR<', 'Tomar foto']) assert.ok(!cuerpo.includes(x), x);
    for (const x of ['data-mv-lista', 'data-mv-excel', 'id="btn-capas"']) assert.ok(cuerpo.includes(x), x);
    // La barra: Capas, Lotes y Excel a la vista, todos con nombre; los botones de la derecha, también
    const nav = cuerpo.match(/<nav id="nav-mapa"[\s\S]*?<\/nav>/)[0];
    assert.deepEqual([...nav.matchAll(/<(?:button|a)[^>]*class="nav-b[\s\S]*?<span>([^<]+)<\/span>/g)].map((m) => m[1]), ['Capas', 'Lotes', 'Excel', 'Salir']);
    const flota = cuerpo.slice(cuerpo.indexOf('<div id="flota"'), cuerpo.indexOf('<nav id="nav-mapa"')).match(/<button[^>]*>/g);
    assert.ok(flota.length >= 4 && flota.every((b) => /aria-label="[^"]+"/.test(b)));
    const ficha = h.slice(h.indexOf('function popupLote(capa) {'), h.indexOf('function refrescarFicha()'));
    assert.ok(ficha.includes('MantoVerde.ficha(p, esc)') && ficha.includes('bloqueRevDesc(p)'));
    assert.ok(!/<a |href|subsan|data-rec|data-preruta/.test(ficha));
    assert.ok(ficha.includes('/^Z(\\d+)/i'), 'la expresión perdió su barra');
    assert.match(lee('src/mapa/manto.css'), /a\[href\][^{]*#mv-salir[^{]*\{ display: none !important/);
    // El Mapa rápido sigue con todo
    for (const x of ['<span>Subsanar</span>', '<span>Hallazgo</span>', 'id="btn-completo" href="index.html"']) assert.ok(lee('mapa_rapido.html').includes(x), x);
});

test('manto verde: diseño de 4 letras, 🌙 nocturno opcional y nada de eso en el Mapa rápido', () => {
    const css = lee('src/mapa/manto_diseno.css'), h = lee('manto_verde.html');
    const medidas = [...css.matchAll(/font-size: ?([^;}]+)/g)].map((m) => m[1].trim());
    assert.deepEqual([...new Set(medidas)].sort(), ['16px', 'inherit', 'var(--t-cuerpo)', 'var(--t-dato)', 'var(--t-detalle)', 'var(--t-titulo)']);
    assert.deepEqual([...css.matchAll(/--t-\w+: (\d+)px/g)].map((m) => +m[1]), [40, 20, 16, 12]);
    assert.ok(h.indexOf('barra_mapa.css') < h.indexOf('manto_diseno.css'), 'va de último');
    assert.match(h, /<body class="manto">\n<script>try \{ if \(localStorage\.getItem\('manto_noche'\) === 'true'\)/);
    assert.ok(h.includes("guardar('rapido_noche', MantoVerde.noche())") && script().MantoVerde.clave('rapido_noche') === 'manto_noche');
    // Al dibujar, la foto vuelve a verse clara
    assert.match(css, /body\.noche:not\(\.mvd-dibujando\) \.leaflet-tile-pane \{ filter/);
    // El color del botón de buscar le dice a la página que los estilos cargaron; si no lo conoce, se recarga
    assert.ok(css.includes('#btn-buscar { background: rgb(255, 180, 84)') && h.includes("m[1] === '255' && m[2] === '180' && m[3] === '84'"));
    for (const x of ['manto_diseno', 'Modo nocturno', 'class="manto"']) assert.ok(!lee('mapa_rapido.html').includes(x), x);
});

test('manto verde: el avance del documento cuenta lo revisado y lo que falta', () => {
    const l = [{ e: 'revisar', p: 1 }, { e: 'revisar', p: 0 }, { e: 'clara', p: 1, quien: 'Ana' }, { e: 'confirmar', p: 1 }], h = avance(l);
    assert.match(h, /<b>2<\/b> de 4 lotes revisados/);
    assert.match(h, /Sin revisar<\/span><span class="mve-fila-bot"><b>2</);
    assert.match(h, /Editados por el equipo<\/span><span class="mve-fila-bot"><b>1</);
    assert.match(h, /data-e="sin_dibujo"[^>]* disabled/);
    assert.match(avance([]), /<b>0<\/b> de 0/);
});

test('manto verde: si el Mapa rápido cambia donde se engancha, avisa cuál (no sale una página a medias)', () => {
    assert.throws(() => mantoHtml(lee('mapa_rapido.html').replace('<title>Mapa</title>', '<title>Otro</title>')), /se esperaba 1 vez y hay 0.*title/);
});

test('manto verde: salen las 11 cuadrillas, ninguna microrruta se pierde y los archivos están al día', () => {
    assert.deepEqual(Object.keys(todo.archivos), CUADS);
    for (const c of CUADS) {
        const antes = leerLotes(lee('public/data/rapido/lotes_' + c + '.js')).lotes, ahora = todo.archivos[c].datos.lotes;
        assert.deepEqual([...new Set(ahora.map((l) => l.m))].sort(), [...new Set(antes.map((l) => l.m))].sort(), c);
        assert.equal(lee('public/data/rapido/manto_' + c + '.js'), textoArchivo(c, todo.archivos[c]), 'Corra: node tools/generar_manto_verde.mjs');
    }
    assert.equal(lee('public/data/rapido/manto_resumen.js'), textoResumen(todo.resumen));
    assert.equal(todo.resumen.lotes.length, 1146);
});

test('manto verde: organizar no pierde textos ni terreno, y lo montado se cuenta una sola vez', () => {
    for (const c of CUADS.filter((x) => x !== '4')) {
        const base = leerLotes(lee('public/data/rapido/lotes_' + c + '.js')), d = todo.archivos[c].datos, por = (ls) => ls.reduce((o, l) => ((o[l.m] ??= []).push(l), o), {});
        const a = por(base.lotes), b = por(d.lotes);
        for (const [mr, ls] of Object.entries(a)) {
            const textos = (x, t) => [...new Set(x.filter((l) => !l.u && l.x !== undefined).map((l) => arreglarTexto(t[l.x])))].sort();
            assert.deepEqual(textos(b[mr], d.t), textos(ls, base.t), mr);
            const g = (x) => x.filter((l) => !l.u).flatMap((l) => abrir(l.g)), suma = area(g(b[mr])), real = area(unir(g(ls)));
            assert.ok(Math.abs(suma - real) <= Math.max(6, real * .01), mr + ': ' + Math.round(suma) + ' y era ' + Math.round(real));
        }
    }
});

test('manto verde: las tildes dañadas se arreglan y un texto sano no cambia', () => {
    for (const c of CUADS) for (const t of todo.archivos[c].datos.t) assert.ok(!/[?ÃÂâ\uFFFD]/.test(t), t);
    assert.equal(arreglarTexto('la antig?a vía 94B â€“ 74, cr 96Âª, estaciÃ³n'), 'la antigua vía 94B – 74, cr 96ª, estación');
    const sano = 'Ampliación (640 m²) en el Peñón, Cl 63 N° 80 a – 59';
    assert.equal(arreglarTexto(sano), sano);
});

test('manto verde: no falta ninguna microrruta de la cuadrilla 4 por revisar, y cada una dice por qué', () => {
    const faltan = [...new Set(base.lotes.map((l) => l.m))].filter((mr) => !manto.microrrutas[mr]);
    assert.deepEqual(faltan, []);
    for (const [mr, x] of Object.entries(manto.microrrutas)) {
        assert.ok(['clara', 'confirmar', 'sin_dibujo'].includes(x.estado), mr + ': estado');
        assert.ok(x.nota?.length > 20 && x.fuente, mr + ': sin motivo o sin fuente');
    }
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

test('manto verde: en la cuadrilla 4 queda el mismo terreno dibujado a mano, ahora por secciones', () => {
    const d = todo.archivos[4].datos;
    for (const [mr, m] of Object.entries(manto.microrrutas)) {
        const ls = d.lotes.filter((l) => l.m === mr), suma = area(ls.flatMap((l) => abrir(l.g)));
        assert.ok(ls.length && ls.length <= m.partes.length, mr);
        // De menos solo puede faltar lo que estaba montado o las astillas de menos de 1 m²
        assert.ok(suma <= m.area * 1.01 + 3 && suma >= m.area * .97 - 3, mr + ' ' + suma + ' ' + m.area);
        assert.ok(ls.every((l) => !l.u && l.v.e === m.estado && l.v.t === m.nota), mr);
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

test('manto verde: El Pomar conserva lo que pintó la interventoría como «Parte nueva»', () => {
    const ls = todo.archivos[4].datos.lotes.filter((l) => l.m === 'Z1CC0089');
    assert.ok(Math.abs(manto.microrrutas.Z1CC0089.area - 10452) <= 5);
    assert.equal(ls.filter((l) => l.v.n === 1).length, 1);
    assert.ok(ls.find((l) => l.v.n === 1).g.length >= 4);
});

test('manto verde: un lote de punto aproximado no desaparece del mapa al editar solo su texto', () => {
    const w = script(), V = w.MantoVerde; let hubo = 0;
    w.mantoResumen = todo.resumen;
    for (const c of CUADS) {
        const d = plano(todo.archivos[c].datos), con = new Set(d.lotes.filter((l) => !l.u).map((l) => l.m));
        V.recibir(c, d);
        for (const mr of new Set(d.lotes.filter((l) => l.u && !con.has(l.m)).map((l) => l.m))) {
            V.docs[mr] = { ...plano(V.docBase(mr)), descripcion: 'Nueva' };
            const r = V.lotesDe(mr); hubo++;
            assert.ok(r.length && r.every((l) => l.u && l.s === 'Nueva'), mr);
        }
    }
    assert.ok(hubo > 5, String(hubo));
});

test('manto verde: un lote que no existe se rechaza', () => {
    assert.throws(() => armar(base, { cuadrilla: '4', microrrutas: { Z9CC9999: { partes: [] } } }, {}), /Z9CC9999/);
});

test('manto verde: solo zonas verdes; el Mapa rápido conserva sus modos', () => {
    const { MapaModos: M } = script(), orig = {};
    vm.runInNewContext(lee('public/js/mapa_modos.js'), { window: orig, URLSearchParams });
    assert.equal(M.valido('aseo'), 'cesped');
    assert.equal(M.deEnlace((k) => (k === 'modo' ? 'aseo' : null), 'todo'), 'cesped');
    for (const s of ['tramos', 'guia', 'rutas', 'filtro', 'especiales', 'modos', 'guiadom']) assert.equal(M.veSeccion('cesped', s), false, s);
    for (const s of ['cuad', 'capas', 'predios', 'ajustes']) assert.equal(M.veSeccion('cesped', s), true, s);
    for (const c of ['barrido_dom', 'puntos_criticos', 'rutas_lv', 'rutas_ryt', 'rutas_sif', 'operativos', 'espartillos', 'servicios_adicionales']) assert.equal(M.veCapa('cesped', c), false, c);
    for (const c of ['comunas', 'zonas', 'tentativos']) assert.equal(M.veCapa('cesped', c), true, c);
    for (const x of ['vencidos', 'sel', 'rec', 'revdesc']) assert.equal(M.veHerramienta('cesped', x), false, x);
    assert.equal(orig.MapaModos.valido('aseo'), 'aseo');
    assert.equal(orig.MapaModos.veHerramienta('cesped', 'sel'), true);
});

test('manto verde: preferencias aparte y cada cuadrilla abre su archivo', () => {
    const { MantoVerde: V } = script();
    assert.equal(V.clave('rapido_capas'), 'manto_capas');
    assert.ok(V.apagada('manto_vencidos') && !V.apagada('manto_cuadrillas'));
    assert.equal(V.clave('subsanaciones_cache'), 'subsanaciones_cache');
    for (const c of CUADS) assert.equal(V.archivo('lotes_' + c), 'manto_' + c);
    for (const n of ['lotes_sin', 'capa_comunas']) assert.equal(V.archivo(n), n);
});

test('manto verde: lo editado va encima del archivo, y al quitarlo vuelve el original', () => {
    const w = script(), V = w.MantoVerde, d = leerLotes(lee('public/data/rapido/manto_4.js').replace(/^.*\n/, ''));
    w.mantoResumen = todo.resumen;
    const pinta = V.recibir('4', d), mr = 'Z1CC0089', antes = plano(V.lotesDe(mr)), b = plano(V.docBase(mr));
    assert.ok(pinta.lotes.every((l) => l.g.length && typeof l.s !== 'number'));
    assert.equal(b.secciones.length, antes.length);
    assert.ok(b.descripcion.length > 20 && b.secciones.some((s) => s.nombre === 'Parte nueva'));
    V.docs[mr] = { ...b, descripcion: 'Otra', quien: '<i>', secciones: [{ ...b.secciones[0], nombre: 'Uno', texto: 'T' }, { id: 'z', nombre: 'vacía', texto: '', g: [] }] };
    const r = plano(V.lotesDe(mr));
    assert.equal(r.length, 1);
    assert.deepEqual([r[0].s, r[0].x, r[0].r, r[0].m, r[0].v.k], ['Otra', 'T', 'Uno', mr, 2]);
    assert.ok(Math.abs(r[0].v.a - area(abrir(b.secciones[0].g))) <= 2);
    assert.ok(V.ficha(r[0], (x) => String(x).replace(/</g, '&lt;')).includes('Editado por &lt;i>'));
    delete V.docs[mr];
    assert.deepEqual(plano(V.lotesDe(mr)), antes);
});

test('manto verde: estilo y ficha según el estado; el texto se escapa', () => {
    const { MantoVerde: V } = script(), b = { color: 'x' }, esc = (s) => String(s).replace(/</g, '&lt;');
    assert.equal(V.estilo({ c: '1' }, b), b);
    assert.equal(V.estilo({ v: { e: 'inventado' } }, b), b);
    assert.equal(V.estilo({ v: { e: 'clara' } }, b).dashArray, null);
    assert.equal(V.estilo({ v: { e: 'clara', n: 1 } }, b).dashArray, '7 5');
    assert.equal(V.estilo({ v: { e: 'revisar' } }, b), b);
    assert.equal(V.ficha({ c: '1' }, esc), '');
    const h = V.ficha({ c: '4', v: { e: 'confirmar', t: '<b>', f: 'x', a: 1200, h: 0, n: 1 } }, esc);
    assert.ok(h.includes('&lt;b>') && h.includes('Sin dibujo') && h.includes('Parte nueva') && h.includes('—'));
    assert.deepEqual(plano(V.contar([{ e: 'clara' }, { e: 'clara' }, { e: 'confirmar' }])), { revisar: 0, clara: 2, confirmar: 1, sin_dibujo: 0 });
});

test('manto verde: quien no puede ver el mapa tampoco ve Manto Verde', () => {
    assert.equal(clavePagina('https://x/microrutas/manto_verde.html?lote=67'), 'manto');
    assert.equal(puede({ ocultas: [] }, 'manto'), true);
    assert.equal(puede({ ocultas: ['mapa'] }, 'manto'), false);
    assert.equal(puede({ ocultas: ['manto'] }, 'mapa'), true);
});

test('manto verde: al publicar, lo guardado en el equipo no se mezcla con la página nueva (31/12/2026: se quedaba en «Cargando…»)', () => {
    const h = lee('manto_verde.html');
    assert.ok(!fs.existsSync(new URL('../public/js/manto_verde.js', import.meta.url)), 'suelto en public/js el equipo entrega el viejo');
    assert.ok(h.includes('manto_resumen.js?v=' + versionResumen() + '"'));
    assert.ok(h.indexOf('/src/mapa/manto_verde.js') < h.indexOf('/src/mapa/main.js'), 'va antes que main.js');
    const w = {}; w.mantoResumen = { cuadrilla: '4', total: 143, revisadas: [] };   // el resumen de la versión anterior
    vm.runInNewContext(lee('src/mapa/manto_verde.js'), { window: w, document: {} });
    assert.deepEqual(plano(w.MantoVerde.cuadrillas()), []);
});
