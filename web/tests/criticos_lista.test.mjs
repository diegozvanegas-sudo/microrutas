import test from 'node:test';
import assert from 'node:assert/strict';
import { zonaNormal, fijosDeArchivo, listaCompleta, contar, filtrar, validar, recorte } from '../src/criticos/lista.js';

const ARCHIVO = 'cargarCapa("puntos_criticos",{"tipo":"punto","items":[{"n":"Calle 100A con carrera 51","z":"Zona 1","g":[-75559498,6293301]},' +
    '{"n":"Parque Guadalupe","z":"Zona 1","g":[-75549763,6286639],"d":"Calle 95A carrera 42B"},{"n":"Bulevar","z":"Zona 2","g":[-75570000,6280000]}]});';

test('fijosDeArchivo lee el archivo del mapa con su id estable', () => {
    const f = fijosDeArchivo(ARCHIVO);
    assert.equal(f.length, 3);
    assert.deepEqual(f[1], { id: 'f:-75549763,6286639', n: 'Parque Guadalupe', z: 'Zona 1', d: 'Calle 95A carrera 42B', lat: 6.286639, lon: -75.549763 });
    assert.deepEqual(fijosDeArchivo('basura'), []);
});

test('listaCompleta: corrige fijos sin moverlos, suma los de campo e incluye los quitados', () => {
    const f = fijosDeArchivo(ARCHIVO);
    const base = {
        'f:-75549763,6286639': { id: 'f:-75549763,6286639', descripcion: 'Bolsas los lunes', lat: 1, lon: 1, origen: 'fijo' },
        'f:-75570000,6280000': { id: 'f:-75570000,6280000', quitado: true },
        'c:abc': { id: 'c:abc', nombre: 'Esquina nueva', zona: 'Zona 2', lat: 6.27, lon: -75.58, origen: 'campo' },
        'f:viejo': { id: 'f:viejo', nombre: 'ya no está en el archivo', lat: 6.2, lon: -75.5 },
    };
    const l = listaCompleta(f, base);
    assert.equal(l.length, 4);
    const g = l.find((p) => p.nombre === 'Parque Guadalupe');
    assert.equal(g.descripcion, 'Bolsas los lunes');
    assert.equal(g.lat, 6.286639, 'un fijo no se mueve');
    assert.equal(l.find((p) => p.nombre === 'Bulevar').quitado, true);
    assert.deepEqual(l.map((p) => p.zona), ['Zona 1', 'Zona 1', 'Zona 2', 'Zona 2'], 'ordenados por zona');
    const c = contar(l);
    assert.deepEqual([c.activos, c.campo, c.sinDesc, c.quitados], [3, 1, 2, 1]);
    assert.deepEqual(c.porZona, { 'Zona 1': 2, 'Zona 2': 1 });
});

test('filtrar por ver, zonas y texto sin tildes', () => {
    const l = [
        { id: 'a', nombre: 'Parque Bolívar', zona: 'zona 7', descripcion: '', origen: 'fijo' },
        { id: 'b', nombre: 'Calle 50', zona: 'Zona 4', descripcion: 'escombros', origen: 'campo' },
        { id: 'c', nombre: 'Viejo', zona: '', descripcion: '', origen: 'fijo', quitado: true },
    ];
    assert.deepEqual(filtrar(l, {}).map((p) => p.id), ['a', 'b']);
    assert.deepEqual(filtrar(l, { ver: 'quitados' }).map((p) => p.id), ['c']);
    assert.deepEqual(filtrar(l, { ver: 'campo' }).map((p) => p.id), ['b']);
    assert.deepEqual(filtrar(l, { ver: 'sindesc' }).map((p) => p.id), ['a']);
    assert.deepEqual(filtrar(l, { zonas: ['Zona 7'] }).map((p) => p.id), ['a']);
    assert.deepEqual(filtrar(l, { q: 'bolivar' }).map((p) => p.id), ['a']);
    assert.deepEqual(filtrar(l, { q: 'ESCOMBROS' }).map((p) => p.id), ['b']);
    assert.deepEqual(filtrar(l, { ver: 'quitados', zonas: ['Sin zona'] }).map((p) => p.id), ['c']);
});

