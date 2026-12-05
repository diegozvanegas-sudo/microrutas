import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claveLote, plazo, ordenar, cuentas, pendientesDe, pendientesDeVisita, filaNueva, cambioHecho, textoMotivo, resumen } from '../src/mapa/recordatorios.js';
import { htmlRecLote, htmlRecForm, htmlRecLista } from '../src/mapa/rapido_html.js';

const HOY = '2026-12-05';
const P = (o) => Object.assign({ id: 'x', lote_id: '1125', mr: 'Z1CC0130', lote: '1125', motivo: 'agrandar', texto: '', fecha_limite: null, estado: 'pendiente', resultado: '', evidencia: '' }, o);

test('el identificador del lote es el mismo del mapa: sin ceros a la izquierda o la microrruta en mayúsculas', () => {
    assert.equal(claveLote(' 01125 '), '1125');
    assert.equal(claveLote('z1cc0130'), 'Z1CC0130');
    assert.equal(claveLote(null), '');
});

test('plazo: vencido, hoy, pronto, al día, sin fecha y los hechos no tienen plazo', () => {
    assert.equal(plazo(P({ fecha_limite: '2026-12-03' }), HOY).estado, 'vencido');
    assert.match(plazo(P({ fecha_limite: '2026-12-03' }), HOY).texto, /hace 2 días/);
    assert.equal(plazo(P({ fecha_limite: '2026-12-05' }), HOY).estado, 'hoy');
    assert.equal(plazo(P({ fecha_limite: '2026-12-06' }), HOY).texto, 'para el 06/12 (mañana)');
    assert.equal(plazo(P({ fecha_limite: '2026-12-08' }), HOY).estado, 'pronto');
    assert.equal(plazo(P({ fecha_limite: '2026-12-20' }), HOY).estado, 'al-dia');
    assert.equal(plazo(P({}), HOY).estado, 'sin');
    assert.equal(plazo(P({ fecha_limite: '2026-12-01', estado: 'hecho' }), HOY).estado, 'sin');
});

test('orden: pendientes por fecha límite (sin fecha al final) y luego los hechos del más reciente', () => {
    const f = [
        P({ id: 'h1', estado: 'hecho', cerrado: '2026-12-01T10:00:00Z' }),
        P({ id: 'sin', creado: '2026-12-01' }),
        P({ id: 'tarde', fecha_limite: '2026-12-20' }),
        P({ id: 'vencido', fecha_limite: '2026-12-01' }),
        P({ id: 'h2', estado: 'hecho', cerrado: '2026-12-04T10:00:00Z' })
    ];
    assert.deepEqual(ordenar(f, HOY).map((r) => r.id), ['vencido', 'tarde', 'sin', 'h2', 'h1']);
    assert.equal(ordenar(f, HOY)[0]._plazo.estado, 'vencido');
});

test('cuentas de la lista', () => {
    const c = cuentas([P({ fecha_limite: '2026-12-01' }), P({ fecha_limite: HOY }), P({}), P({ estado: 'hecho' })], HOY);
    assert.deepEqual(c, { pendientes: 3, vencidos: 1, hoy: 1, hechos: 1 });
});

test('pendientes de un lote del mapa: por su identificador, sin los hechos', () => {
    const f = [P({ id: 'a' }), P({ id: 'b', estado: 'hecho' }), P({ id: 'c', lote_id: '900', lote: '900' })];
    assert.deepEqual(pendientesDe(f, '01125').map((r) => r.id), ['a']);
    assert.deepEqual(pendientesDe(f, ''), []);
});

test('pendientes de la visita de Subsanaciones: por lote, o por microrruta si el recordatorio no tiene lote', () => {
    const f = [P({ id: 'a' }), P({ id: 'mr', lote_id: 'Z2AB0001', lote: '', mr: 'Z2AB0001' })];
    assert.deepEqual(pendientesDeVisita(f, 'Z1CC0130', '1125').map((r) => r.id), ['a']);
    assert.deepEqual(pendientesDeVisita(f, 'z2ab0001', '').map((r) => r.id), ['mr']);
    // La microrruta del lote 1125 sin número de lote escrito no lo trae (podría ser otro lote de la misma microrruta)
    assert.deepEqual(pendientesDeVisita(f, 'Z1CC0130', ''), []);
    assert.deepEqual(pendientesDeVisita(f, '', ''), []);
});

