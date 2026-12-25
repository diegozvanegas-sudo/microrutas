// 🔔 Avisos en el celular: texto, activar y quitar. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textoAviso } from '../../supabase/functions/avisos/texto.js';
import { sePuede, estadoAvisos, activarAvisos, quitarAvisos, llaveABytes } from '../src/avisos.js';

test('avisos: solo cantidades, bien escritas, y nada si no hay pendientes', () => {
    assert.equal(textoAviso({ visitas: 3, pqr: 1, recordatorios: 1 }), 'Tiene 1 recordatorio para hoy, 3 visitas por subsanar y 1 PQR abierto.');
    assert.equal(textoAviso({ visitas: '1', pqr: 0, recordatorios: null }), 'Tiene 1 visita por subsanar.');
    assert.equal(textoAviso({ visitas: 0, pqr: 0, recordatorios: 0 }), '');
});
function banco({ permiso = 'granted', error = null } = {}) {
    const b = { filas: [], sus: null };
    const nueva = (o) => (b.sus = { endpoint: 'https://push/1', opciones: o, toJSON: () => ({ keys: { p256dh: 'p', auth: 'a' } }), unsubscribe: async () => { b.sus = null; } });
    const reg = { pushManager: { getSubscription: async () => b.sus, subscribe: async (o) => nueva(o) } };
    b.dep = { llave: 'BAAB', w: { navigator: { serviceWorker: { getRegistration: async () => reg } }, PushManager: 1, Notification: { requestPermission: async () => permiso } },
        supabase: { from: () => ({ insert: async (f) => { if (!error) b.filas.push(f); return { error }; }, select: () => ({ eq: (_, d) => ({ limit: async () => ({ data: b.filas.filter((f) => f.direccion === d) }) }) }), delete: () => ({ eq: async (_, d) => { b.filas = b.filas.filter((f) => f.direccion !== d); return {}; } }) }) } };
    return b;
}
test('avisos: activar, ver el estado y quitar', async () => {
    const b = banco();
    assert.equal(await estadoAvisos(b.dep), 'apagado');
    await activarAvisos(b.dep);
    assert.deepEqual([await estadoAvisos(b.dep), b.filas[0], b.sus.opciones.userVisibleOnly], ['activo', { direccion: 'https://push/1', p256dh: 'p', auth: 'a' }, true]);
    await quitarAvisos(b.dep);
    assert.deepEqual([b.filas.length, b.sus, await estadoAvisos(b.dep)], [0, null, 'apagado']);
});
test('avisos: sin permiso o si la base falla no queda nada a medias; sin llave no se ofrecen', async () => {
    await assert.rejects(activarAvisos(banco({ permiso: 'denied' }).dep), /permiso/);
    const b = banco({ error: { code: '23505' } });
    await assert.rejects(activarAvisos(b.dep), /otra cuenta/);
    assert.equal(b.sus, null);
    b.sus = { endpoint: 'https://push/1' };   // sin la 0051 la base responde que la tabla no existe
    b.dep.supabase = { from: () => ({ select: () => ({ eq: () => ({ limit: async () => ({ data: null, error: { code: 'PGRST205' } }) }) }) }) };
    assert.equal(await estadoAvisos(b.dep), 'no');
    assert.equal(sePuede(b.dep.w, ''), false);
    assert.equal(sePuede({ navigator: {} }, 'BAAB'), false);
    assert.deepEqual([...llaveABytes('BAAB')], [4, 0, 1]);
});
