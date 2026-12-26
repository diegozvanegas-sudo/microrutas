// Pruebas de lo que se lee a mano o de WhatsApp: coordenadas, mensajes de las cuadrillas, recorrido y textos.
// Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { parsearMensaje, separarDias, limpiarOcr, esEspartillo } from '../src/subsanaciones/mensaje.js';
import { recorridoCorto } from '../src/subsanaciones/recorrido.js';
import { textoDia, textoResumen, textoNovedadesDia } from '../src/subsanaciones/whatsapp.js';
import { fijarItems, calcularEstado, limpiarObs } from '../src/subsanaciones/estado.js';
import { claveFecha, aInput, aTexto, metros } from '../src/subsanaciones/util.js';
import { leerPqr, armarRespuestas, hablaDeCobro, fechaLarga, temasDeQueja } from '../src/pqr/plantillas.js';

// coordenadas.js es un script de la página: deja leerCoordenadas en window
globalThis.window = globalThis;
createRequire(import.meta.url)('../public/js/coordenadas.js');
createRequire(import.meta.url)('../public/js/camara_marca.js');
createRequire(import.meta.url)('../public/js/direcciones.js');
const leer = (t) => window.leerCoordenadas(t);
const cerca = (c, lat, lng) => { assert.ok(c, 'no leyó coordenadas'); assert.ok(Math.abs(c.lat - lat) < 1e-4 && Math.abs(c.lng - lng) < 1e-4, JSON.stringify(c)); };

test('coordenadas: formatos que se escriben o copian', () => {
    cerca(leer('6.2751N 75.5737W'), 6.2751, -75.5737);
    cerca(leer('6.2751, -75.5737'), 6.2751, -75.5737);
    cerca(leer('6,2751 -75,5737'), 6.2751, -75.5737);
    cerca(leer('6°16\'30.4"N 75°34\'25.3"W'), 6.27511, -75.57369);
    cerca(leer('https://maps.google.com/?q=6.2751,-75.5737'), 6.2751, -75.5737);
    // Sin signo, una longitud de 60 a 85 es oeste (Colombia)
    cerca(leer('6.2751 75.5737'), 6.2751, -75.5737);
});

test('coordenadas: corrige un dígito de más y lat/lng invertidas', () => {
    const c = leer('76.19650, -75.58450');
    cerca(c, 6.1965, -75.5845);
    assert.match(c.corregida, /dígito/);
    const inv = leer('-75.5845, 6.1965');
    cerca(inv, 6.1965, -75.5845);
    assert.match(inv.corregida, /invertidas/);
    assert.equal(leer('6.2751, -75.5737').corregida, undefined);
});

test('coordenadas: no confunde lotes, horas ni texto suelto', () => {
    assert.equal(leer('532'), null);
    assert.equal(leer('532, 371'), null);
    assert.equal(leer('Lote 400 a las 10:30'), null);
    assert.equal(leer(''), null);
});

test('coordenadas de foto: texto de la marca de agua leído con OCR', () => {
    const foto = window.coordenadasDeFoto;
    // Marca de agua del lote 287 (Timestamp Camera): fecha arriba, coordenadas abajo
    let c = foto('24 oct 2026 9:58:51 a.m.\n6°17\'38.65722"N 75°34\'37.8"W');
    cerca(c, 6.294071, -75.577167);
    assert.equal(c.texto, '6°17\'38.65722"N 75°34\'37.8"W');
    // El lector confunde ° con o, las comillas dobles con dos sencillas y el punto con coma
    c = foto('6o17\'38,65722\'\'N 75°34\'37.8\'\'W');
    cerca(c, 6.294071, -75.577167);
    assert.equal(c.texto, '6°17\'38.65722"N 75°34\'37.8"W');
    // El punto de los segundos se pierde (37.8 -> "37 8"): no se pueden perder los segundos (serían ~1 km)
    c = foto('6°17\'38.65722"N 75°34\'37 8"W');
    cerca(c, 6.294071, -75.577167);
    assert.equal(c.texto, '6°17\'38.65722"N 75°34\'37.8"W');
    // Latitud y longitud en líneas distintas
    cerca(foto('Medellín\n6°17\'38.6"N\n75°34\'37.8"W'), 6.294056, -75.577167);
    // Decimales (GPS Map Camera)
    c = foto('Lat 6.275100° Long -75.573700°\n24/10/2026 10:15 AM');
    cerca(c, 6.2751, -75.5737);
    assert.equal(c.texto, 'Lat 6.275100° Long -75.573700°');
    assert.equal(c.completa, true);
    assert.equal(foto('24 oct 2026 9:58:51 a.m.'), null);
    // Segundos con comilla sencilla: se arreglan
    c = foto('6°17\'38.65722\'N 75°34\'37.8"W');
    cerca(c, 6.294071, -75.577167);
    assert.equal(c.completa, true);
    // Se perdieron los segundos de la longitud: se lee, pero no está completa (no se debe usar sin revisar)
    c = foto('6°17\'38.65722"N 75°34\'37 81.');
    assert.equal(c.completa, false);
});

const LOTES = { Z2CC0339: { lote: '339', cuad: '4' }, Z2CC0500: { lote: 'NA', cuad: '4' } };

test('mensaje: lotes ejecutados con fecha y cuadrilla', () => {
    const p = parsearMensaje('Lotes ejecutados el 14-10-2026 por la cuadrilla #2\n532\n371', LOTES);
    assert.equal(p.fecha, '2026-10-14');
    assert.equal(p.cuad, '2');
    assert.deepEqual(p.lotes, ['532', '371']);
    assert.equal(p.tipo, 'hecho');
});

test('mensaje: inicio de labores y código de microrruta', () => {
    const p = parsearMensaje('Buenos días Cuadrilla #4 inicia labores Lote de inicio Z2cc0339', LOTES);
    assert.deepEqual(p.lotes, ['339']);
    assert.equal(p.tipo, 'curso');
    // Microrruta sin número de lote: queda el código
    assert.deepEqual(parsearMensaje('Z2CC0500', LOTES).lotes, ['Z2CC0500']);
});

