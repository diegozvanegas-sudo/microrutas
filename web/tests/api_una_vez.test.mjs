// La visita que se guardó pero se quedó sin respuesta no se crea dos veces al subir la cola (F-006). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearApi, mismaVisita } from '../src/api.js';
import { encolar } from '../src/subsanaciones/cola_visitas.js';

function base(visitas) {
    return { visitas, auth: { getUser: async () => ({ data: { user: { id: 'yo', email: 'yo@ejemplo.invalid' } } }) }, from(tabla) {
        const f = []; let nueva = null, cambia = null;
        const correr = () => {
            if (tabla === 'items') return { data: [{ tipo: 'EJECUCION', nombre: 'PLATEO', activo: true }, { tipo: 'EJECUCION', nombre: 'BORDEO', activo: true }], error: null };
            if (tabla !== 'visitas') return { data: [], error: null };
            if (nueva) { const v = { id: 'SUB-' + (visitas.length + 1), creado_por: 'yo', ...nueva }; visitas.push(v); return { data: v, error: null }; }
            if (cambia) { const v = visitas.find((x) => f.every((g) => g(x))); return { data: Object.assign(v, cambia), error: null }; }
            return { data: visitas.filter((v) => f.every((g) => g(v))), error: null };
        };
        const q = { select: () => q, order: () => q, range: () => q, gte: () => q, insert: (x) => { nueva = x; return q; }, eq: (c, v) => { f.push((r) => String(r[c]) === String(v)); return q; },
            update: (x) => { cambia = x; return q; }, single: async () => { const r = correr(); return Array.isArray(r.data) ? { ...r, data: r.data[0] || null } : r; }, maybeSingle: async () => { const r = correr(); return Array.isArray(r.data) ? { ...r, data: r.data[0] || null } : r; }, then: (ok, mal) => Promise.resolve(correr()).then(ok, mal) };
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

test('identificador de la visita: el segundo intento devuelve la primera, y una base sin la columna guarda igual', async () => {
    const con = (tiene) => {
        const b = base([]), de = b.from; let malos = 0;
        b.from = (t) => { const q = de(t), meter = q.insert; if (t !== 'visitas') return q;
            q.insert = (x) => {
                const error = 'clave' in x && !tiene ? { code: 'PGRST204', message: "Could not find the 'clave' column of 'visitas'" }
                    : x.clave && b.visitas.some((v) => v.clave === x.clave) ? { code: '23505', message: 'duplicate key value violates unique constraint "visitas_clave_unica"' } : null;
                if (!error) return meter(x);
                malos++;
                return { select: () => ({ single: async () => ({ data: null, error }) }) };
            };
            return q; };
        return { b, malos: () => malos };
    };
    const a = con(true), api = crearApi(a.b), r = { ...reg };
    const una = await api.enviar('crear', { registro: r, tipo: 'EJECUCIÓN' });
    // La cola lleva una copia del mismo registro, aunque después se haya corregido la observación
    const otra = await api.enviar('crear', { registro: { ...r, 'OBSERVACIONES NOVEDADES': 'Falta bordeo y plateo' }, tipo: 'EJECUCIÓN', unaVez: true });
    assert.deepEqual([a.b.visitas.length, otra.registro.ID], [1, una.registro.ID]);
    assert.equal(a.b.visitas[0].observaciones, 'Falta bordeo y plateo');   // queda lo último que se escribió
    const cola = encolar([{ accion: 'crear', id: 'LOCAL-1', registro: { LOTE: '1', CLAVE: 'k' }, t: 1, pendiente: true }], { accion: 'crear', id: 'LOCAL-1', registro: { LOTE: '2' }, t: 2 });
    assert.deepEqual(cola[0].registro, { LOTE: '2', CLAVE: 'k' });
    const v = con(false), vieja = crearApi(v.b);
    await vieja.enviar('crear', { registro: { ...reg }, tipo: 'EJECUCIÓN' });
    await vieja.enviar('crear', { registro: { ...reg, BORDEO: 'SI' }, tipo: 'EJECUCIÓN' });
    assert.deepEqual([v.b.visitas.length, v.malos()], [2, 1]);
});

test('mismaVisita: vacío y nulo son lo mismo; el orden de las respuestas no importa', () => {
    assert.ok(mismaVisita({ lote: '1', observaciones: null, respuestas: { A: 'SI', B: 'NO' } }, { lote: '1', respuestas: { B: 'NO', A: 'SI' } }));
    assert.ok(!mismaVisita({ lote: '1', respuestas: { A: 'SI' } }, { lote: '1', respuestas: { A: 'NO' } }));
});
