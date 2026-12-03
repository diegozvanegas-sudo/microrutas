// 📐 Análisis de lotes: leer las calles del texto (calles.js) y clasificar la delimitación (analisis.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extraerCalles, alternas, tipoZona, loteEnTexto, arreglarTildes } from '../src/analisis/calles.js';
import { UMBRALES, clasificar, filtrar, contar, porGrupo, histograma, principal, percentiles, porMicrorruta, filasExcel, limites, marcaDe, contarMarcas } from '../src/analisis/analisis.js';

const claves = (t) => extraerCalles(t).map((c) => c.clave);

test('análisis: calles del texto con sus letras, sur y bis', () => {
    assert.deepEqual(claves('Parque en la carrera 34 con calle 8. Se anexa a lote 841.'), ['cr 34', 'cl 8']);
    assert.deepEqual(claves('Cr 91 x cl 65c'), ['cr 91', 'cl 65c']);
    assert.deepEqual(claves('Cl 65C y Calle 10 Sur'), ['cl 65c', 'cl 10sur']);
    assert.deepEqual(claves('Carrera 43 A con calle 10 BIS'), ['cr 43a', 'cl 10bis']);
    assert.deepEqual(claves('Kr 52 #45-20'), ['cr 52']);
    assert.equal(extraerCalles('Calle 10 Sur')[0].texto, 'calle 10 sur');
});

test('análisis: varias vías del mismo tipo («carreras 65 y 63A», «desde … hasta la 45»)', () => {
    assert.deepEqual(claves('Sardinel en la calle 10 entre carreras 43 y 45A'), ['cl 10', 'cr 43', 'cr 45a']);
    assert.deepEqual(claves('entre calles 10, 11 y 12 desde la carrera 43 hasta la 45'), ['cl 10', 'cl 11', 'cl 12', 'cr 43', 'cr 45']);
    assert.deepEqual(claves('Cra. 80 entre Cll 30 y 33'), ['cr 80', 'cl 30', 'cl 33']);
});

test('análisis: «10 a la altura» no es la 10A, y las medidas no son vías', () => {
    assert.deepEqual(claves('calle 10 a la altura de la cr 43'), ['cl 10', 'cr 43']);
    assert.deepEqual(claves('zona de 200 m2 en la calle 50 y 30 metros'), ['cl 50']);
    assert.deepEqual(claves('Lote del municipio sin dirección'), []);
});

test('análisis: avenidas numeradas también se buscan como calle o carrera', () => {
    assert.deepEqual(alternas('av 80'), ['av 80', 'cr 80', 'cl 80']);
    assert.deepEqual(alternas('cr 80'), ['cr 80', 'av 80']);
    assert.deepEqual(alternas('tv 39'), ['tv 39']);
});

test('análisis: tipo de zona, lote del texto y tildes dañadas', () => {
    assert.deepEqual(tipoZona('Sardinel en el parque de Belén'), { tipo: 'sardinel', forma: 'angosto' });
    assert.deepEqual(tipoZona('Parque infantil con sardineles'), { tipo: 'parque', forma: 'amplio' });
    assert.deepEqual(tipoZona('Andén de la calle 10'), { tipo: 'anden', forma: 'angosto' });
    assert.equal(tipoZona('Talud junto a la quebrada'), null);
    assert.equal(loteEnTexto('Se anexa al lote 827.'), '827');
    assert.equal(loteEnTexto('parques (lote 6-45)'), '');
    assert.equal(loteEnTexto('pañoleta (lote 4 - 6)'), '');
    assert.equal(loteEnTexto('otros lotes'), '');
    assert.equal(arreglarTildes('urbanizaciÃ³n'), 'urbanización');
    assert.equal(arreglarTildes('p�blica  y ï¿½'), 'p?blica y ?');
});

const base = { f: 1, l: '841', m: 'Z5CC0026', c: '8', z: 5, t: 'Parque en la carrera 34 con calle 8', fu: 'texto', ti: 'parque', fo: 'amplio',
    a: 120, ac: 111, an: 6, p: [6.2, -75.5], ca: [['carrera 34', 4, 6.2, -75.5], ['calle 8', 30, 6.2, -75.5]], pl: '841', pc: '8' };

test('análisis: un lote que cumple en todo', () => {
    const r = clasificar(base);
    assert.equal(r.e, 'ok');
    assert.deepEqual([r.calles.e, r.area.e, r.tipo.e, r.asig.e], ['ok', 'ok', 'ok', 'ok']);
    assert.deepEqual(r.motivos, []);
});