test('mensaje: "Cuadrilla: 4", "C4" y "Z1cc0062 (68)"', () => {
    const p = parsearMensaje('REPORTE MICRORRUTAS EJECUTADAS CW394406\nFecha: 29-10-2026\n\nCuadrilla: 4\n\nMicrorrutas ejecutadas:\n\nZ2cc0339 (339)\nZ1cc0062 (68)\n', LOTES);
    assert.equal(p.fecha, '2026-10-29');
    assert.equal(p.cuad, '4');
    assert.deepEqual(p.lotes, ['339', '68']);
    assert.equal(p.tipo, 'hecho');
    const c = parsearMensaje('C4 ejecutados\n532\n371', LOTES);
    assert.equal(c.cuad, '4');
    assert.deepEqual(c.lotes, ['532', '371']);
});

test('mensaje: reporte de espartillos con dos cuadrillas', () => {
    const t = 'REPORTE MICRORRUTAS EJECUTADAS CW394406\nFecha: 06/12/2026/\nCuadrilla: SIF\n\nEspartillo \n\nCuadrilla 2\n05_17_ES_0121\n\nCuadrilla 4\n04_05_ES_0177\n04_05_ES_0123\n04_01_ES_0186\n03_06_ES_0181';
    const p = parsearMensaje(t, LOTES);
    assert.equal(p.fecha, '2026-12-06');
    assert.equal(p.cuad, '', 'con dos cuadrillas no se fija una sola');
    assert.deepEqual(p.cuads, ['2', '4']);
    assert.deepEqual(p.lotes, ['05_17_ES_0121', '04_05_ES_0177', '04_05_ES_0123', '04_01_ES_0186', '03_06_ES_0181']);
    assert.equal(p.porCuad['05_17_ES_0121'], '2');
    assert.equal(p.porCuad['03_06_ES_0181'], '4');
    assert.equal(p.tipo, 'hecho');
    assert.ok(esEspartillo('04_05_ES_0177') && !esEspartillo('532') && !esEspartillo('Z2CC0339'));
});

test('mensaje: espartillo con espacios, una sola cuadrilla y mezclado con lotes', () => {
    const p = parsearMensaje('Cuadrilla 3\n04 05 es 0177\n532\nZ2cc0339 (339)', LOTES);
    assert.equal(p.cuad, '3');
    assert.deepEqual(p.lotes, ['04_05_ES_0177', '532', '339']);
    assert.deepEqual(p.cuads, []);
    assert.deepEqual(p.porCuad, {});
    // Corregimientos: el barrio trae letra
    assert.deepEqual(parsearMensaje('60_e1_ES_0163\n80_C2_ES_0087', LOTES).lotes, ['60_E1_ES_0163', '80_C2_ES_0087']);
    assert.ok(esEspartillo('60_E1_ES_0163'));
});

test('mensaje: varias cuadrillas con lotes de microrruta', () => {
    const p = parsearMensaje('Ejecutados 05-12-2026\nC2\n532\n371\nC4\nZ2cc0339 (339)', LOTES);
    assert.deepEqual(p.lotes, ['532', '371', '339']);
    assert.deepEqual(p.porCuad, { 532: '2', 371: '2', 339: '4' });
});

test('mensaje: terminó uno y pasó al otro', () => {
    const p = parsearMensaje('Terminó el lote 532, pasamos al 371', LOTES);
    assert.deepEqual(p.lotes, ['532', '371']);
    assert.deepEqual(p.enCurso, ['371']);
    assert.equal(p.tipo, 'mixto');
});

test('mensaje: la lista que arma el mapa (lotes separados por coma o renglón)', () => {
    assert.deepEqual(parsearMensaje('400,532,Z2CC0339', LOTES).lotes, ['400', '532', '339']);
    assert.deepEqual(parsearMensaje('400\n0532', LOTES).lotes, ['400', '532']);
});

test('recorrido: visita los lotes en línea sin devolverse', () => {
    const P = { a: [6.20, -75.60], b: [6.21, -75.60], c: [6.22, -75.60], d: [6.23, -75.60] };
    const dist = (x, y) => metros(typeof x === 'string' ? P[x] : x, typeof y === 'string' ? P[y] : y);
    const orden = recorridoCorto([{ id: 'c' }, { id: 'a' }, { id: 'd' }, { id: 'b' }], [6.195, -75.60], dist).map((p) => p.id);
    assert.deepEqual(orden, ['a', 'b', 'c', 'd']);
});

// El 2-opt de antes (copiaba y medía la ruta entera por cada prueba): el rápido debe dar exactamente el mismo orden
function recorridoAntes(ps, desde, distLotes) {
    if (ps.length < 2) return ps;
    var D = {}, U = {};
    ps.forEach(function (a) {
        D[a.id] = {};
        ps.forEach(function (b) { D[a.id][b.id] = a === b ? 0 : (D[b.id] && D[b.id][a.id] != null ? D[b.id][a.id] : distLotes(a.id, b.id)); });
        if (desde) U[a.id] = distLotes(desde, a.id);
    });
    var d = function (a, b) { return a ? D[a.id][b.id] : desde ? U[b.id] : 0; };
    var largo = function (o) { var t = 0, a = null; o.forEach(function (p) { t += d(a, p); a = p; }); return t; };
    var mejor = null;
    (desde ? [null] : ps).forEach(function (ini) {
        var resto = ps.slice(), orden = [], actual = null;
        if (ini) { orden.push(resto.splice(resto.indexOf(ini), 1)[0]); actual = ini; }
        while (resto.length) {
            var k = 0;
            resto.forEach(function (p, i) { if (d(actual, p) < d(actual, resto[k])) k = i; });
            actual = resto[k];
            orden.push(resto.splice(k, 1)[0]);
        }
        if (!mejor || largo(orden) < largo(mejor)) mejor = orden;
    });
    for (var mejoro = true; mejoro;) {
        mejoro = false;
        for (var i = 0; i < mejor.length - 1; i++) for (var k = i + 1; k < mejor.length; k++) {
            var prueba = mejor.slice(0, i).concat(mejor.slice(i, k + 1).reverse(), mejor.slice(k + 1));
            if (largo(prueba) < largo(mejor) - 1) { mejor = prueba; mejoro = true; }
        }
    }
    return mejor;
}

