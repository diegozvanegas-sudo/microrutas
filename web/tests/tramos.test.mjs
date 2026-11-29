import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mensajeTramo, saludo, textoZona, crucesDelTexto, lugarDelTexto, quitarLejanos, ordenarEsquinas, geoLimpia, geoVacia, centroGeo, normalTramo, deFilaTramo,
    aFilaTramo, mezclarTramos, cuentaTramos, nuevoIdTramo, nombreTipo } from '../src/tramos/tramos.js';

test('tramos: saludo por la hora y zona escrita de varias formas', () => {
    assert.equal(saludo(8), 'Buenos días');
    assert.equal(saludo(15), 'Buenas tardes');
    assert.equal(saludo(20), 'Buenas noches');
    assert.equal(textoZona('4'), 'zona 4');
    assert.equal(textoZona('Zona 2'), 'zona 2');
    assert.equal(textoZona(''), '');
    assert.equal(nombreTipo('raro'), 'Recorrido previo');
    assert.match(nuevoIdTramo(1700000000000), /^t:[a-z0-9]+$/);
});

test('tramos: el mensaje del ejemplo real (zona 4 con compañero)', () => {
    var m = mensajeTramo({ zona: '4', tipo: 'previo', companero: '~Cesar Rua', tramo: 'carrera 65 con calle 55-50 y calle 50 entre carreras 65 y 63A',
        hallazgos: ['rcd', 'voluminosos', 'vegetal', 'ordinarios'] }, 15);
    var l = m.split('\n');
    assert.equal(l[0], 'Buenas tardes, la Interventoría del Área de Servicio de Aseo realiza recorrido previo con el compañero @~Cesar Rua por los tramos ' +
        'correspondientes a zona 4: "carrera 65 con calle 55-50 y calle 50 entre carreras 65 y 63A".');
    assert.equal(l[1], 'Durante el recorrido se evidencian puntos con materiales RCD, voluminosos, residuos vegetales y residuos ordinarios dispersos, ' +
        'los cuales fueron dirigidos a los grupos correspondientes para ser atendidos a la mayor brevedad posible.');
    assert.equal(l.length, 2);
});

test('tramos: administrador notificado, habitante de calle, nota y menciones', () => {
    var m = mensajeTramo({ zona: 'Zona 2', tipo: 'recorrido', tramo: 'Boquerón – San Cristóbal', hallazgos: ['voluminosos', 'ordinarios', 'habitante'],
        admin: true, nota: 'Queda pendiente un punto frente a la carrera 64.', menciones: 'Viviana Calle, @Diego Diaz' }, 9);
    var l = m.split('\n');
    assert.match(l[0], /^Buenos días, .* recorrido de verificación por los tramos correspondientes a zona 2: "Boquerón – San Cristóbal"\.$/);
    assert.match(l[1], /voluminosos y residuos ordinarios dispersos, además de presencia de habitante de calle, los cuales fueron reportados a los grupos correspondientes y se notificó al administrador por interno/);
    assert.equal(l[2], 'Queda pendiente un punto frente a la carrera 64.');
    assert.equal(l[3], '@Viviana Calle @Diego Diaz');
});

test('tramos: sin novedades, solo habitante de calle y seguimiento', () => {
    var sin = mensajeTramo({ tramo: 'la pista de patinaje', hallazgos: ['sin'] }, 20);
    assert.match(sin, /^Buenas noches, .* recorrido previo por la pista de patinaje\.\nEl sector se encuentra en buen estado de limpieza/);
    var hab = mensajeTramo({ tramo: 'x', hallazgos: ['habitante'] }, 10);
    assert.match(hab, /presencia de habitante de calle en el sector, lo cual fue dirigido a los grupos/);
    var seg = mensajeTramo({ tramo: 'x', tipo: 'seguimiento', hallazgos: ['sin'] }, 10);
    assert.match(seg, /recorrido de seguimiento .*\nSe verifica que los puntos reportados fueron atendidos/);
    // Claves desconocidas no rompen el mensaje
    assert.doesNotThrow(function () { mensajeTramo({ hallazgos: ['otra'] }, 10); });
});