test('fila nueva: valida lote, motivo, texto con «Otro» y fecha; guarda la ubicación si la hay', () => {
    assert.ok(filaNueva({}).error);
    assert.match(filaNueva({ lote_id: '1125', motivo: 'otro' }).error, /Otro/);
    assert.match(filaNueva({ lote_id: '1125', motivo: 'agrandar', fecha_limite: '2026-13-40' }).error, /fecha/);
    const r = filaNueva({ lote_id: '1125', mr: 'Z1CC0130', lote: '1125', motivo: 'agrandar', texto: '  medir el andén  ', fecha_limite: '2026-12-10', lat: 6.27, lon: -75.55 });
    assert.deepEqual(r.fila, { lote_id: '1125', mr: 'Z1CC0130', lote: '1125', motivo: 'agrandar', texto: 'medir el andén', fecha_limite: '2026-12-10', lat: 6.27, lon: -75.55 });
    assert.equal(filaNueva({ lote_id: '1', motivo: 'raro', texto: 'x' }).fila.motivo, 'otro');
    assert.equal(filaNueva({ lote_id: '1', motivo: 'area', lat: null, lon: null }).fila.lat, undefined);
    assert.equal(filaNueva({ lote_id: '1', motivo: 'area' }).fila.fecha_limite, null);
});

test('cerrar: pide el resultado y que la evidencia sea un enlace', () => {
    assert.match(cambioHecho({ resultado: '  ' }).error, /resultado/);
    assert.match(cambioHecho({ resultado: 'ok', evidencia: 'drive' }).error, /http/);
    const c = cambioHecho({ resultado: 'Sí se agranda ~300 m²', evidencia: 'https://drive.google.com/x' }, new Date('2026-12-05T15:00:00Z')).cambio;
    assert.deepEqual(c, { estado: 'hecho', resultado: 'Sí se agranda ~300 m²', evidencia: 'https://drive.google.com/x', cerrado: '2026-12-05T15:00:00.000Z' });
});

test('textos: motivo y resumen de una línea', () => {
    assert.equal(textoMotivo('agrandar'), 'Evaluar agrandamiento');
    assert.equal(resumen(P({ fecha_limite: '2026-12-20', texto: 'con el supervisor' }), HOY), 'Evaluar agrandamiento · para el 20/12 · con el supervisor');
    assert.equal(resumen(P({}), HOY), 'Evaluar agrandamiento');
});

test('HTML: bloque de la ficha, formulario y lista escapan el texto', () => {
    const lote = htmlRecLote([P({ id: 'a', texto: '<b>ojo</b>', fecha_limite: '2026-12-01' })], HOY);
    assert.match(lote, /data-rec-hecho="a"/);
    assert.match(lote, /rc-vencido/);
    assert.doesNotMatch(lote, /<b>ojo<\/b>/);
    assert.equal(htmlRecLote([], HOY), '');
    const form = htmlRecForm({ motivo: 'agrandar', texto: '"x"', fecha_limite: '', hoy: HOY, nuevo: true });
    assert.match(form, /<option value="agrandar" selected>/);
    assert.match(form, /min="2026-12-05"/);
    assert.doesNotMatch(form, /value=""x""/);
    const lista = htmlRecLista(ordenar([P({ id: 'a' }), P({ id: 'h', estado: 'hecho', resultado: 'listo', evidencia: 'https://d/x' })], HOY), { hoy: HOY, hechos: true });
    assert.match(lista, /data-rec-ir="a"/);
    assert.match(lista, /href="https:\/\/d\/x"/);
    assert.doesNotMatch(htmlRecLista(ordenar([P({ id: 'h', estado: 'hecho' })], HOY), { hoy: HOY, hechos: false }), /data-rec-ir="h"/);
});