test('recorrido: el 2-opt rápido da el mismo orden que el de antes (con y sin ubicación)', () => {
    let semilla = 7;
    const azar = () => { semilla = (semilla * 16807) % 2147483647; return semilla / 2147483647; };
    for (let j = 0; j < 60; j++) {
        const n = 2 + (j * 7) % 70, P = {};
        const ps = Array.from({ length: n }, (_, i) => { P['l' + i] = [6.15 + azar() * 0.2, -75.65 + azar() * 0.15]; return { id: 'l' + i }; });
        const dist = (x, y) => metros(typeof x === 'string' ? P[x] : x, typeof y === 'string' ? P[y] : y);
        const desde = j % 2 ? [6.2 + azar() * 0.1, -75.62 + azar() * 0.1] : null;
        assert.deepEqual(recorridoCorto(ps, desde, dist).map((p) => p.id), recorridoAntes(ps, desde, dist).map((p) => p.id), 'juego ' + j);
    }
});

test('fechas: formatos del Excel y del formulario', () => {
    assert.equal(claveFecha('18/10/2026'), '20261018');
    assert.equal(claveFecha('18-10-26'), '20261018');
    assert.equal(claveFecha('2026-10-18 08:00'), '20261018');
    assert.equal(aInput('8/3/2026'), '2026-03-08');
    assert.equal(aTexto('2026-03-08'), '08/03/2026');
});

test('estado de la visita', () => {
    fijarItems(['CORTE', 'LIMPIEZA'], ['PMT']);
    assert.equal(calcularEstado({ CORTE: 'NO', LIMPIEZA: 'SI' }, ''), 'PENDIENTE');
    assert.equal(calcularEstado({ CORTE: 'SI', LIMPIEZA: 'SI' }, 'PENDIENTE'), 'SUBSANADO');
    assert.equal(calcularEstado({ CORTE: 'SI', LIMPIEZA: 'SI' }, ''), 'SIN NOVEDAD');
    assert.equal(calcularEstado({ CORTE: 'N/A', LIMPIEZA: 'N/A', 'OBSERVACIONES NOVEDADES': 'LOTE CERRADO' }, ''), 'CERRADO');
    assert.equal(limpiarObs('PENDIENTE POR SUBSANAR - falta recoger'), 'falta recoger');
});

test('WhatsApp: resumen del día por cuadrilla', () => {
    fijarItems(['CORTE', 'LIMPIEZA'], ['PMT']);
    const t = textoDia([
        { ID: 'SUB-1', CUADRILLA: '2', MICRORRUTA: 'Z2CC0202', LOTE: '400', ESTADO: 'SIN NOVEDAD', CORTE: 'SI', LIMPIEZA: 'SI' },
        { ID: 'SUB-2', CUADRILLA: '2', MICRORRUTA: 'Z2CC0100', LOTE: '532', ESTADO: 'PENDIENTE', CORTE: 'NO', LIMPIEZA: 'NO' },
        { ID: 'OPE-1', CUADRILLA: '4', MICRORRUTA: 'Z2CC0339', LOTE: '339', ESTADO: 'PENDIENTE', PMT: 'NO' },
        { ID: 'SUB-3', CUADRILLA: '10', MICRORRUTA: 'Z3CC0001', LOTE: '7', ESTADO: 'CERRADO' }
    ], '22/10/2026');
    assert.match(t, /^Resumen de visitas 22\/10\/2026\n3 lotes revisados · 1 con novedad/);
    assert.match(t, /Cuadrilla 2: 2 lotes revisados · 1 con novedad\n✓ Z2CC0202 lote 400\n⚠ Z2CC0100 lote 532: 2 ítems en NO/);
    assert.match(t, /Cuadrilla 4: 0 lotes revisados · 1 visita en operación\n🦺 Z2CC0339 lote 339: 1 novedad en operación/);
    // Sin FECHA DE REGISTRO quedan en el orden en que llegan
    assert.ok(t.indexOf('Cuadrilla 4') < t.indexOf('Cuadrilla 10'));
    assert.match(t, /🔒 Z3CC0001 lote 7: cerrado/);
});

test('WhatsApp: resúmenes del día por hora de registro, primero lo más temprano', () => {
    fijarItems(['CORTE', 'LIMPIEZA'], ['PMT']);
    const visitas = [
        { ID: 'SUB-1', CUADRILLA: '2', MICRORRUTA: 'Z2CC0202', LOTE: '400', ESTADO: 'PENDIENTE', CORTE: 'NO', 'FECHA DE REGISTRO': '28/10/2026 15:10:00' },
        { ID: 'SUB-2', CUADRILLA: '4', MICRORRUTA: 'Z1CC0052', LOTE: '58', ESTADO: 'PENDIENTE', CORTE: 'NO', 'FECHA DE REGISTRO': '28/10/2026 8:05:00' },
        { ID: 'SUB-3', CUADRILLA: '2', MICRORRUTA: 'Z2CC0100', LOTE: '532', ESTADO: 'PENDIENTE', LIMPIEZA: 'NO', 'FECHA DE REGISTRO': '28/10/2026 9:40:00' },
        { ID: 'SUB-4', CUADRILLA: '4', MICRORRUTA: 'Z1CC0001', LOTE: '3', ESTADO: 'PENDIENTE', CORTE: 'NO', 'FECHA DE REGISTRO': '28/10/2026 11:20:00' },
    ];
    const n = textoNovedadesDia(visitas, '28/10/2026', {});
    // La cuadrilla 4 empezó primero (8:05); dentro de cada una, los lotes en el orden en que se revisaron
    const pos = (x) => n.indexOf(x);
    assert.ok(pos('Cuadrilla: 4') < pos('Cuadrilla: 2'));
    assert.ok(pos('Z1CC0052') < pos('Z1CC0001') && pos('Z1CC0001') < pos('Cuadrilla: 2'));
    assert.ok(pos('Z2CC0100') < pos('Z2CC0202'));
    const d = textoDia(visitas, '28/10/2026');
    assert.ok(d.indexOf('Cuadrilla 4') < d.indexOf('Cuadrilla 2') && d.indexOf('Z2CC0100') < d.indexOf('Z2CC0202'));
});

