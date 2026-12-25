// La visita que se guardó pero se quedó sin respuesta no se crea dos veces al subir la cola (F-006). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearApi, mismaVisita } from '../src/api.js';

function base(visitas) {
    return { visitas, auth: { getUser: async () => ({ data: { user: { id: 'yo', email: 'yo@ejemplo.invalid' } } }) }, from(tabla) {
        const f = []; let nueva = null;
        const correr = () => {
            if (tabla === 'items') return { data: [{ tipo: 'EJECUCION', nombre: 'PLATEO', activo: true }, { tipo: 'EJECUCION', nombre: 'BORDEO', activo: true }], error: null };
            if (tabla !== 'visitas') return { data: [], error: null };
            if (nueva) { const v = { id: 'SUB-' + (visitas.length + 1), creado_por: 'yo', ...nueva }; visitas.push(v); return { data: v, error: null }; }
            return { data: visitas.filter((v) => f.every((g) => g(v))), error: null };
        };
        const q = { select: () => q, order: () => q, range: () => q, gte: () => q, insert: (x) => { nueva = x; return q; }, eq: (c, v) => { f.push((r) => String(r[c]) === String(v)); return q; },
            single: async () => correr(), maybeSingle: async () => correr(), then: (ok, mal) => Promise.resolve(correr()).then(ok, mal) };
        return q;
    } };
}
const reg = { MICRORRUTA: 'Z2CC0276', LOTE: '496', 'FECHA DE LA VISITA': '24/12/2026', 'FECHA DE EJECUCIÓN': '23/12/2026', PLATEO: 'SI', BORDEO: 'NO', 'OBSERVACIONES NOVEDADES': 'Falta bordeo' };

test('subir la cola: si ya entró una idéntica, devuelve esa y no crea otra', async () => {
    const b = base([]), api = crearApi(b);
    const una = await api.enviar('crear', { registro: reg, tipo: 'EJECUCIÓN' });
    const otra = await api.enviar('crear', { registro: reg, tipo: 'EJECUCIÓN', unaVez: true });
    assert.equal(b.visitas.length, 1);
    assert.equal(otra.registro.ID, una.registro.ID);
});

test('subir la cola: otra visita del mismo lote con algo distinto, o de otra persona, sí se crea', async () => {
    const b = base([]), api = crearApi(b);
    await api.enviar('crear', { registro: reg, tipo: 'EJECUCIÓN' });
    await api.enviar('crear', { registro: { ...reg, BORDEO: 'SI' }, tipo: 'EJECUCIÓN', unaVez: true });
    assert.equal(b.visitas.length, 2);
    b.visitas.forEach((v) => { v.creado_por = 'otra'; });
    await api.enviar('crear', { registro: reg, tipo: 'EJECUCIÓN', unaVez: true });
    assert.equal(b.visitas.length, 3);
});

test('mismaVisita: vacío y nulo son lo mismo; el orden de las respuestas no importa', () => {
    assert.ok(mismaVisita({ lote: '1', observaciones: null, respuestas: { A: 'SI', B: 'NO' } }, { lote: '1', respuestas: { B: 'NO', A: 'SI' } }));
    assert.ok(!mismaVisita({ lote: '1', respuestas: { A: 'SI' } }, { lote: '1', respuestas: { A: 'NO' } }));
});
