// Pruebas de la sesión guardada: entre varias copias se usa la más reciente.
// Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sesionMasReciente, borrarCopiasPersonales } from '../src/almacen.js';
import { cerrarSesion } from '../src/sesion.js';

const vieja = JSON.stringify({ refresh_token: 'a', expires_at: 100 });
const nueva = JSON.stringify({ refresh_token: 'b', expires_at: 200 });

test('sesión: gana la que vence más tarde, venga de donde venga', () => {
    assert.equal(sesionMasReciente([vieja, nueva]), nueva);
    assert.equal(sesionMasReciente([nueva, vieja]), nueva);
    assert.equal(sesionMasReciente([undefined, null, vieja, nueva, null]), nueva);
});
test('sesión: sin copias no hay nada', () => {
    assert.equal(sesionMasReciente([undefined, null]), null);
});
test('sesión: los valores que no son JSON se devuelven igual', () => {
    assert.equal(sesionMasReciente([null, 'verificador-pkce']), 'verificador-pkce');
});

const caja = (o) => { const m = new Map(Object.entries(o)); return { m, getItem: (k) => m.has(k) ? m.get(k) : null, removeItem: (k) => m.delete(k) }; };
test('Salir borra las copias con datos personales y deja lo que falta por subir', async () => {
    const quedan = ['pqr_borradores', 'subsanaciones_visitas_cola', 'subsanaciones_rutas_pendientes', 'subsanaciones_cache_usuario', 'revisiones_cola', 'evidencias_cola', 'mapa_sn_cola', 'rapido_defecto'];
    const c = caja(Object.fromEntries(['pqr_cache', 'subsanaciones_cache', 'revisiones_cache', 'informes_cache', 'contrato_cache', 'drive_token', ...quedan].map((k) => [k, '{}']))), respaldo = [];
    await borrarCopiasPersonales(c, async (k) => { respaldo.push(k); });
    assert.deepEqual([...c.m.keys()].sort(), quedan.sort());
    assert.deepEqual(respaldo, ['revision:revisiones_cache', 'revision:revisiones_marca']);
});
test('Salir conserva el informe escrito sin señal, y no se frena si el respaldo falla o no responde', async () => {
    const c = caja({ informes_cache: '[1]', informes_sin_subir: '{"2026-12-24":true}', pqr_cache: 'x' });
    await borrarCopiasPersonales(c, () => Promise.reject(new Error('bloqueado')));
    assert.deepEqual([...c.m.keys()], ['informes_cache', 'informes_sin_subir']);
    await borrarCopiasPersonales(c, () => new Promise(() => {}));
});
test('Salir borra también recordatorios y datos del correo; los requerimientos, solo si todos están en la base', async () => {
    const con = async (filas) => { const c = caja({ lotes_recordatorios_cache: '[]', desc_correo: '{}', req_historial: JSON.stringify(filas) }); await borrarCopiasPersonales(c, async () => {}); return [...c.m.keys()]; };
    assert.deepEqual(await con([{ visto: '2026-12-24' }]), []);
    assert.deepEqual(await con([{ visto: '2026-12-24' }, { visto: '2026-12-24', pendiente: true }]), ['req_historial'], 'corregido sin subir');
    assert.deepEqual(await con([{ radicado: 'x' }]), ['req_historial'], 'nunca subió');
});
test('Salir sin señal cierra la sesión de este equipo aunque el servidor no conteste', async () => {
    const antes = ['localStorage', 'location'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
    const pone = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
    const c = caja({}); c.setItem = (k, v) => c.m.set(k, String(v));
    let recargas = 0;
    try {
        pone('localStorage', c); pone('location', { reload: () => { recargas++; } });
        for (const signOut of [async () => ({ error: new Error('sin señal') }), async () => { throw new Error('sin señal'); }]) {
            c.setItem('sb-x-auth-token', '{"user":{"id":"1"}}');
            await cerrarSesion({ auth: { storageKey: 'sb-x-auth-token', signOut } });
            assert.equal(c.getItem('sb-x-auth-token'), null);
        }
        assert.equal(recargas, 2);
    } finally { antes.forEach(([k, d]) => { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }); }
});