test('WhatsApp: resumen de pendientes agrupa por tipo y cuadrilla', () => {
    fijarItems(['CORTE'], ['PMT']);
    const t = textoResumen([{ ID: 'SUB-1', CUADRILLA: '4', MICRORRUTA: 'Z1CC0096', LOTE: '106', CORTE: 'NO', 'OBSERVACIONES NOVEDADES': 'LOTE NO REALIZADO' }]);
    assert.equal(t, 'Novedades posoperación cuadrilla 4\n\nZ1CC0096 lote 106\n\n* No realizado');
});

test('ZIP a PDF: qué archivos son fotos y en qué orden van', async () => {
    const { esImagen, ordenNatural } = await import('../src/subsanaciones/zippdf.js');
    assert.ok(esImagen('fotos/foto1.JPG'));
    assert.ok(esImagen('a.webp'));
    assert.ok(!esImagen('__MACOSX/fotos/._foto1.jpg'));
    assert.ok(!esImagen('fotos/.oculta.png'));
    assert.ok(!esImagen('notas.txt'));
    assert.deepEqual(['foto10.jpg', 'foto2.jpg', 'Foto1.jpg'].sort(ordenNatural), ['Foto1.jpg', 'foto2.jpg', 'foto10.jpg']);
});

test('foto con marca de agua: fecha y coordenadas en cada formato, y el mapa las vuelve a leer', () => {
    const f = window.marcaFormatos, d = new Date(2026, 9, 24, 14, 29, 5);
    assert.equal(f.fecha(d, 'corta'), '24 oct 2026 14:29:05');
    assert.equal(f.fecha(d, 'numeros'), '24/10/2026 14:29:05');
    assert.equal(f.fecha(d, 'ampm'), '24/10/2026 2:29:05 p. m.');
    assert.equal(f.fecha(d, 'iso'), '2026-10-24 14:29:05');
    assert.equal(f.coords(6.280683, -75.546571, 'hemisferio'), '6.28068N 75.54657W');
    assert.equal(f.coords(6.280683, -75.546571, 'decimal'), '6.280683, -75.546571');
    assert.equal(f.coords(6.280683, -75.546571, 'gms'), `6°16'50.5"N 75°32'47.7"W`);
    for (const k of ['hemisferio', 'decimal', 'gms']) cerca(leer(f.coords(6.280683, -75.546571, k)), 6.280683, -75.546571);
    // Los segundos no se redondean a 60: 6°16'59.99" -> 6°17'0.0"
    assert.equal(f.coords(6 + 17 / 60 - 0.00001 / 3600, -75.5, 'gms'), `6°17'0.0"N 75°30'0.0"W`);
});

test('direcciones: formatos de PQR y escritos a mano', () => {
    const d = (t) => { const r = window.leerDireccion(t); return r && (r.texto || r); };
    assert.equal(d('CR 38 # 91 83 MANRIQUE CENTRAL No.2'), 'Carrera 38 # 91-83');
    assert.equal(d('carrera 38  91 83'), 'Carrera 38 # 91-83');
    assert.equal(d('Cra. 38 #91-83'), 'Carrera 38 # 91-83');
    assert.equal(d('cl 97 73 20'), 'Calle 97 # 73-20');
    assert.equal(d('Calle 10 sur 43A-20'), 'Calle 10 Sur # 43A-20');
    assert.equal(d('CALLE 77 CC 65 A 30'), 'Calle 77CC # 65A-30');
    assert.equal(d('Calle 59A con carrera 64D'), 'Calle 59A # 64D');
    assert.equal(d('Cll 44C No. 90A - 12'), 'Calle 44C # 90A-12');
    assert.deepEqual(window.leerDireccion('calle 10'), { incompleta: true });
    // Lotes, microrrutas y coordenadas no son direcciones
    assert.equal(window.leerDireccion('532'), null);
    assert.equal(window.leerDireccion('Z7R191B'), null);
    assert.equal(window.leerDireccion('6.2751N 75.5737W'), null);
});

test('mensaje: lotes sin fotos por orden público', () => {
    const p = parsearMensaje('Cuadrilla: 4\n\nMicrorrutas ejecutadas:\n\nZ1cc0072 (78)\nZ1cc0073 (79)\nZ1cc0074 (80) sin fotos por orden público\nZ1cc0084 (93) sin fotos por orden publico\nZ1cc0133 (1141)', {});
    // "Z1cc0074 (80)" es un solo lote: sin la microrruta en la programación queda el número entre paréntesis
    assert.deepEqual(p.lotes, ['78', '79', '80', '93', '1141']);
    assert.deepEqual(p.sinFotos, { '80': 'Orden público', '93': 'Orden público' });
    assert.deepEqual(parsearMensaje('532 no se pudo tomar fotos\n371', {}).sinFotos, { '532': 'Sin fotos' });
    assert.deepEqual(parsearMensaje('532\n371', {}).sinFotos, {});
});

test('mensaje: las horas de WhatsApp no son lotes', () => {
    const p = parsearMensaje('[16:37, 1/12/2026] Jose Daniel R C2: Lotes ejecutados\nZ2cc0339 (339)\n532\nEnviado 4:35 p. m.', LOTES);
    assert.equal(p.fecha, '2026-12-01');
    assert.equal(p.cuad, '2');
    assert.deepEqual(p.lotes, ['339', '532']);
});

test('mensaje: «en ejecución» al final del renglón es solo de ese lote', () => {
    const p = parsearMensaje('Jueves 03/12/2026 (enviado 17:22)\nZ2CC0103 (292)\nZ2CC0104 (293)\nZ2CC0106 (295) – en ejecución', {});
    assert.deepEqual(p.lotes, ['292', '293', '295']);
    assert.deepEqual(p.enCurso, ['295']);
    assert.equal(p.tipo, 'mixto');
    assert.deepEqual(parsearMensaje('Z2CC0278 (498) - iniciado\n532', {}).enCurso, ['498']);
    // Lo de siempre no cambia: "inicia labores Lote de inicio X" y "terminó uno, pasamos al otro"
    assert.equal(parsearMensaje('Cuadrilla #4 inicia labores Lote de inicio 339', {}).tipo, 'curso');
    assert.deepEqual(parsearMensaje('Terminó el lote 532, pasamos al 371', {}).enCurso, ['371']);
});