test('análisis: calles — manda la más cercana; lejos es no cumple; de la dirección como mucho dudoso', () => {
    // Basta con estar junto a una de las calles que nombra
    assert.equal(clasificar({ ...base, ca: [['calle 48f', 400], ['carrera 102', 12]] }).calles.e, 'ok');
    assert.equal(clasificar({ ...base, ca: [['carrera 34', 90]] }).calles.e, 'duda');
    const lejos = clasificar({ ...base, ca: [['carrera 34', 700]] });
    assert.equal(lejos.calles.e, 'mal');
    assert.ok(lejos.motivos.includes('calle-lejos'));
    assert.equal(clasificar({ ...base, fu: 'direccion', ca: [['carrera 34', 700]] }).calles.e, 'duda');
    // Si otra calle del texto no está cerca en OpenStreetMap, lejos queda dudoso
    assert.equal(clasificar({ ...base, ca: [['calle 18d', null], ['carrera 89', 693]] }).calles.e, 'duda');
    // Una de referencia muy lejos baja el «cumple» a dudoso
    const ref = clasificar({ ...base, ca: [['carrera 34', 3], ['calle 1', 2800]] });
    assert.equal(ref.calles.e, 'duda');
    assert.ok(ref.motivos.includes('ref-lejos'));
    // Sin calles o sin encontrarlas cerca: no se puede comprobar
    assert.equal(clasificar({ ...base, ca: undefined }).calles.e, 'nd');
    assert.equal(clasificar({ ...base, ca: [['calle 70b', null]] }).calles.e, 'nd');
    assert.equal(principal({ ca: [['a', 50], ['b', null], ['c', 8]] })[0], 'c');
});

test('análisis: área de campo contra dibujo, sin contar diferencias pequeñas', () => {
    assert.equal(clasificar({ ...base, a: 200, ac: 111 }).area.e, 'duda');
    assert.equal(clasificar({ ...base, a: 384, ac: 111 }).area.e, 'mal');
    assert.equal(clasificar({ ...base, a: 30, ac: 12 }).area.e, 'ok'); // 18 m² de diferencia: no cuenta
    assert.equal(clasificar({ ...base, ac: undefined }).area.e, 'nd');
    assert.match(clasificar({ ...base, a: 384, ac: 111 }).area.msg, /más grande/);
});

test('análisis: área de campo del lote entero repetida en sus polígonos se compara con la suma', () => {
    const x = { ...base, a: 900, ac: 20000, ag: 19500, ng: 12 };
    const r = clasificar(x);
    assert.equal(r.area.e, 'ok');
    assert.match(r.area.msg, /lote entero/);
    // Si la suma queda más lejos que el propio polígono, se compara con el polígono
    assert.equal(clasificar({ ...base, a: 120, ac: 111, ag: 900, ng: 3 }).area.e, 'ok');
    assert.equal(clasificar({ ...base, a: 900, ac: 20000 }).area.e, 'mal');
});

test('análisis: tipo de zona solo da dudoso; lote y microrruta contra la programación', () => {
    assert.equal(clasificar({ ...base, ti: 'sardinel', fo: 'angosto', an: 12 }).tipo.e, 'duda');
    assert.equal(clasificar({ ...base, ti: 'parque', fo: 'amplio', an: 1 }).tipo.e, 'duda');
    assert.equal(clasificar({ ...base, ti: undefined }).tipo.e, 'nd');
    assert.equal(clasificar({ ...base, pl: '842' }).asig.e, 'mal');
    assert.equal(clasificar({ ...base, pc: '3' }).asig.e, 'mal');
    assert.equal(clasificar({ ...base, l: 'NA', pl: 'N/A' }).asig.e, 'ok');
    assert.equal(clasificar({ ...base, lt: '900' }).asig.e, 'duda');
    assert.equal(clasificar({ ...base, m: undefined }).asig.e, 'duda');
});

test('análisis: dibujo suelto fuera de la ciudad o sin área', () => {
    const r = clasificar({ ...base, m: undefined, l: undefined, a: 0.2, p: [6.18, -75.39] });
    assert.equal(r.asig.e, 'mal');
    assert.ok(r.motivos.includes('suelto'));
    assert.match(r.asig.msg, /fuera de Medellín y mide menos de 1 m²/);
    assert.equal(clasificar(base).asig.e, 'ok');
});

