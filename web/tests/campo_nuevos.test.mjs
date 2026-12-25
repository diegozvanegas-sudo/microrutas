// Lluvia del día, PQR cercanos, dictado y resúmenes de horas extras. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lluviaDias, urlLluvia, textoMm } from '../src/lluvia.js';
import { pqrCercanos, puedeEstarCerca, metros } from '../src/pqr/cercanos.js';
import { unirDictado, ponerDictado } from '../src/dictado.js';
import { resumenGuardable, guardarResumen, leerResumenes, quitarResumen } from '../src/horas/resumenes.js';
import { almacen } from './ayuda_base.mjs';

test('lluvia: pide solo lo que falta, no guarda los últimos días ni pide el futuro; sin señal deja lo guardado', async () => {
    const a = almacen(), pedidos = [];
    const traer = async (u) => { pedidos.push(u); const d = [...u.matchAll(/_date=([\d-]+)/g)].map((m) => m[1]), t = []; for (let f = d[0]; f <= d[1]; f = new Date(Date.parse(f) + 864e5).toISOString().slice(0, 10)) t.push(f); return { daily: { time: t, precipitation_sum: t.map(() => 12.4) } }; };
    const dep = { almacen: a, traer, hoy: '2026-12-24' };
    const una = await lluviaDias('2026-12-20', '2026-12-30', dep);
    assert.deepEqual(Object.keys(una), ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24']);
    await lluviaDias('2026-12-20', '2026-12-30', dep);
    assert.match(pedidos[1], /start_date=2026-12-22&end_date=2026-12-24/);
    const sin = await lluviaDias('2026-12-20', '2026-12-24', { ...dep, traer: async () => { throw new Error('sin señal'); } });
    assert.deepEqual(sin, { '2026-12-20': 12.4, '2026-12-21': 12.4 });
    assert.match(urlLluvia('2026-08-01', '2026-08-15', '2026-12-24'), /archive-api/);
    assert.ok(!/lote|cuadrilla|usuario|@/.test(pedidos.join()));
    assert.deepEqual([null, 0.04, 3.25, 12.4].map(textoMm), ['', '0', '3,3', '12']);
});
const dir = (t) => { const m = t.match(/^(CL|CR) (\d+) # (\d+)/); return m ? { tipo: m[1] === 'CL' ? 'calle' : 'carrera', via: { n: +m[2] }, cruce: { n: +m[3] }, texto: t } : { incompleta: true }; };
test('PQR cercanos: solo ubica los que pueden estar cerca, y cuenta los de menos de 100 m y 120 días', async () => {
    const puntos = { 'CL 50 # 60': { lat: 6.2500, lng: -75.5700 }, 'CR 60 # 50': { lat: 6.2504, lng: -75.5700 }, 'CR 61 # 51': { lat: 6.2520, lng: -75.5700 } }, pedidos = [];
    const lista = [{ id: 'yo', direccion: 'CL 50 # 60', fecha_pqr: '2026-12-20' }, { id: 'b', direccion: 'CR 60 # 50', fecha_pqr: '2026-12-01' }, { id: 'c', direccion: 'CR 61 # 51', fecha_pqr: '2026-12-01' },
        { id: 'viejo', direccion: 'CR 60 # 50', fecha_pqr: '2026-01-01' }, { id: 'lejos', direccion: 'CL 10 # 43', fecha_pqr: '2026-12-01' }, { id: 'sin', direccion: '', fecha_pqr: '2026-12-01' }, { id: 'raro', direccion: 'por la iglesia', fecha_pqr: '2026-12-01' }];
    const dep = { leer: dir, coords: () => null, ubicar: async (d) => { pedidos.push(d.texto); return puntos[d.texto]; }, hoy: '2026-12-24' };
    const r = await pqrCercanos(puntos['CL 50 # 60'], 'CL 50 # 60', 'yo', lista, dep);
    assert.deepEqual([r.map((x) => x.p.id), r[0].m > 40 && r[0].m < 50], [['b'], true]);
    assert.deepEqual(pedidos, ['CR 60 # 50', 'CR 61 # 51']);
    assert.deepEqual(await pqrCercanos(puntos['CL 50 # 60'], 'CL 50 # 60', 'yo', lista, { ...dep, ubicar: async () => { throw new Error('red'); } }), []);
    assert.ok(!puedeEstarCerca(null, dir('CL 1 # 1')));
    assert.ok(Math.abs(metros({ lat: 6.25, lng: -75.57 }, { lat: 6.26, lng: -75.57 }) - 1113) < 2);
});
test('dictado: se suma a lo escrito, sin pisarlo; sin soporte del navegador no pone nada', () => {
    assert.equal(unirDictado('', 'falta plateo'), 'Falta plateo');
    assert.equal(unirDictado('Falta plateo.', ' y  bordeo '), 'Falta plateo. Y bordeo');
    assert.equal(unirDictado('Falta plateo ', 'y bordeo'), 'Falta plateo y bordeo');
    assert.equal(unirDictado('Uno\n', 'dos'), 'Uno\nDos');
    assert.equal(unirDictado('Igual', '  '), 'Igual');
    ponerDictado({ dataset: {} }, () => {});
});
test('horas extras: el resumen guardado no lleva a nadie; las mismas fechas se reemplazan', () => {
    const filas = [{ fecha: '2026-12-02', nombre: 'Persona Uno', cedula: '123456', ruta: '415501' }, { fecha: '2026-12-01', nombre: 'Persona Dos', cedula: '654321', control: '669' }];
    const x = resumenGuardable(filas, { total: 2, ok: 1, mas: 1, menos: 0, sinhora: 0, nada: 0, minReportados: 90, minReales: 60 }, { od: 1, on: 0, fd: 0, fn: 0, total: 1 }, 1, 'h');
    assert.ok(!/Persona|123456|654321|415501|669/.test(JSON.stringify(x)));
    assert.deepEqual([x.desde, x.hasta, x.tripulantes], ['2026-12-01', '2026-12-02', 1]);
    const a = almacen();
    guardarResumen(a, x);
    guardarResumen(a, { ...x, ok: 2 });
    guardarResumen(a, { ...x, desde: '2026-12-03', hasta: '2026-12-04' });
    assert.deepEqual(leerResumenes(a).map((y) => [y.hasta, y.ok]), [['2026-12-04', 1], ['2026-12-02', 2]]);
    assert.equal(quitarResumen(a, '2026-12-01', '2026-12-02').length, 1);
    assert.equal(guardarResumen({ getItem: () => null, setItem: () => { throw new Error('lleno'); } }, x), null);
});