test('mensaje: varios días en un solo texto', () => {
    const t = 'Reportes de la cuadrilla #2\n\nMiércoles 02/12/2026 (enviado 16:47)\nZ2CC0249 (469)\n\nMartes 01/12/2026 (enviado 16:37)\nZ2CC0100 (297)\n\nMartes 01/12/2026\n532';
    const d = separarDias(t);
    assert.deepEqual(d.map((x) => x.fecha), ['2026-12-01', '2026-12-02']);
    // Lo de antes de la primera fecha (la cuadrilla) va con el primer bloque del texto; la misma fecha se junta
    assert.deepEqual(parsearMensaje(d[1].texto, {}).lotes, ['469']);
    assert.equal(parsearMensaje(d[1].texto, {}).cuad, '2');
    assert.deepEqual(parsearMensaje(d[0].texto, {}).lotes, ['297', '532']);
    assert.equal(parsearMensaje(d[0].texto, {}).fecha, '2026-12-01');
    // Una sola fecha o ninguna: un solo bloque con el texto tal cual
    assert.deepEqual(separarDias('Lotes del 14-10-2026\n532'), [{ fecha: '2026-10-14', texto: 'Lotes del 14-10-2026\n532' }]);
    assert.deepEqual(separarDias('532\n371'), [{ fecha: '', texto: '532\n371' }]);
    // La hora no abre un bloque ni se confunde con fecha
    assert.equal(separarDias('01/12/2026 16:37\n532\n01/12/2026 17:02\n371').length, 1);
});

test('mensaje: lo que el lector de imágenes confunde en los códigos', () => {
    assert.equal(limpiarOcr('ZZCCO1O0 (297)'), 'ZZCCO1O0 (297)');   // sin dígito de zona no es un código
    assert.equal(limpiarOcr('Z2CCO1O0 (297)\nZlCC0042\nz2 cc 0249\n22CC0083'), 'Z2CC0100 (297)\nZ1CC0042\nZ2CC0249\nZ2CC0083');
    assert.equal(limpiarOcr('Lote 532 y 371'), 'Lote 532 y 371');
});

test('PQR: datos de la queja como vienen del sistema', () => {
    const p = leerPqr('441181\n2026-10-21\nNOMBRE APELLIDO\n3000000000\nCR 38 # 91 83 MANRIQUE CENTRAL No.2\nSOLICITO LA LIMPIEZA DEL FRENTE DE MI CASA, A MI ME COBRAN\nPOR LIMPIEZA EN LOS SERVICIOS PÚBLICOS');
    assert.equal(p.id, '441181');
    assert.equal(p.fecha, '2026-10-21');
    assert.equal(p.nombre, 'NOMBRE APELLIDO');
    assert.equal(p.telefono, '3000000000');
    assert.equal(p.direccion, 'CR 38 # 91 83');
    assert.equal(p.barrio, 'MANRIQUE CENTRAL No.2');
    assert.match(p.queja, /^SOLICITO LA LIMPIEZA/);
    assert.ok(hablaDeCobro(p.queja));
});

test('PQR: respuestas de cierre según la visita', () => {
    assert.equal(fechaLarga('2026-10-20'), '20 de octubre de 2026');
    const base = { id: '440774', direccion: 'CR 38 # 91 83', barrio: 'Manrique Central No.2', fechaCorte: '2026-10-20', fechaVisita: '2026-10-26', contacto: 'si', hora: 15 };
    const [completa, breve] = armarRespuestas({ ...base, resultado: 'ejecutado' });
    assert.match(completa.texto, /^Buenas tardes, favor dar cierre al ID 440774\./);
    assert.match(completa.texto, /corte de césped el 20 de octubre de 2026/);
    assert.match(completa.texto, /el 26 de octubre de 2026 se realizó visita de verificación en la dirección y se estableció contacto con el usuario/);
    assert.match(breve.texto, /ID 440774/);
    assert.doesNotMatch(completa.texto, /cobro/);
    assert.match(armarRespuestas({ ...base, resultado: 'ejecutado', cobro: true })[0].texto, /Respecto al cobro en la factura/);
    assert.match(armarRespuestas({ ...base, resultado: 'privado' })[0].texto, /antejardín o zona de propiedad privada/);
    assert.match(armarRespuestas({ ...base, resultado: 'pendiente', fechaProxima: '2026-11-05' })[0].texto, /programada para el 5 de noviembre de 2026/);
    assert.match(armarRespuestas({ ...base, resultado: 'subsanado', contacto: 'no' })[0].texto, /No fue posible establecer contacto/);
    // Sin fecha del corte queda marcado para llenarlo
    assert.match(armarRespuestas({ ...base, fechaCorte: '', resultado: 'ejecutado' })[0].texto, /\[fecha del corte\]/);
    // Casos que no son del servicio no prometen "siguientes rondas"; los demás sí
    assert.match(armarRespuestas({ ...base, resultado: 'bajo', fechaProxima: '2026-11-05' })[0].texto, /inferior a 10 cm[\s\S]*intervenida el 5 de noviembre de 2026[\s\S]*monitoreo permanente/);
    assert.match(armarRespuestas({ ...base, resultado: 'residuos' })[0].texto, /8 horas hábiles/);
    for (const r of ['ambiental', 'arbol', 'catastro', 'canabrava', 'noubicada', 'obraprivada', 'parcial'])
        assert.doesNotMatch(armarRespuestas({ ...base, resultado: r })[0].texto, /monitoreo permanente/, r);
    // Jardín con fecha del corte: el corte sí se hizo, se explicó el alcance y hay seguimiento; sin fecha, no
    assert.match(armarRespuestas({ ...base, resultado: 'jardin' })[0].texto, /no se realizan labores de ornato ni jardinería[\s\S]*monitoreo permanente/);
    assert.doesNotMatch(armarRespuestas({ ...base, fechaCorte: '', resultado: 'jardin' })[0].texto, /monitoreo permanente/);
    // Novedad atendida por la cuadrilla el mismo día de la visita
    assert.match(armarRespuestas({ ...base, resultado: 'residuos', cuadrilla: '11', fechaCorregido: '2026-10-26' })[0].texto,
        /supervisor de la cuadrilla 11 para su recolección, la cual se realizó el mismo día 26 de octubre de 2026/);
    // Sin visita: solo el corte y el monitoreo
    assert.doesNotMatch(armarRespuestas({ ...base, resultado: 'ejecutado', contacto: 'sinvisita' })[0].texto, /visita/);
    // Cierre parcial, varios ID y aviso de seguimiento sin cierre
    assert.match(armarRespuestas({ ...base, resultado: 'parcial' })[0].texto, /^Buenas tardes, favor dar cierre parcial al ID 440774\./);
    assert.match(armarRespuestas({ ...base, id: '436569 y 436025', resultado: 'danos' })[0].texto, /cierre a los ID 436569 y 436025/);
    assert.match(armarRespuestas({ ...base, id: '436569 y 436025', resultado: 'seguimientopqr', observacion: 'El usuario no ha enviado la documentación.' })[0].texto,
        /^Buenas tardes\.\n\nCon el fin de dar seguimiento[^\n]*las PQRS con ID 436569 y 436025, se informa que, a la fecha, el usuario no ha enviado/);
    assert.match(armarRespuestas({ ...base, resultado: 'ejecutado', barrido: true, mallas: true })[0].texto, /mallas de protección[\s\S]*barrido de calles/);
    // Un resultado desconocido responde como "ya estaba ejecutado"
    assert.equal(armarRespuestas({ ...base, resultado: 'otro' })[0].texto, armarRespuestas({ ...base, resultado: 'ejecutado' })[0].texto);
});