test('tramos: cruces que se leen del texto', () => {
    assert.deepEqual(crucesDelTexto('carrera 65 con calle 55-50 y calle 50 entre carreras 65 y 63A'), [
        { forma: 'punto', dirs: ['Carrera 65 con Calle 55'] },
        { forma: 'linea', dirs: ['Calle 50 con Carrera 65', 'Calle 50 con Carrera 63A'] }
    ]);
    assert.deepEqual(crucesDelTexto('Carrera 117H, Calles 64, 63 y 62D'), [
        { forma: 'linea', dirs: ['Carrera 117H con Calle 64', 'Carrera 117H con Calle 63', 'Carrera 117H con Calle 62D'] }
    ]);
    assert.deepEqual(crucesDelTexto('calle 44 (San Juan) entre carreras 70 y 80'), [{ forma: 'linea', dirs: ['Calle 44 con Carrera 70', 'Calle 44 con Carrera 80'] }]);
    assert.deepEqual(crucesDelTexto('calle 50 desde carrera 65 hasta la carrera 70'), [{ forma: 'linea', dirs: ['Calle 50 con Carrera 65', 'Calle 50 con Carrera 70'] }]);
    assert.deepEqual(crucesDelTexto('cl 10 sur x cr 43 a'), [{ forma: 'punto', dirs: ['Calle 10 Sur con Carrera 43A'] }]);
    // «a la» no es la letra de la vía
    assert.deepEqual(crucesDelTexto('carrera 65 a la calle 50'), []);
    // Sin «entre», «con» ni lista de cruces: no se inventa nada (se busca el sitio por nombre)
    assert.deepEqual(crucesDelTexto('perímetro del estadio (carrera 70, calle 48, carrera 74 y calle 50)'), []);
    assert.deepEqual(crucesDelTexto('alrededores de La Macarena'), []);
});

test('tramos: nombre del sitio para buscarlo', () => {
    assert.equal(lugarDelTexto('revisar los alrededores de La Macarena'), 'La Macarena');
    assert.equal(lugarDelTexto('revisar el estadio'), 'estadio');
    assert.equal(lugarDelTexto('la pista de patinaje del estadio, unidad deportiva'), 'pista de patinaje del estadio');
    assert.equal(lugarDelTexto('"Parque Juanes de la Paz"'), 'Parque Juanes de la Paz');
});

test('tramos: dibujo limpio, vacío y su centro', () => {
    assert.equal(geoLimpia(null), null);
    assert.equal(geoLimpia({ puntos: [], lineas: [[[6.2, -75.5]]], areas: [] }), null);   // una línea de un punto no sirve
    var g = geoLimpia({ puntos: [[6.25, -75.57], ['x', 1], [99, 1]], lineas: [[[6.2, -75.5], [6.3, -75.6]]], areas: [[[1, 1], [2, 2]]], auto: true });
    assert.deepEqual(g, { puntos: [[6.25, -75.57]], lineas: [[[6.2, -75.5], [6.3, -75.6]]], areas: [], auto: true });
    assert.equal(geoVacia(g), false);
    assert.equal(geoVacia(null), true);
    var c = centroGeo(g);
    assert.ok(Math.abs(c[0] - 6.25) < 1e-9 && Math.abs(c[1] + 75.556666) < 1e-5);
    assert.equal(centroGeo(null), null);
});

test('tramos: fila de la base de ida y vuelta (la página no manda el dibujo)', () => {
    var t = { id: 't:abc', fecha: '2026-11-28', zona: 'Zona 4', tramo: ' calle 50   entre carreras 65 y 63A ', tipo: 'evento', estado: 'revisado',
        hallazgos: ['rcd', 'nada'], companero: 'Cesar', menciones: '@Viviana', admin: 1, nota: 'n', mensaje: 'm', geo: { puntos: [[6.2, -75.5]] }, hora: 1764350000000 };
    var f = aFilaTramo(t);
    assert.equal(f.tramo, 'calle 50 entre carreras 65 y 63A');
    assert.deepEqual(f.hallazgos, ['rcd']);
    assert.equal(f.admin, true);
    assert.equal('geo' in f, false);
    assert.equal(f.actualizado, new Date(1764350000000).toISOString());
    var de = deFilaTramo(Object.assign({}, f, { geo: { lineas: [[[6.2, -75.5], [6.21, -75.51]]] } }));
    assert.equal(de.hora, 1764350000000);
    assert.equal(de.tipo, 'evento');
    assert.equal(de.geo.lineas.length, 1);
    assert.equal(normalTramo({ tipo: 'otro', estado: 'x', fecha: '28/11/2026' }).tipo, 'previo');
    assert.equal(normalTramo({ estado: 'x' }).estado, 'pendiente');
    assert.equal(normalTramo({ fecha: '28/11/2026' }).fecha, '');
});

