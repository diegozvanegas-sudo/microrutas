// Analizador de fotos: coordenadas de la marca de agua, lote por coordenadas e instrucciones generadas
import test from 'node:test';
import assert from 'node:assert/strict';
import { leerCoordenadas, buscarLote, cargarLotes } from '../tools/lote_por_foto.mjs';
import { armarInstrucciones, armarCsv } from '../tools/generar_instrucciones_fotos.mjs';
import { HALLAZGOS } from '../src/subsanaciones/hallazgos.js';

test('lee las coordenadas de la marca de agua en varios formatos', () => {
  assert.deepEqual(leerCoordenadas('6.27290N 75.58922W'), [6.2729, -75.58922]);
  assert.deepEqual(leerCoordenadas('6.27290, -75.58922'), [6.2729, -75.58922]);
  assert.deepEqual(leerCoordenadas('6.27290 75.58922'), [6.2729, -75.58922]);
  assert.equal(leerCoordenadas('sin datos'), null);
});

// Cuadrado de ~110 m alrededor de (6.0, -75.0) y otro a ~1 km
const cuadro = (lat, lon, d) => [[[lat - d, lon - d], [lat - d, lon + d], [lat + d, lon + d], [lat + d, lon - d], [lat - d, lon - d]]];
const LOTES = [
  { lote: '1', mr: 'A', poligonos: [cuadro(6.0, -75.0, 0.0005)] },
  { lote: '1', mr: 'A', poligonos: [cuadro(6.0, -75.0011, 0.0005)] },
  { lote: '2', mr: 'B', poligonos: [cuadro(6.0, -75.0015, 0.0001)] },
  { lote: '3', mr: 'C', poligonos: [cuadro(6.01, -75.0, 0.0005)] },
];

test('dice en qué lote cae el punto y los cercanos sin repetir el mismo lote', () => {
  const r = buscarLote([6.0, -75.0], LOTES);
  assert.deepEqual(r.dentro.map((l) => l.lote), ['1']);
  assert.deepEqual(r.cerca.map((l) => l.lote), ['2']);
  assert.ok(r.cerca[0].metros > 140 && r.cerca[0].metros < 170);
});

test('fuera de todo lote da los más cercanos ordenados por distancia', () => {
  const r = buscarLote([6.0, -74.9992], LOTES);
  assert.equal(r.dentro.length, 0);
  assert.equal(r.cerca[0].lote, '1');
  assert.ok(r.cerca[0].metros < 50);
});

test('con los lotes reales: las dos fotos del 3 y 4 de diciembre', () => {
  const lotes = cargarLotes();
  assert.equal(buscarLote([6.2895, -75.5699], lotes).cerca[0].lote, '313');
  assert.equal(buscarLote([6.2729, -75.58922], lotes).cerca[0].lote, '408');
});

test('las instrucciones traen la plantilla fija solo para muerto en pie y volcado vivo, y todo el catálogo', () => {
  const md = armarInstrucciones(HALLAZGOS, [{ grupo: 'Grupo', desde: 0 }]);
  assert.match(md, /\* Código: SAU N\/A/);
  assert.match(md, /Rama desgajada o colgando\*\*: «árbol con una rama desgajada/);
  assert.doesNotMatch(md, /Árbol inclinado con riesgo de volcamiento\*\*: \* Especie/);
  for (const h of HALLAZGOS.filter((x) => !x.arbol)) assert.ok(md.includes(h.m), h.t);
  assert.match(md, /REQUERIMIENTOS:/);
});

test('el CSV deja un renglón por lote con su centro', () => {
  const csv = armarCsv(LOTES).trim().split('\n');
  assert.equal(csv[0], 'lote,microrruta,cuadrilla,frecuencia,comuna,direccion,lat,lon');
  assert.equal(csv.length, 4);
});