test('PQR: temas de la queja para buscar en el contrato y cláusulas citadas', () => {
    const temas = temasDeQueja('SOLICITO LA LIMPIEZA DEL FRENTE DE MI CASA, QUITAN LA HIERBA A LOS COSTADOS Y A MI ME DEJAN LA MALEZA').map((t) => t.id);
    assert.ok(temas.includes('frente') && temas.includes('altura'), temas.join());
    assert.deepEqual(temasDeQueja('dejaron las ramas y la basura del corte en el andén').map((t) => t.id).includes('residuos'), true);
    const [completa, breve] = armarRespuestas({ id: '1', resultado: 'privado', fechaVisita: '2026-10-26', contacto: 'si', hora: 9,
        clausulas: [{ k: 'areas:1', t: 'Texto de la cláusula.', ref: 'pág. 7 · §7' }] });
    assert.match(completa.texto, /especificaciones técnicas del contrato de corte de césped:\n• Texto de la cláusula\. \(pág\. 7 · §7\)/);
    assert.match(breve.texto, /conforme a las especificaciones técnicas del contrato/);
});

test('direcciones: se ubican con los cruces guardados en la app, sin Overpass', async () => {
    // data/rapido/cruces.js es un script de la página: deja crucesCalles en window
    const fs = await import('node:fs');
    new Function(fs.readFileSync(new URL('../public/data/rapido/cruces.js', import.meta.url), 'utf8').replace('var crucesCalles', 'window.crucesCalles'))();
    const fetchAntes = globalThis.fetch;
    globalThis.fetch = () => { throw new Error('no debe ir a Overpass'); };
    try {
        const caja = [6.1, -75.8, 6.5, -75.4];
        const r = await window.ubicarDireccion(window.leerDireccion('CR 38 # 91 38 MANRIQUE'), caja);
        assert.equal(r.aprox, 'aproximada');
        assert.ok(Math.abs(r.lat - 6.282) < 0.003 && Math.abs(r.lng + 75.548) < 0.003, JSON.stringify(r));
        const cruce = await window.ubicarDireccion(window.leerDireccion('Calle 91 con carrera 38'), caja);
        assert.equal(cruce && cruce.aprox, 'en el cruce');
    } finally {
        globalThis.fetch = fetchAntes;
    }
});

test('PQR: llamado de atención a la cuadrilla', async () => {
    const { textoLlamado } = await import('../src/pqr/llamados.js');
    const casos = [{ radicado: '441721', direccion: 'cr 85 cl 76AF-4', barrio: 'VILLA FLORA', hallazgo: 'residuos sin recoger' },
        { radicado: '441812', direccion: 'CL 79 A # 85 A - 86', barrio: 'ROBLEDO' }];
    const g = textoLlamado({ cuadrilla: '2', tipo: 'general', casos });
    assert.match(g, /^\*Cuadrilla 2 – Llamado de atención\*/);
    assert.match(g, /han llegado 2 quejas de la comunidad en Villa Flora y Robledo/);
    assert.match(g, /🌿 \*Residuos:\*/);
    assert.doesNotMatch(g, /441721/);
    const v = textoLlamado({ cuadrilla: '2', tipo: 'visita', puntos: ['vehiculos'], casos });
    assert.match(v, /• \*PQR 441721\* – cr 85 cl 76AF-4, Villa Flora: residuos sin recoger/);
    assert.match(v, /🚗/);
    assert.doesNotMatch(v, /🌿/);
});

