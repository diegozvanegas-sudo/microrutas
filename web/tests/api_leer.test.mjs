// La lectura tiene que recibir el desde y la hora de la pre-ruta. Si no, el celular y el PC bajan todo otra vez.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearApi } from '../src/api.js';

function base(opciones) {
    const o = Object.assign({ version: '2026-12-23T15:00:00+00:00', errorVersion: null, pedidos: [] }, opciones);
    function cadena(tabla) {
        const f = { gte: null };
        function responder() {
            o.pedidos.push({ tabla: tabla, gte: f.gte });
            if (tabla === 'rutas_version') return { data: o.version == null ? null : { actualizado: o.version }, error: o.errorVersion };
            return { data: [], error: null };
        }
        const api = {
            select: () => api,
            order: () => api,
            eq: () => api,
            gte: (c, v) => { f.gte = { c: c, v: v }; return api; },
            range: () => api,
            maybeSingle: () => Promise.resolve(responder()),
            then: (ok, mal) => Promise.resolve(responder()).then(ok, mal),
        };
        return api;
    }
    return { o: o, from: (tabla) => cadena(tabla) };
}

test('leer pide las visitas desde la marca y, si la pre-ruta no cambió, no baja las paradas', async () => {
    const b = base();
    const api = crearApi(b);
    const igual = await api.leer({ desde: '2026-12-23T10:00:00+00:00', rutasVersion: b.o.version });
    assert.equal(igual.rutas, null);
    assert.equal(igual.rutasBajadas, false);
    assert.equal(igual.versionRutas, b.o.version);
    assert.equal(b.o.pedidos.some((p) => p.tabla === 'rutas'), false);
    assert.deepEqual(b.o.pedidos.find((p) => p.tabla === 'visitas').gte, { c: 'actualizado', v: '2026-12-23T10:00:00+00:00' });
    b.o.pedidos = [];
    const cambio = await api.leer({ rutasVersion: '2026-12-22T00:00:00+00:00' });
    assert.equal(cambio.rutasBajadas, true);
    assert.deepEqual(cambio.rutas, []);
    assert.ok(b.o.pedidos.some((p) => p.tabla === 'rutas'));
});

test('sin hora confirmada se bajan las paradas; si falta la tabla, también', async () => {
    const b = base();
    const api = crearApi(b);
    await api.leer(null);
    assert.ok(b.o.pedidos.some((p) => p.tabla === 'rutas'));
    b.o.pedidos = [];
    b.o.errorVersion = { code: 'PGRST205', message: "Could not find the table 'public.rutas_version'" };
    const viejo = await api.leer({ rutasVersion: b.o.version });
    assert.equal(viejo.rutasBajadas, true);
    assert.equal(Object.prototype.hasOwnProperty.call(viejo, 'versionRutas'), false);
    assert.ok(b.o.pedidos.some((p) => p.tabla === 'rutas'));
});
