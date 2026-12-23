import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tiempos, botonLectura, avisoParalelo, llamadasDe, loteDe, filaTiempo, juntarTiempos, TOPE_LLAMADAS, fotosDeTexto, estimarLectura, usoDeLineas, estimarTokens, RITMO_DEFECTO, TOKENS_MUESTRA } from '../src/subsanaciones/auditoria.js';

test('auditar ZIP: tiempo, velocidad y cuánto falta', () => {
    const ini = '2026-11-10T10:00:00', ahora = Date.parse('2026-11-10T10:10:00');
    assert.equal(tiempos({ inicio: ini, actual: 300, total: 900 }, ahora), '⏱ Lleva 10 min · 30 fotos/min · faltan ~20 min');
    assert.equal(tiempos({ inicio: ini, actual: 5, total: 900 }, Date.parse('2026-11-10T10:00:10')), '⏱ Lleva 10 s');
    assert.equal(tiempos({ inicio: ini, fin: '2026-11-10T11:30:00', actual: 900, total: 900 }), '⏱ Duró 1 h 30 min · 10 fotos/min');
    assert.equal(tiempos({ inicio: ini, actual: 4, total: 900 }, ahora), '⏱ Lleva 10 min · 0,4 fotos/min · faltan ~37 h 20 min');
    assert.equal(tiempos({ inicio: '' }), '');
});

test('auditar ZIP: cada cuadrilla tiene su botón aunque otra ya esté leyendo', () => {
    assert.equal(botonLectura({}), 'prueba');
    assert.equal(botonLectura({ estado: 'CORRIENDO' }), 'detener');
    assert.equal(botonLectura({ estado: 'DETENIDA' }), 'lectura');
    assert.equal(botonLectura({ estado: 'LIMITE' }), 'lectura');
    assert.equal(botonLectura({ estado: 'TERMINADA', tipo: 'lectura', comando: 'python x.py C2' }), '');
    assert.equal(botonLectura({ estado: 'TERMINADA', tipo: 'lectura', comando: 'python x.py --prueba 20' }), 'lectura');
});

test('auditar ZIP: cuántas llamadas van a la vez y el aviso si se pasan de 12', () => {
    const e = { comando: 'python auditoria_zonasverdes.py C2 --paralelo 10 --lote 10 --modelo claude-haiku-5-5', opciones: {} };
    assert.equal(llamadasDe(e), 10);
    assert.equal(loteDe(e), 10);
    assert.equal(TOPE_LLAMADAS, 12);
    assert.match(avisoParalelo(10, 10), /20 a la vez/);
    assert.match(avisoParalelo(10, 10), /en 2/);
    assert.match(avisoParalelo(6, 6), /12 llamadas/);
    assert.equal(avisoParalelo(10, 0), '');
    assert.equal(llamadasDe({ tipo: 'avance', comando: '--paralelo 10' }), null);
});

test('auditar ZIP: el tiempo sale del número de archivos, no de las carpetas ni de los GB', () => {
    const pegado = 'Tamaño:\t126 GB (135.447.081.777 bytes)\nContiene:\t75.857 archivos, 5.117 carpetas';
    assert.equal(fotosDeTexto(pegado), 75857);
    assert.equal(fotosDeTexto('75.857 fotos'), 75857);
    assert.equal(fotosDeTexto('75857'), 75857);
    assert.equal(fotosDeTexto('5.117 carpetas'), null);
    assert.equal(RITMO_DEFECTO, 233);
    assert.equal(estimarLectura(75857, 233).texto, '5 h 26 min');
    assert.equal(estimarLectura(0, 233), null);
    const lineas = ['Revisando 1', 'USO fotos=10 entrada=1000 salida=200 cache=50', 'USO fotos=20 entrada=2500 salida=400 cache=80'];
    assert.deepEqual(usoDeLineas(lineas), { fotos: 20, entrada: 2500, salida: 400, cache: 80 });
    assert.equal(usoDeLineas([]), null);
    assert.deepEqual(estimarTokens(40, usoDeLineas(lineas)), { entrada: 5000, salida: 800, cache: 160 });
    assert.equal(estimarTokens(40, null), null);
    assert.deepEqual(estimarTokens(30, TOKENS_MUESTRA), { entrada: 12, salida: 34913, cache: 324983 });
    const grande = estimarTokens(75857, TOKENS_MUESTRA);
    assert.equal(grande.entrada, Math.round(12 * 75857 / 30));
    assert.equal(grande.salida, Math.round(34913 * 75857 / 30));
    assert.equal(grande.cache, Math.round(324983 * 75857 / 30));
});

test('auditar ZIP: la fila de tiempos no guarda rutas y se puede actualizar', () => {
    const ini = '2026-12-22T16:00:00';
    const ahora = Date.parse('2026-12-22T16:34:00');
    const fila = filaTiempo({
        fuenteId: 4, fuente: 'C2', quincena: 'Q1 Diciembre 2026 C2', usuario: 'u1',
        estado: {
            inicio: ini, estado: 'CORRIENDO', tipo: 'lectura', actual: 7980, total: 9129,
            comando: 'python auditoria_zonasverdes.py C2 --claude-auth plan --modelo claude-haiku-5-5 --paralelo 10 --lote 10',
            opciones: { paralelo: 10, lote: 10, modelo: 'claude-haiku-5-5' }
        }
    }, ahora);
    assert.equal(fila.corrida, '4|' + ini);
    assert.equal(fila.fuente, 'C2');
    assert.equal(fila.paralelo, 10);
    assert.equal(fila.lote, 10);
    assert.equal(fila.modelo, 'claude-haiku-5-5');
    assert.equal(fila.fotos_leidas, 7980);
    assert.equal(fila.segundos, 34 * 60);
    assert.equal(fila.fotos_por_min, 234.7);
    assert.equal(fila.fin, null);
    assert.equal(fila.prueba, false);
    assert.equal(JSON.stringify(fila).includes('Downloads'), false);
    const guardada = { corrida: fila.corrida, fotos_leidas: 100, estado: 'CORRIENDO' };
    const otra = { corrida: '9|2026-12-01T10:00:00', inicio: '2026-12-01T15:00:00.000Z', fuente: 'C1' };
    const juntas = juntarTiempos([fila], [guardada, otra]);
    assert.equal(juntas[0].corrida, fila.corrida);
    assert.equal(juntas[0].fotos_leidas, 7980);
    assert.equal(juntas[1].fuente, 'C1');
});