test('PQR: plantilla aprobada por EMVARIAS, tal cual y con la fecha corta', async () => {
    const { fechaCorta } = await import('../src/pqr/plantillas.js');
    assert.equal(fechaCorta('2026-11-07'), '07/11/2026');
    // El caso real del 442188 (área fuera del catastro, SIF): igual al que se envió al grupo
    const r = armarRespuestas({ id: '442188', resultado: 'catastro', fechaVisita: '2026-11-07', hora: 14 });
    const o = r.find(x => x.oficial);
    assert.equal(o.texto, 'Buenas tardes, favor dar cierre al ID 442188.\n\nEl 07/11/2026 profesional del servicio visitó el sector referente a esta solicitud y evidenció que no hace parte de la base de datos actual de corte de césped aprobada por el Distrito de Medellín. Conforme con los lineamientos de la normatividad vigente, el solicitante debe establecer comunicación con la Secretaría de Infraestructura Física de la Alcaldía de Medellín para solicitar verificación del área y eventual entrega de forma oficial a EMVARIAS S.A. E.S.P. en el marco tarifario de la Prestación del Servicio Público de Aseo.');
    // Completa y breve siguen en su lugar
    assert.deepEqual(r.map(x => x.titulo), ['Completa', 'Breve', 'Plantilla aprobada EMVARIAS']);
    // Sin fecha de visita queda marcado para llenarlo; lo marcado aparte (cobro) se suma
    assert.match(armarRespuestas({ id: '1', resultado: 'ambiental', fechaVisita: '', cobro: true })[2].texto, /^.*\n\nEl \[fecha de la visita\] profesional[\s\S]*Medio Ambiente[\s\S]*Respecto al cobro/);
    // Residuos: la aprobada es solo cuando ya se recogieron; jardín, solo sin corte
    assert.equal(armarRespuestas({ id: '1', resultado: 'residuos' }).length, 2);
    assert.match(armarRespuestas({ id: '1', resultado: 'residuos', fechaVisita: '2026-11-07', fechaCorregido: '2026-11-07' })[2].texto, /se evidenció la recolección/);
    assert.equal(armarRespuestas({ id: '1', resultado: 'jardin', fechaCorte: '2026-11-01' }).length, 2);
    // Residuos que no son del servicio: con la dirección del PQR, no la del ejemplo
    const ajenos = armarRespuestas({ id: '1', resultado: 'residuosajenos', direccion: 'CL 44N 90A', barrio: 'El Danubio', fechaVisita: '2026-11-07' })[2].texto;
    assert.match(ajenos, /solicitados en CL 44N 90A, El Danubio del Distrito de Medellín\.$/);
    for (const k of ['contingencia', 'maltrato', 'sincontacto', 'privado', 'obraprivada', 'ordenpublico', 'ejecutado', 'sinresiduos', 'zonadura', 'danos'])
        assert.ok(armarRespuestas({ id: '1', resultado: k, fechaVisita: '2026-11-07' }).some(x => x.oficial), k);
    // Daño: la aprobada usa el contratista vigente, no el contrato viejo
    const dano = armarRespuestas({ id: '1', resultado: 'danos' })[2].texto;
    assert.match(dano, /CW 394406/);
    assert.doesNotMatch(dano, /328595/);
});

test('PQR: daño trasladado a Precoodes, cierre según lo que respondieron', async () => {
    const { desenlaceDe } = await import('../src/pqr/plantillas.js');
    assert.equal(desenlaceDe('La señora desistió de la reclamación al no disponer de los videos o pruebas. Por este motivo, procedemos al cierre formal del caso'), 'desistio');
    assert.equal(desenlaceDe('Ya se le pagó al señor, adjunto comprobante de la transferencia'), 'pago');
    assert.equal(desenlaceDe('Se reparó el vidrio del carro'), 'reparo');
    assert.equal(desenlaceDe('Revisados los videos no se evidencia que el daño lo hiciera la cuadrilla'), 'noprocede');
    assert.equal(desenlaceDe('Se concilió con el usuario'), 'acuerdo');
    assert.equal(desenlaceDe('Estamos revisando'), '');
    const base = { id: '441000', direccion: 'CR 38 # 91 83', resultado: 'danos', hora: 9 };
    const [c, b, ...resto] = armarRespuestas({ ...base, desenlace: 'desistio' });
    assert.match(c.texto, /^Buenos días, favor dar cierre al ID 441000\./);
    assert.match(c.texto, /el usuario desistió de la reclamación al no disponer de videos u otras pruebas[\s\S]*cierre formal del caso/);
    assert.match(b.texto, /desistió/);
    assert.equal(resto.length, 0);   // ya no es la primera respuesta: no va la plantilla de «presunto daño»
    assert.match(armarRespuestas({ ...base, desenlace: 'noprocede' })[0].texto, /no procede el reconocimiento de los daños/);
    assert.match(armarRespuestas({ ...base, desenlace: 'reparo', fechaCorregido: '2026-11-08', fechaVisita: '2026-11-03' })[0].texto, /el 8 de noviembre de 2026 efectuó la reparación/);
    // Como antes: con fecha de pago y sin desenlace elegido, se pagó
    assert.match(armarRespuestas({ ...base, fechaCorregido: '2026-11-08' })[0].texto, /desembolso del dinero/);
});

test('PQR: sin dirección ni contacto, aviso de seguimiento sin cierre', () => {
    const [completa, breve] = armarRespuestas({ id: '442733', resultado: 'sindireccion', hora: 15 });
    assert.equal(breve.texto, 'Buenas tardes.\n\nSe informa que el ID 442733 no presenta dirección y se ha intentado establecer comunicación con el usuario y no ha sido posible.\n\nSe seguirá intentando para dar respuesta a la solicitud.');
    assert.match(completa.texto, /^Buenas tardes\.\n\nSe informa que el ID 442733 no presenta dirección y se ha intentado establecer comunicación con el usuario a través de los medios proporcionados en la solicitud/);
    assert.doesNotMatch(completa.texto, /favor dar cierre|monitoreo permanente/);
    assert.match(armarRespuestas({ id: '442733 y 442734', resultado: 'sindireccion' })[1].texto, /los ID 442733 y 442734 no presentan dirección/);
    // Unas coordenadas sí ubican el punto: no se dice que la nomenclatura está mal
    assert.doesNotMatch(armarRespuestas({ id: '447612', resultado: 'noubicada', direccion: '6.280011,-75.592423', hora: 10 })[0].texto, /nomenclatura/);
    assert.match(armarRespuestas({ id: '447612', resultado: 'noubicada', direccion: 'frente al parque', hora: 10 })[0].texto, /nomenclatura/);
});

