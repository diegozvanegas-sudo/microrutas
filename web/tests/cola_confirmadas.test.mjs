// Lo que se hace sobre una visita que la cola ya subió (o está subiendo) no puede crear otra ni perderse. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { encolar, fusionar, tomar, subirPendientes, mezclar, pendientes, idReal, enVuelo, opDe, quedaPorSubir } from '../src/subsanaciones/cola_visitas.js';
import { crearApi } from '../src/api.js';

function base() {
    const visitas = [];
    let n = 0;
    return { visitas, auth: { getUser: async () => ({ data: { user: { id: 'yo', email: 'yo@ejemplo.invalid' } } }) }, from(tabla) {
        const f = []; let nueva = null, cambia = null, borra = false;
        const correr = () => {
            if (tabla === 'items') return { data: [{ tipo: 'EJECUCION', nombre: 'PLATEO', activo: true }], error: null };
            if (nueva) {
                if (nueva.clave && visitas.some((v) => v.clave === nueva.clave)) return { data: null, error: { code: '23505', message: 'duplicate key visitas_clave' } };
                const v = { id: 'SUB-' + (++n), creado_por: 'yo', ...nueva }; visitas.push(v); return { data: [v], error: null };
            }
            const hay = visitas.filter((v) => f.every((g) => g(v)));
            if (cambia) hay.forEach((v) => Object.assign(v, cambia));
            if (borra) hay.forEach((v) => visitas.splice(visitas.indexOf(v), 1));
            return { data: hay, error: null };
        };
        const una = async () => { const r = correr(); return Array.isArray(r.data) ? { ...r, data: r.data[0] || null } : r; };
        const q = { select: () => q, order: () => q, range: () => q, gte: () => q, insert: (x) => { nueva = x; return q; }, update: (x) => { cambia = x; return q; }, delete: () => { borra = true; return q; },
            eq: (c, v) => { f.push((r) => String(r[c]) === String(v)); return q; }, single: una, maybeSingle: una, then: (ok, mal) => Promise.resolve(correr()).then(ok, mal) };
        return q;
    } };
}
// Como lo envían Subsanaciones y el mapa
const enviar = (api) => (op) => op.accion === 'eliminar' ? api.enviar('eliminar', { id: op.id }).then(() => ({}))
    : op.accion === 'actualizar' ? api.enviar('actualizar', { id: op.id, registro: op.registro }) : api.enviar('crear', { registro: op.registro, tipo: 'EJECUCIÓN', unaVez: true });
let reloj = 1000;
// Una subida. «mientras» cambia la cola guardada mientras la base todavía no responde
async function subir(cola, api, mientras) {
    const marca = ++reloj * 100000, tomada = tomar(cola, marca);
    let actual = tomada, hecho = false;
    const r = await subirPendientes(tomada, marca, async (op) => {
        const d = await enviar(api)(op);
        if (mientras && !hecho) { hecho = true; actual = mientras(actual); }
        return d;
    });
    return fusionar(actual, tomada, r.subidas);
}
// Sube hasta que no quede nada (una edición hecha mientras subía sale en la vuelta siguiente)
async function vaciar(cola, api) { for (let i = 0; i < 3 && pendientes(cola); i++) cola = await subir(cola, api); return cola; }
const reg = (extra) => ({ LOTE: '8', 'FECHA DE LA VISITA': '24/12/2026', PLATEO: 'NO', ...extra });
const op = (accion, id, extra) => ({ accion, id, registro: accion === 'eliminar' ? undefined : reg({ ID: id, ...extra }), tipo: 'EJECUCIÓN', t: ++reloj });
const alta = (extra) => encolar([], op('crear', 'LOCAL-1', extra));
const resumen = (b) => b.visitas.map((v) => [v.id, v.observaciones || '', v.respuestas.PLATEO]);
async function subida(extra) { const b = base(), api = crearApi(b); return { b, api, cola: await subir(alta(extra), api) }; }

test('corregir sin señal una visita que la cola ya subió: se actualiza esa, no se crea otra (dos veces seguidas)', async () => {
    const { b, api, cola } = await subida();
    let c = await vaciar(encolar(cola, op('actualizar', 'SUB-1', { 'OBSERVACIONES NOVEDADES': 'primera' })), api);
    assert.deepEqual(resumen(b), [['SUB-1', 'primera', 'NO']]);
    c = await vaciar(encolar(c, op('actualizar', 'SUB-1', { 'OBSERVACIONES NOVEDADES': 'segunda' })), api);
    assert.deepEqual(resumen(b), [['SUB-1', 'segunda', 'NO']]);
});

test('subsanar sin señal una visita ya subida no deja la vieja pendiente', async () => {
    const { b, api, cola } = await subida();
    await vaciar(encolar(cola, op('actualizar', 'SUB-1', { PLATEO: 'SI' })), api);
    assert.deepEqual(resumen(b), [['SUB-1', '', 'SI']]);
});

test('eliminar una visita recién subida borra la de la base, con el número nuevo o con el LOCAL- de la pantalla', async () => {
    for (const id of ['SUB-1', 'LOCAL-1']) {
        const { b, api, cola } = await subida();
        await vaciar(encolar(cola, op('eliminar', id)), api);
        assert.deepEqual(resumen(b), [], id);
    }
});

test('corregir con el LOCAL- que sigue en pantalla usa el número de la base', async () => {
    const { b, api, cola } = await subida();
    const c = encolar(cola, op('actualizar', 'LOCAL-1', { 'OBSERVACIONES NOVEDADES': 'desde la pantalla vieja' }));
    assert.equal(c.find((x) => x.pendiente).id, 'SUB-1');
    await vaciar(c, api);
    assert.deepEqual(resumen(b), [['SUB-1', 'desde la pantalla vieja', 'NO']]);
});