test('análisis: los límites se pueden mover y no quedan al revés', () => {
    assert.equal(clasificar({ ...base, ca: [['carrera 34', 90]] }, { calle: 100 }).calles.e, 'ok');
    const u = limites({ calle: 200, calleDuda: 50, area: 0.5, ancho: 'x' });
    assert.equal(u.calleDuda, 200);
    assert.equal(u.area, 1);
    assert.equal(u.ancho, UMBRALES.ancho);
});

test('análisis: filtros, conteos, grupos, histograma y microrrutas', () => {
    const xs = [base, { ...base, f: 2, z: 2, c: '3', m: 'Z2CC0001', l: '10', pl: '10', pc: '3', ca: [['calle 8', 700]] }, { ...base, f: 3, a: 400, ti: 'sardinel', fo: 'angosto', an: 20 }];
    const lista = xs.map((x, i) => ({ x, r: clasificar(x), i }));
    assert.deepEqual(contar(lista), { total: 3, ok: 1, duda: 0, mal: 2, nd: 0 });
    assert.equal(filtrar(lista, { revisar: true }).length, 2);
    assert.equal(filtrar(lista, { zona: '2' }).length, 1);
    assert.equal(filtrar(lista, { revision: 'calles', estado: 'mal' }).length, 1);
    assert.equal(filtrar(lista, { motivo: 'ancho' }).length, 1);
    assert.equal(filtrar(lista, { tipo: 'sardinel' }).length, 1);
    assert.equal(filtrar(lista, { dist: [500, 1000] }).length, 1);
    assert.equal(filtrar(lista, { texto: 'z2cc' }).length, 1);
    const zonas = porGrupo(lista, (x) => x.z, 'general', (k) => 'Zona ' + k);
    assert.deepEqual(zonas.map((g) => [g.nombre, g.total, g.mal]), [['Zona 2', 1, 1], ['Zona 5', 2, 1]]);
    const h = histograma([5, 15, 1200, null]);
    assert.equal(h[0].n, 1); assert.equal(h[1].n, 1); assert.equal(h[h.length - 1].n, 1); assert.equal(h[h.length - 1].hasta, null);
    assert.deepEqual(percentiles([1, 2, 3, 4, 5], [0, 0.5, 1]), [1, 3, 5]);
    const mrs = porMicrorruta(lista, { Z5CC0026: { ap: 260 } });
    const z5 = mrs.find((c) => c.m === 'Z5CC0026');
    assert.equal(z5.n, 2); assert.equal(z5.ad, 520); assert.equal(z5.r, 2);
    const filas = filasExcel(lista);
    assert.equal(filas.length, 3);
    assert.equal(filas[1].Estado, 'No cumple');
    assert.equal(filas[1]['Calle principal (m)'], 700);
});

test('marcas de revisión: estado, dibujo cambiado, filtro y Excel', () => {
    const x = { f: 1, l: '10', a: 100, ca: [], t: 'Sardinel' };
    const it = (m, a) => { const y = Object.assign({}, x, { a: a == null ? 100 : a }); return { x: y, r: clasificar(y, UMBRALES), m }; };
    const sin = it(null), bien = it({ v: 'bien', area: 100, nota: 'ok', quien: 'Ana', fecha: '1/12/2026' }),
        mal = it({ v: 'corregir', area: 101 }), cambio = it({ v: 'bien', area: 100 }, 150), viejo = it({ v: 'bien', area: null });
    assert.equal(marcaDe(sin), '');
    assert.equal(marcaDe(bien), 'bien');
    assert.equal(marcaDe(mal), 'corregir'); // 1 % de diferencia no cuenta como cambio
    assert.equal(marcaDe(cambio), 'cambio');
    assert.equal(marcaDe(viejo), 'bien');
    const todos = [sin, bien, mal, cambio, viejo];
    assert.deepEqual(contarMarcas(todos), { bien: 2, corregir: 1, cambio: 1, sin: 1 });
    assert.deepEqual(filtrar(todos, { marca: 'sin' }), [sin, cambio]);
    assert.equal(filtrar(todos, { marca: 'revisados' }).length, 4);
    assert.deepEqual(filtrar(todos, { marca: 'corregir' }), [mal]);
    assert.equal(filtrar(todos, {}).length, 5);
    const fila = filasExcel([bien, sin]);
    assert.equal(fila[0].Revisado, 'Revisado: está bien');
    assert.equal(fila[0]['Nota de la revisión'], 'ok · Ana · 1/12/2026');
    assert.equal(fila[1].Revisado, '');
});
