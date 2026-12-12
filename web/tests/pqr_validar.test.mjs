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

test('fecha del PQR: «Ya estaba ejecutado» con corte posterior a la queja no pasa', () => {
    const base = { id: '441181', direccion: 'CR 38', resultado: 'ejecutado', fechaPqr: '2026-11-28', fechaVisita: '2026-12-03', contacto: 'si' };
    const malo = revisar(Object.assign({ fechaCorte: '2026-11-30' }, base));
    assert.ok(malo.errores.some((e) => e.campo === 'v-corte' && /posterior a la fecha del PQR/.test(e.texto)));
    assert.ok(!revisar(Object.assign({ fechaCorte: '2026-11-28' }, base)).errores.some((e) => /fecha del PQR/.test(e.texto)));
    assert.ok(!revisar(Object.assign({ fechaCorte: '2026-11-20' }, base)).errores.some((e) => /fecha del PQR/.test(e.texto)));
});

test('fecha del PQR: «Se ejecutó después de la queja» sí puede tener el corte después; la visita no antes de la queja', () => {
    const d = { id: '441181', direccion: 'CR 38', resultado: 'subsanado', fechaPqr: '2026-11-28', fechaCorte: '2026-11-30', fechaVisita: '2026-12-03' };
    assert.ok(!revisar(d).errores.some((e) => /fecha del PQR/.test(e.texto)));
    const r = revisar(Object.assign({}, d, { fechaVisita: '2026-11-25' }));
    assert.ok(r.errores.some((e) => e.campo === 'v-visita' && /anterior a la fecha del PQR/.test(e.texto)));
    // Sin fecha del PQR no se compara
    assert.ok(!revisar(Object.assign({}, d, { fechaPqr: '', fechaVisita: '2026-11-25' })).errores.some((e) => /fecha del PQR/.test(e.texto)));
});

test('«Área sin registrar (se pidió incluirla)» arma la respuesta sin espacios y sin pedir fecha del corte', () => {
    const d = { id: '446537', direccion: 'CL 80 CR 50C - 54', resultado: 'inclusion', fechaVisita: '2026-12-03', contacto: 'si', cobro: true };
    const p = armarRespuestas(Object.assign({ hora: 9 }, d));
    assert.match(p[0].texto, /favor dar cierre al ID 446537/);
    assert.match(p[0].texto, /no se encuentra registrada actualmente en la base de datos/);
    assert.match(p[0].texto, /se remitió la solicitud de verificación e inclusión/);
    assert.match(p[0].texto, /Respecto al cobro en la factura/);
    assert.doesNotMatch(p[0].texto, /monitoreo permanente/);
    assert.deepEqual(revisar(d).errores, []);
});