test('validar: nombre o dirección, ubicación obligatoria salvo en los fijos, aviso fuera de Medellín', () => {
    assert.match(validar({ nombre: '', direccion: ' ' }, null, { lat: 6.25, lon: -75.57 }).error, /nombre o la dirección/);
    assert.match(validar({ nombre: 'X' }, null, null).error, /Falta la ubicación/);
    assert.match(validar({ nombre: 'X', descripcion: 'a'.repeat(1001) }, null, { lat: 6.25, lon: -75.57 }).error, /muy larga/);
    const ok = validar({ nombre: ' Calle 50 ', zona: '4' }, null, { lat: 6.2512345678, lon: -75.57 });
    assert.deepEqual(ok, { datos: { nombre: 'Calle 50', direccion: '', zona: 'Zona 4', descripcion: '', lat: 6.251235, lon: -75.57 }, aviso: '' });
    assert.match(validar({ nombre: 'X' }, null, { lat: -75.57, lon: 6.25 }).aviso, /fuera de Medellín/);
    const fijo = validar({ nombre: 'Y' }, { origen: 'fijo', lat: 6.3, lon: -75.55 }, { lat: 1, lon: 1 });
    assert.equal(fijo.datos.lat, 6.3);
    assert.equal(fijo.aviso, undefined);
});

test('zonaNormal y recorte', () => {
    assert.equal(zonaNormal('zona 04'), 'Zona 4');
    assert.equal(zonaNormal('Centro'), '');
    assert.equal(recorte('  uno   dos  ', 20), 'uno dos');
    assert.equal(recorte('abcdefghij', 5), 'abcd…');
});

test('deTramo: los puntos junto a la línea o en sus puntos, en el orden del recorrido', async () => {
    const { deTramo, nombreTramo } = await import('../src/criticos/lista.js');
    const lista = [
        { id: 'lejos', lat: 6.2600, lon: -75.5600 },            // ~1 km de la línea
        { id: 'fin', lat: 6.2500, lon: -75.5520 },              // al final de la línea
        { id: 'inicio', lat: 6.2503, lon: -75.5590 },           // ~33 m de la línea, cerca del comienzo
        { id: 'parada', lat: 6.2400, lon: -75.5700 }            // lejos de la línea pero es un punto del tramo
    ];
    const tramo = { geo: { lineas: [[[6.25, -75.56], [6.25, -75.55]]], puntos: [[6.24, -75.57]] } };
    const r = deTramo(lista, tramo);
    assert.deepEqual(r.map(x => x.p.id), ['parada', 'inicio', 'fin']);
    assert.deepEqual(r.map(x => x.n), [1, 2, 3]);
    assert.ok(r[1].m > 25 && r[1].m < 40);
    assert.deepEqual(r.map(x => x.propio), [true, false, false]);
    // sin línea: en el orden de sus puntos
    const solo = deTramo(lista, { geo: { puntos: [[6.25, -75.552], [6.24, -75.57]] } });
    assert.deepEqual(solo.map(x => x.p.id), ['fin', 'parada']);
    assert.deepEqual(deTramo(lista, { geo: null }), []);
    assert.equal(nombreTramo({ tramo: 'Recorrido Zona 1 (1 de 11) · 13.9 km: Calle 94 → Carrera 50' }), 'Recorrido Zona 1 (1 de 11) · 13.9 km');
});

test('sin señal: lo de este equipo se ve y manda solo si es más nuevo que la base', async () => {
    const { conLocales } = await import('../src/criticos/lista.js');
    const base = { 'c:1': { id: 'c:1', nombre: 'Base', lat: 6.2, lon: -75.5, hora: 100 } };
    const nuevo = conLocales(base, { 'c:1': { id: 'c:1', nombre: 'Equipo', lat: 6.2, lon: -75.5, hora: 200 }, 'c:2': { id: 'c:2', nombre: 'Otro', lat: 6.2, lon: -75.5, hora: 5 } });
    assert.equal(nuevo['c:1'].nombre, 'Equipo');
    assert.equal(nuevo['c:1'].pendiente, true);
    assert.equal(nuevo['c:2'].pendiente, true);
    assert.equal(base['c:1'].nombre, 'Base');
    assert.equal(conLocales(base, { 'c:1': { id: 'c:1', nombre: 'Viejo', hora: 50 } })['c:1'].nombre, 'Base');
    assert.deepEqual(conLocales(base, null), base);
    assert.equal(listaCompleta([], nuevo).find((p) => p.id === 'c:1').pendiente, true);
});