test('PQR: residuos de una poda de árboles se remiten al contratista de poda', () => {
    // Queja real (443157): material de una poda acumulado en la zona verde
    const queja = 'HACE 8 DÍAS REALIZARON UNA PODA EN EL SECTOR Y EL MATERIAL VEGETAL SE ENCUENTRA ACUMULADO EN LA ZONA VERDE. HAY 5 MONTONES DE RESIDUOS.';
    const temas = temasDeQueja(queja).map(t => t.id);
    assert.ok(temas.includes('residuospoda'));
    assert.equal(temasDeQueja('Solicito la poda del árbol de la esquina').some(t => t.id === 'residuospoda'), false);
    const r = armarRespuestas({ id: '443157', resultado: 'residuospoda', direccion: 'CL 81 CR68', barrio: 'Córdoba', fechaVisita: '2026-11-11', hora: 15 });
    assert.deepEqual(r.map(x => x.titulo), ['Completa', 'Breve']);
    assert.match(r[0].texto, /^Buenas tardes, favor dar cierre al ID 443157\.\n\n/);
    assert.match(r[0].texto, /11 de noviembre de 2026 se realizó verificación en la dirección de su solicitud \(CL 81 CR68, Córdoba\)/);
    assert.match(r[0].texto, /provienen de la poda de árboles[\s\S]*DVB Ingeniería S\.A\.S\.[\s\S]*se remite al contratista de poda/);
    assert.doesNotMatch(r[0].texto, /monitoreo permanente/);
    assert.match(r[1].texto, /se remite al contratista de poda/);
});

test('PQR: trasladado a poda sale resuelto en el Excel, con su fecha de atención', async () => {
    const { resueltaPqr, procedePqr, tipoPqr } = await import('../src/pqr/excel.js');
    const p = { radicado: '443157', estado: 'trasladopoda', queja: 'material de una poda acumulado', actualizado: '2026-11-12T20:00:00Z', visita: { resultado: 'residuospoda' } };
    assert.equal(resueltaPqr(p), 'SI');
    assert.equal(tipoPqr(p), 'Queja');   // no es un daño (el «trasladado» a Precoodes sí)
    assert.match(procedePqr(p), /contratista de poda/);
    assert.equal(resueltaPqr({ ...p, estado: 'trasladado' }), 'PARCIAL');
});

test('PQR: «Respondidos hoy» toma la fecha en que se respondió, no la del PQR', async () => {
    const { respondidoEl } = await import('../src/pqr/excel.js');
    const p = { estado: 'respondido', fecha_pqr: '2026-11-14', visita: { fechaCierre: '2026-12-03' } };
    assert.equal(respondidoEl(p, '2026-12-03'), true);
    assert.equal(respondidoEl(p, '2026-11-14'), false);
    assert.equal(respondidoEl({ ...p, estado: 'abierto' }, '2026-12-03'), false);
    // Guardados antes de llevar la fecha de cierre: usa la última modificación (hora local)
    assert.equal(respondidoEl({ estado: 'respondido', actualizado: new Date(2026, 11, 3, 15).toISOString() }, '2026-12-03'), true);
});

test('PQR: filtro por fechas, del PQR o de respuesta', async () => {
    const { enFechas } = await import('../src/pqr/excel.js');
    const p = { estado: 'respondido', fecha_pqr: '2026-11-14', visita: { fechaCierre: '2026-12-03' } };
    assert.equal(enFechas(p, 'pqr', '', ''), true);
    assert.equal(enFechas(p, 'pqr', '2026-11-01', '2026-11-15'), true);
    assert.equal(enFechas(p, 'respuesta', '2026-11-01', '2026-11-15'), false);
    assert.equal(enFechas(p, 'respuesta', '2026-12-03', '2026-12-03'), true);
    assert.equal(enFechas(p, 'pqr', '2026-11-15', ''), false);
    assert.equal(enFechas(p, 'pqr', '', '2026-11-14'), true);
    // Abierto: no tiene fecha de respuesta, queda fuera si se filtra por respuesta
    assert.equal(enFechas({ estado: 'abierto', fecha_pqr: '2026-12-01' }, 'respuesta', '2026-12-01', ''), false);
});

test('PQR: 📋 Copiar filas sale con la letra de la hoja de Google Sheets y cada dato en su columna', async () => {
    const { hojaPqr, filasPqrParaCopiar } = await import('../src/pqr/excel.js');
    const p = { id: 'a', usuario: 'u1', radicado: '445133', estado: 'respondido', fecha_pqr: '2026-11-27', creado: '2026-12-02T15:00:00Z',
        queja: 'solicitando corte de césped\ten el parque', visita: { resultado: 'ejecutado', zona: '2', cuadrilla: '7', fechaCierre: '2026-12-03' } };
    const h = hojaPqr([p], { u1: 'diegozvanegas' }, {});
    const c = filasPqrParaCopiar(h);
    assert.match(c.html, /font-family:Arial;font-size:10pt;color:#000000/);
    assert.doesNotMatch(c.html, /font:11pt/);          // Sheets no lee el atajo «font:»
    assert.match(c.html, /overflow:hidden;white-space:nowrap/);
    assert.equal((c.html.match(/<td /g) || []).length, 11);
    const cols = c.texto.split('\t');
    assert.equal(cols.length, 11);                      // un tabulador entre columnas, ninguno dentro de un valor
    assert.equal(cols[0], 'diegozvanegas');
    assert.equal(cols[1], '445133');
    assert.equal(cols[3], '2');
    assert.equal(cols[4], '7');
    assert.equal(cols[6], '03/12/2026');
});

test('PQR: «dañaron el alumbrado» es daño (pasa a Precoodes) y la dirección con «-130» se lee', () => {
    const t = '446086\n2026-12-7\nMARTA POSADA MAZO\n3113610063\nCL 96 # 83 -130 ROBLEDO\nUSUARIA INDICA QUE EL DÍA DE HOY 07-12-26 PASÓ LA CUADRILLA DE CORTE DE CESPED Y DEJARON UNA ZONA SIN CORTAR. ADEMÁS REPORTA QUE DAÑARON EL ALUMBRADO QUE ESTABA UBICADO EN ESA ZONA.';
    assert.ok(temasDeQueja(t).some((x) => x.id === 'danos'));
    for (const q of ['me dañaron la reja', 'quedó dañado el medidor', 'rompieron la luminaria', 'averiaron el poste']) assert.ok(temasDeQueja(q).some((x) => x.id === 'danos'), q);
    assert.equal(temasDeQueja('dejaron el pasto alto').some((x) => x.id === 'danos'), false);
    const p = leerPqr(t);
    assert.equal(p.direccion, 'CL 96 # 83 -130'); assert.equal(p.barrio, 'ROBLEDO'); assert.equal(p.fecha, '2026-12-07');
});
