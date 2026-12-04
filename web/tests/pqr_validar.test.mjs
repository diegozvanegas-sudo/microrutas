// pqr.html · antes de responder: sin «[fecha del corte]» ni otros espacios sin llenar (src/pqr/validar.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armarRespuestas } from '../src/pqr/plantillas.js';
import { revisarRespuesta, huecosDe } from '../src/pqr/validar.js';

const HOY = '2026-12-04';
function revisar(d, respuesta) {
    const p = armarRespuestas(Object.assign({ hora: 9 }, d));
    return revisarRespuesta(d, p, respuesta == null ? p[0].texto : respuesta, HOY);
}
const campos = (r) => r.errores.map((e) => e.campo);

test('huecosDe encuentra lo que está entre corchetes', () => {
    assert.deepEqual(huecosDe('se cortó el [fecha del corte] en [ID]'), ['[fecha del corte]', '[ID]']);
    assert.deepEqual(huecosDe('sin huecos'), []);
});

test('«Ya estaba ejecutado» sin fecha del corte no deja responder', () => {
    const r = revisar({ id: '441181', direccion: 'CR 38 # 91 83', resultado: 'ejecutado', fechaVisita: '2026-12-03', contacto: 'si' });
    assert.ok(campos(r).includes('v-corte'));
    assert.ok(campos(r).includes('respuesta'));   // la propuesta usada trae [fecha del corte]
});

test('aunque la respuesta se escriba a mano, sin fecha del corte no pasa', () => {
    const r = revisar({ id: '441181', direccion: 'CR 38', resultado: 'ejecutado', fechaVisita: '2026-12-03' }, 'Texto escrito a mano sin fecha.');
    assert.deepEqual(campos(r), ['v-corte']);
});

test('con los datos completos no hay errores', () => {
    const r = revisar({ id: '441181', direccion: 'CR 38', resultado: 'ejecutado', fechaCorte: '2026-11-28', fechaVisita: '2026-12-03', contacto: 'si' });
    assert.deepEqual(r.errores, []);
    assert.deepEqual(r.avisos, []);
});

test('falta el ID y la respuesta vacía', () => {
    const r = revisar({ resultado: 'privado', fechaVisita: '2026-12-03', direccion: 'CR 38' }, '');
    assert.ok(campos(r).includes('f-id'));
    assert.ok(campos(r).includes('respuesta'));
});

test('plantilla aprobada sin fecha de visita pide la fecha de la visita', () => {
    const r = revisar({ id: '1234567', resultado: 'privado', direccion: 'CR 38' });
    assert.ok(campos(r).includes('v-visita'));
});

test('fechas posteriores a hoy y corte después de la visita en «ejecutado»', () => {
    const r = revisar({ id: '441181', direccion: 'CR 38', resultado: 'ejecutado', fechaCorte: '2026-12-30', fechaVisita: '2026-12-03' });
    const t = r.errores.map((e) => e.texto).join(' | ');
    assert.match(t, /posterior a hoy/);
    assert.match(t, /posterior a la visita/);
});

test('«Se ejecutó después de la queja» sí admite corte después de la visita', () => {
    const r = revisar({ id: '441181', direccion: 'CR 38', resultado: 'subsanado', fechaCorte: '2026-12-04', fechaVisita: '2026-12-02', contacto: 'si' });
    assert.deepEqual(r.errores, []);
});

test('avisos que no bloquean: corte muy viejo y sin dirección', () => {
    const r = revisar({ id: '441181', resultado: 'ejecutado', fechaCorte: '2025-10-01', fechaVisita: '2026-12-03' });
    assert.deepEqual(r.errores, []);
    assert.equal(r.avisos.length, 2);
});

test('cualquier otro texto entre corchetes en la respuesta final bloquea', () => {
    const r = revisar({ id: '441181', direccion: 'CR 38', resultado: 'ejecutado', fechaCorte: '2026-11-28', fechaVisita: '2026-12-03' }, 'Se atendió el [nombre del barrio].');
    assert.deepEqual(campos(r), ['respuesta']);
});
