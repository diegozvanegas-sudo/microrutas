import test from 'node:test';
import assert from 'node:assert/strict';
import { deVisitas, deRecordatorios, dePendientes, dePreruta, dePqr, deAlertas, paradaRevisada, TOPE } from '../src/midia/midia.js';
import { fijarItems } from '../src/subsanaciones/estado.js';

const HOY = '2026-12-24';
const hace = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return [d.getDate(), d.getMonth() + 1, d.getFullYear()].map((x) => String(x).padStart(2, '0')).join('/'); };

test('sin datos cada bloque lo dice y no falla', () => {
    for (const b of [deVisitas([]), deVisitas(null), deRecordatorios(null, HOY), dePendientes([], HOY), dePreruta([], []), dePqr(null, HOY)]) {
        assert.equal(b.filas.length, 0);
        assert.equal(b.total, 0);
        assert.ok(b.nada);
    }
});

test('visitas: primero la que vence antes; las vencidas solo se cuentan', () => {
    fijarItems(['PLATEO', 'RECOLECCIÓN'], []);
    const v = (id, dias, item) => ({ ID: id, LOTE: id, ESTADO: 'PENDIENTE', CUADRILLA: '4', 'FECHA DE LA VISITA': hace(dias), [item]: 'NO' });
    const b = deVisitas([v('1', 1, 'PLATEO'), v('2', 5, 'PLATEO'), v('3', 9, 'PLATEO'), v('4', 0, 'RECOLECCIÓN')]);
    assert.deepEqual(b.filas.map((f) => f.texto), ['Lote 2 · C4', 'Lote 4 · C4', 'Lote 1 · C4']);
    assert.deepEqual(b.filas.map((f) => f.urgente), [true, true, false]);
    assert.match(b.nota, /1 ya pasó el plazo/);
});

test('recordatorios: vencidos, de hoy y próximos; los lejanos y sin fecha no', () => {
    const r = (lote, fecha_limite) => ({ lote_id: lote, lote, texto: 'x', fecha_limite, estado: 'pendiente' });
    const b = deRecordatorios([r('1', '2027-01-30'), r('2', HOY), r('3', '2026-12-20'), r('4', null), r('5', '2026-12-26')], HOY);
    assert.deepEqual(b.filas.map((f) => f.texto.slice(0, 6)), ['Lote 3', 'Lote 2', 'Lote 5']);
    assert.deepEqual(b.filas.map((f) => f.urgente), [true, true, false]);
});

test('pendientes: atrasados, luego hoy, luego sin fecha; lo hecho y lo futuro no', () => {
    const b = dePendientes([{ texto: 'sin' }, { texto: 'tarde', fecha: HOY, momento: 'tarde' }, { texto: 'mañana', fecha: HOY, momento: 'manana' }, { texto: 'viejo', fecha: '2026-12-23' },
        { texto: 'futuro', fecha: '2026-12-25' }, { texto: 'hecho', fecha: HOY, hecho: true }], HOY);
    assert.deepEqual(b.filas.map((f) => f.texto), ['viejo', 'mañana', 'tarde', 'sin']);
    assert.equal(b.filas[0].detalle, 'Atrasado 1 día');
});

test('pre-ruta: cuenta lo que falta por cuadrilla con la regla de Subsanaciones', () => {
    const p = (lote, cuadrilla) => ({ lote, cuadrilla, fecha_ejecucion: '2026-12-23', cargada: '2026-12-24T12:00:00Z' });
    const visitas = [{ tipo: 'EJECUCION', lote: '0532', fecha_visita: '2026-12-23', fecha_ejecucion: '2026-12-23' }, { tipo: 'OPERACION', lote: '533', fecha_visita: HOY }];
    assert.equal(paradaRevisada(p('532', '4'), visitas), true);
    assert.equal(paradaRevisada(p('533', '4'), visitas), false);
    const b = dePreruta([p('532', '4'), p('533', '4'), p('Z1CC0105', '1')], visitas);
    assert.equal(b.total, 2);
    assert.deepEqual(b.filas.map((f) => f.texto), ['Cuadrilla 1: 1 por revisar de 1', 'Cuadrilla 4: 1 por revisar de 2']);
    assert.equal(b.filas[1].detalle, 'Sigue Lote 533');
    assert.match(dePreruta([p('532', '4')], visitas).nada, /están revisados/);
});

test('PQR: el más viejo primero y con tope de filas', () => {
    const b = dePqr(Array.from({ length: 9 }, (_, i) => ({ radicado: String(i), fecha_pqr: '2026-12-' + String(10 + i) })), HOY);
    assert.equal(b.total, 9);
    assert.equal(b.filas.length, TOPE);
    assert.equal(b.filas[0].detalle, 'Lleva 14 días · vence el 04/01');
    assert.equal(dePqr([{ nombre: 'Ana', fecha_pqr: HOY }], HOY).filas[0].detalle.split(' · ')[0], 'Llegó hoy');
});

test('avisos de seguridad: fecha de Colombia, a dónde llevan y cuántos no caben', () => {
    const b = deAlertas([{ clase: 'cuenta', texto: 'x', cuando: '2026-12-24T02:00:00Z' }, { clase: 'tope', texto: 'y', cuando: '2026-12-24T12:00:00Z' }]);
    assert.deepEqual(b.filas.map((f) => [f.detalle, f.urgente, f.href]), [['23/12/2026', true, 'usuarios.html'], ['24/12/2026', false, 'preguntar.html']]);
    assert.equal(b.nota, undefined);
    assert.match(deAlertas(Array(TOPE + 2).fill({ clase: 'permiso', texto: 'x', cuando: '2026-12-24' })).nota, /2 más/);
    for (const v of [[], null]) assert.ok(deAlertas(v).nada && !deAlertas(v).total);
});