test('tramos: mezcla base y equipo, orden y contadores', () => {
    var base = {
        a: { id: 'a', fecha: '2026-11-27', tramo: 'A', estado: 'pendiente', geo: { puntos: [[6.2, -75.5]] }, hora: 100 },
        b: { id: 'b', fecha: '2026-11-28', tramo: 'B', estado: 'revisado', hora: 100 },
        c: { id: 'c', fecha: '2026-11-28', tramo: 'C', estado: 'pendiente', hora: 300 },
        d: { id: 'd', fecha: '2026-11-28', tramo: 'D', estado: 'pendiente', quitado: true, hora: 100 }
    };
    var locales = {
        a: { id: 'a', fecha: '2026-11-27', tramo: 'A editado', estado: 'pendiente', hora: 200 },   // más nuevo: manda, con el dibujo de la base
        c: { id: 'c', tramo: 'C viejo', hora: 200 },                                               // más viejo: manda la base
        e: { id: 'e', fecha: '2026-11-28', tramo: 'E nuevo', estado: 'pendiente', hora: 400 }
    };
    var l = mezclarTramos(base, locales);
    assert.deepEqual(l.map(function (t) { return t.id; }), ['e', 'c', 'a', 'b']);
    var a = l.find(function (t) { return t.id === 'a'; });
    assert.equal(a.tramo, 'A editado');
    assert.equal(a.pendienteSubir, true);
    assert.deepEqual(a.geo, { puntos: [[6.2, -75.5]], lineas: [], areas: [] });
    assert.equal(l.find(function (t) { return t.id === 'c'; }).tramo, 'C');
    assert.deepEqual(cuentaTramos(l, '2026-11-28'), { total: 4, pendientes: 3, revisadosHoy: 1, sinUbicar: 2 });
});

test('tramos: se quitan los cruces que caen lejos del resto (el mismo cruce en Bello o Itagüí)', () => {
    // Datos reales de los cruces guardados: «carrera 64B, calles 44 y 47» → el 47 cae en Bello
    var med = function (p) { return p[0] > 6.19 && p[0] < 6.31 && p[1] > -75.63 && p[1] < -75.54; };
    var r = quitarLejanos([
        { p: [6.24830, -75.58253], dir: 'Carrera 64B con Calle 44', grupo: 0 },
        { p: [6.34113, -75.51677], dir: 'Carrera 64B con Calle 47', grupo: 0 }
    ], 3000, med);
    assert.deepEqual(r.puntos.map(function (x) { return x.dir; }), ['Carrera 64B con Calle 44']);
    assert.deepEqual(r.quitados, ['Carrera 64B con Calle 47']);
    // El tramo de Suramericana: los tres quedan (están a pocos cientos de metros)
    var sura = quitarLejanos([
        { p: [6.25868, -75.58022], dir: 'a', grupo: 0 }, { p: [6.25614, -75.58098], dir: 'b', grupo: 1 }, { p: [6.25405, -75.57813], dir: 'c', grupo: 1 }
    ], 3000, med);
    assert.equal(sura.puntos.length, 3);
    assert.deepEqual(sura.quitados, []);
    // Sin la zona de los lotes: gana el grupo con más puntos cercanos
    var tres = quitarLejanos([{ p: [6.25, -75.58], dir: 'x' }, { p: [6.251, -75.581], dir: 'y' }, { p: [6.18, -75.66], dir: 'z' }]);
    assert.deepEqual(tres.quitados, ['z']);
    assert.deepEqual(quitarLejanos([], 3000).puntos, []);
});

test('tramos: sin nada marcado el mensaje no dice «sin novedades»', () => {
    var m = mensajeTramo({ zona: '4', tramo: 'x', hallazgos: [] }, 15);
    assert.equal(m.split('\n').length, 1);
    assert.doesNotMatch(m, /novedades|evidencian/);
});

test('tramos: las esquinas de la zona se ordenan para que el borde no se cruce', () => {
    // Tocadas en desorden (como el dibujo del estadio): arriba-izq, abajo-der, arriba-der, abajo-izq
    var desorden = [[6.260, -75.592], [6.253, -75.585], [6.259, -75.585], [6.254, -75.592]];
    var o = ordenarEsquinas(desorden);
    assert.equal(o.length, 4);
    // Cada lado une esquinas vecinas: ningún lado es una diagonal (las diagonales miden más que los lados)
    var d = function (a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    var lados = o.map(function (p, i) { return d(p, o[(i + 1) % 4]); });
    assert.ok(Math.max.apply(null, lados) < d([6.260, -75.592], [6.253, -75.585]) - 1e-9);
    assert.deepEqual(desorden[0], [6.260, -75.592]);   // la original no cambia
    assert.deepEqual(ordenarEsquinas([[1, 1], [2, 2], [3, 1]]), [[1, 1], [2, 2], [3, 1]]);   // un triángulo nunca se cruza
});