test('editar mientras el alta se está subiendo: ni duplica ni se pierde la edición', async () => {
    const b = base(), api = crearApi(b);
    let c = await subir(alta(), api, (x) => encolar(x, op('crear', 'LOCAL-1', { 'OBSERVACIONES NOVEDADES': 'durante' })));
    await vaciar(c, api);
    assert.deepEqual(resumen(b), [['SUB-1', 'durante', 'NO']]);
});

test('eliminar mientras el alta se está subiendo: también se borra de la base', async () => {
    const b = base(), api = crearApi(b);
    let c = await subir(alta(), api, (x) => encolar(x, op('eliminar', 'LOCAL-1')));
    assert.deepEqual(mezclar([], c, null).registros, [], 'no vuelve a salir en la lista');
    c = await vaciar(c, api);
    assert.deepEqual([resumen(b), pendientes(c)], [[], 0]);
});

test('eliminar un alta que se envió y perdió la respuesta: la borra; una que nunca se envió, ni sale de aquí', async () => {
    const b = base(), api = crearApi(b);
    const marca = 5, tomada = tomar(alta(), marca);
    await enviar(api)(tomada[0]);   // entró, pero la respuesta no llegó
    const r = await subirPendientes(tomada, marca, async () => { throw new TypeError('Failed to fetch'); });
    await vaciar(encolar(fusionar(tomada, tomada, r.subidas), op('eliminar', 'LOCAL-1')), api);
    assert.deepEqual(resumen(b), []);
    assert.deepEqual(encolar(alta(), op('eliminar', 'LOCAL-1')), []);
});

test('colas guardadas con la forma vieja: confirmada como «crear», o ya corregida como alta sin identificador', async () => {
    for (const pendiente of [false, true]) {
        const b = base(), api = crearApi(b);
        await api.enviar('crear', { registro: reg(), tipo: 'EJECUCIÓN' });
        const vieja = [{ accion: 'crear', id: 'SUB-1', idLocal: 'LOCAL-1', registro: reg({ ID: 'SUB-1', 'OBSERVACIONES NOVEDADES': 'vieja' }), tipo: 'EJECUCIÓN', t: 1, pendiente, subiendo: 0 }];
        await vaciar(pendiente ? vieja : encolar(vieja, op('actualizar', 'SUB-1', { 'OBSERVACIONES NOVEDADES': 'vieja' })), api);
        assert.deepEqual(resumen(b), [['SUB-1', 'vieja', 'NO']], 'pendiente ' + pendiente);
    }
});

test('el mapa: una subida que se rechaza no traba las siguientes del mismo punto', async () => {
    const t = readFileSync(new URL('../mapa_rapido.html', import.meta.url), 'utf8');
    const unaALaVez = new Function(/var enCamino = \{\};\s*function unaALaVez\([^\n]*/.exec(t)[0] + '\nreturn unaALaVez;')();
    const primera = unaALaVez('pc:1', () => Promise.reject(new Error('x')));
    await assert.rejects(primera);
    assert.equal(await unaALaVez('pc:1', () => 'sigue'), 'sigue');
});

test('lo que miran las pantallas: número real, si va en camino y si hay que dar otra vuelta', async () => {
    const { cola } = await subida();
    assert.equal(idReal(cola, 'LOCAL-1'), 'SUB-1');
    assert.equal(idReal(cola, 'SUB-9'), 'SUB-9');
    const tomada = tomar(alta(), 100000);
    assert.equal(enVuelo(opDe(tomada, 'LOCAL-1'), 100001), true);
    assert.equal(enVuelo(opDe(tomada, 'LOCAL-1'), 100000 + 20000), false);
    assert.equal(enVuelo(opDe(encolar(tomada, op('crear', 'LOCAL-1')), 'LOCAL-1'), 100001), true, 'corregirla no la suelta');
    assert.equal(enVuelo(undefined, 1), false);
    assert.equal(quedaPorSubir(alta(), [{ ok: true }]), true);
    assert.equal(quedaPorSubir(alta(), [{ ok: false }]), false);
    assert.equal(quedaPorSubir(alta(), []), false);
    assert.equal(quedaPorSubir(cola, [{ ok: true }]), false);
});

test('si la base rechaza el alta de una que ya se había eliminado, no queda nada en la cola', () => {
    const tomada = tomar(alta(), 100000), borrada = encolar(tomada, op('eliminar', 'LOCAL-1'));
    assert.deepEqual(fusionar(borrada, tomada, [{ id: 'LOCAL-1', ok: false, red: false, error: { message: 'Fecha no válida' } }]), []);
    assert.equal(fusionar(borrada, tomada, [{ id: 'LOCAL-1', ok: false, red: true, error: { message: 'Failed to fetch' } }]).length, 1);
});

// app.js y rapido.js son un solo cierre cada uno: una función propia con el mismo nombre tapa lo importado sin avisar
test('las pantallas no tapan con nombres propios lo que importan de la cola', () => {
    for (const f of ['subsanaciones/app.js', 'mapa/rapido.js']) {
        const t = readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
        const nombres = /import \{([^}]*)\} from '[^']*cola_visitas\.js'/.exec(t)[1].split(',').map((n) => n.trim().split(/\s+as\s+/).pop());
        for (const n of nombres) assert.doesNotMatch(t, new RegExp('(function|var|let|const)\\s+' + n + '\\b'), f + ': ' + n);
    }
});
