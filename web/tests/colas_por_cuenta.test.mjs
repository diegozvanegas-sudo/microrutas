// Cada cuenta sube solo lo suyo, y lo que esperó sin señal no pisa algo más nuevo. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLAVE, DUENO, leerColaDe, guardarColaDe, firmarLista, encolar, tomar, fusionar, subirPendientes } from '../src/subsanaciones/cola_visitas.js';
import { CLAVE_EV, dejarEvidencia, leerEvidencias, evidenciasDe, evidenciasSinDestino, subirEvidencias } from '../src/evidencia_cola.js';
import { rutaSuperada, mismaRuta, vistaDe } from '../src/subsanaciones/prerutas.js';
import { anotarRuta, leerRutasPendientes } from '../src/subsanaciones/rutas_pendientes.js';
import { guardarCriticoNuevo, vistaCritico, aFilaCritico } from '../src/mapa/criticos.js';
import { sinSubir, cuentaDe } from '../src/sin_subir.js';
import { crearApi } from '../src/api.js';

function almacen(d = {}) {
    const m = new Map(Object.entries(d).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
    return { get length() { return m.size; }, key: (i) => [...m.keys()][i], getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
const alta = (id, lote, mas = {}) => ({ accion: 'crear', id, registro: { LOTE: lote }, tipo: 'EJECUCIÓN', t: 1, pendiente: true, subiendo: 0, ...mas });
const todas = (a) => JSON.parse(a.getItem(CLAVE));

// ---------- Visitas ----------
test('la visita de Ana no se sube con la cuenta de Beto y sigue ahí cuando Ana vuelve', async () => {
    const a = almacen();
    guardarColaDe(a, 'ana', encolar(leerColaDe(a, 'ana'), alta('LOCAL-1', '10')));
    guardarColaDe(a, 'beto', encolar(leerColaDe(a, 'beto'), alta('LOCAL-2', '20')));
    const enviadas = [], tomada = tomar(leerColaDe(a, 'beto'), 100);
    guardarColaDe(a, 'beto', tomada);
    const r = await subirPendientes(tomada, 100, async (op) => { enviadas.push(op.registro.LOTE); return { registro: { ID: 'SUB-2', LOTE: '20' } }; });
    guardarColaDe(a, 'beto', fusionar(leerColaDe(a, 'beto'), tomada, r.subidas));
    assert.deepEqual(enviadas, ['20']);
    assert.deepEqual(leerColaDe(a, 'ana').map((o) => [o.id, o.pendiente, o.subiendo, o.usuario]), [['LOCAL-1', true, 0, 'ana']]);
    assert.equal(leerColaDe(a, 'beto')[0].usuario, 'beto');   // la firma no se pierde al confirmar
});
test('vaciar la cola propia no borra la ajena, y dos cuentas pueden tener un cambio de la misma visita', () => {
    const a = almacen(), cambio = (obs) => ({ accion: 'actualizar', id: 'SUB-5', registro: { ID: 'SUB-5', OBS: obs }, t: 1 });
    guardarColaDe(a, 'ana', encolar([], cambio('ana')));
    guardarColaDe(a, 'beto', encolar(leerColaDe(a, 'beto'), cambio('beto')));
    assert.equal(todas(a).length, 2);
    guardarColaDe(a, 'beto', []);
    assert.deepEqual(leerColaDe(a, 'ana').map((o) => o.registro.OBS), ['ana']);
});
test('lo guardado antes de la firma es de la cuenta de la copia; sin copia, de quien abre', () => {
    const a = almacen({ [CLAVE]: [alta('LOCAL-1', '10')], [DUENO]: 'ana' });
    assert.equal(leerColaDe(a, 'beto').length, 0);
    assert.equal(leerColaDe(a, 'ana').length, 1);
    firmarLista(a, CLAVE, 'beto');
    a.setItem(DUENO, 'beto');
    assert.deepEqual([leerColaDe(a, 'beto').length, leerColaDe(a, 'ana').length], [0, 1]);
    const b = almacen({ [CLAVE]: [alta('LOCAL-1', '10')] });
    assert.equal(leerColaDe(b, 'beto').length, 1);
});
test('una cola dañada o vacía no rompe', () => {
    const a = almacen({ [CLAVE]: '{mal' });
    assert.deepEqual(leerColaDe(a, 'ana'), []);
    firmarLista(a, CLAVE, 'ana');
    guardarColaDe(a, 'ana', [alta('LOCAL-1', '1')]);
    assert.equal(leerColaDe(a, 'ana').length, 1);
});
test('las fotos de otra persona ni se suben ni se ofrecen para descartar', async () => {
    const a = almacen(), pdf = new Map(), subidos = [];
    const dep = (cuenta) => ({ almacen: a, cuenta, guardarPdf: async (k, v) => pdf.set(k, v), leerPdf: async (k) => pdf.get(k), borrarPdf: async (k) => pdf.delete(k), enEquipo: () => false, espera: () => false,
        visita: () => null, subir: async (b, n) => { subidos.push(n); return { enlace: 'https://x/' + n }; }, actualizar: async (id, c) => ({ ID: id, ...c }) });
    await dejarEvidencia(dep('ana'), { visita: 'SUB-1', nombre: 'ana.pdf', bytes: 'a' }, 1);
    await dejarEvidencia(dep('ana'), { visita: 'LOCAL-9', nombre: 'suelta.pdf', bytes: 'a' }, 2);
    await dejarEvidencia(dep('beto'), { visita: 'SUB-2', nombre: 'beto.pdf', bytes: 'b' }, 3);
    assert.equal(evidenciasSinDestino(dep('beto')).length, 0);
    await subirEvidencias(dep('beto'));
    assert.deepEqual(subidos, ['beto.pdf']);
    assert.deepEqual([leerEvidencias(a).length, evidenciasDe(a, 'ana').length], [2, 2]);
    assert.equal(evidenciasSinDestino(dep('ana'))[0].nombre, 'suelta.pdf');
});
test('el aviso «sin subir» separa lo propio de lo de otra cuenta', () => {
    const a = almacen({ 'sb-x-auth-token': { user: { id: 'beto' } }, [CLAVE]: [alta('LOCAL-1', '1', { usuario: 'ana' }), alta('LOCAL-2', '2', { usuario: 'beto' })], [CLAVE_EV]: [{ id: 'e', usuario: 'ana' }] });
    assert.equal(cuentaDe(a), 'beto');
    assert.deepEqual(sinSubir(a).map((x) => x.texto.slice(0, 32)), ['1 visita', '2 visitas o PDF de otra cuenta: ']);
});
test('las pantallas leen la cola por cuenta, nunca entera', () => {
    for (const f of ['subsanaciones/app.js', 'mapa/rapido.js']) {
        const t = readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
        assert.match(t, /leerColaDe\(localStorage/);
        assert.doesNotMatch(t, /(getItem|setItem|leer|guardarLS)\(CLAVE_COLA/);
        assert.doesNotMatch(t, /leerEvidencias/);
    }
});

// ---------- Pre-ruta ----------
const H = (min) => new Date(Date.UTC(2026, 11, 26, 10, min)).toISOString(), ms = (min) => Date.parse(H(min));
test('pre-ruta: gana la más nueva; el reloj atrasado no pierde si nadie más la tocó', () => {
    assert.equal(rutaSuperada([{ act: H(30) }], { t: ms(10), vista: H(0) }), true);
    assert.equal(rutaSuperada([{ act: H(5) }], { t: ms(10), vista: H(0) }), false);
    assert.equal(rutaSuperada([{ act: H(30) }], { t: ms(10), vista: H(30) }), false);
    assert.equal(rutaSuperada([], { t: ms(10), vista: H(0) }), false);
    assert.equal(rutaSuperada([{ act: '' }], { t: ms(10) }), false);
    assert.equal(vistaDe([{ act: H(1) }, {}, { act: H(9) }, { act: H(3) }]), H(9));
    assert.equal(mismaRuta([{ lote: '1', fecha: '' }], [{ lote: '1' }]), true);
    assert.equal(mismaRuta([{ lote: '1' }, { lote: '2' }], [{ lote: '2' }, { lote: '1' }]), false);
    const a = almacen();
    anotarRuta(a, 'yo', '2', { t: 1, filas: [], paradas: [], vista: H(3) });
    assert.equal(leerRutasPendientes(a, 'yo')['2'].vista, H(3));   // sobrevive al cierre de la página
});
function baseRutas(filas) {
    const b = { guardadas: 0, filtro: null };
    const q = { select: () => q, eq: (k, v) => { b.filtro = [k, v]; return q; }, order: async () => ({ data: filas }) };
    b.from = () => q;
    b.rpc = async (n, d) => { b.guardadas++; return { data: d.paradas.map((p) => ({ cuadrilla: '2', lote: p.lote, actualizado: H(50) })) }; };
    return b;
}
test('guardar_ruta: lo que esperó no pisa algo más nuevo; lo hecho en el momento se guarda sin mirar', async () => {
    const fila = { cuadrilla: '2', lote: '7', fecha_ejecucion: null, orden: 1, actualizado: H(30) }, paradas = [{ lote: '1', fecha: '' }];
    const b = baseRutas([fila]), api = crearApi(b);
    assert.deepEqual(await api.enviar('guardar_ruta', { cuadrilla: 'C2', paradas, espero: { t: ms(10), vista: '' } }), { superada: true, igual: false });
    assert.deepEqual([b.guardadas, b.filtro], [0, ['cuadrilla', '2']]);
    assert.deepEqual(await api.enviar('guardar_ruta', { cuadrilla: '2', paradas: [{ lote: '7', fecha: '' }], espero: { t: ms(10), vista: '' } }), { superada: true, igual: true });
    assert.deepEqual(await api.enviar('guardar_ruta', { cuadrilla: '2', paradas, espero: { t: ms(40), vista: '' } }), { act: H(50) });
    assert.deepEqual(await api.enviar('guardar_ruta', { cuadrilla: '2', paradas }), { act: H(50) });
    assert.equal(b.guardadas, 2);
});

// ---------- Puntos críticos ----------
// Base de una fila. alLeer: lo que otra persona hace justo después de que este equipo la leyó
function baseCritico(fila, alLeer) {
    const b = { fila, from: () => {
        let op = 'leer', datos, cond = {};
        const q = {
            select: () => q, insert: (d) => { op = 'insert'; datos = d; return q; }, update: (d) => { op = 'update'; datos = d; return q; }, eq: (k, v) => { cond[k] = v; return q; }, maybeSingle: () => q,
            then: (ok) => {
                if (op === 'leer') { const r = { data: b.fila ? { ...b.fila } : null }; if (alLeer) { alLeer(b); alLeer = null; } return ok(r); }
                if (op === 'insert') { if (b.fila) return ok({ error: { code: '23505' } }); b.fila = datos; return ok({}); }
                if (!b.fila || b.fila.actualizado !== cond.actualizado) return ok({ data: [] });
                b.fila = { ...b.fila, ...datos }; return ok({ data: [{ id: b.fila.id }] });
            }
        };
        return q;
    } };
    return b;
}
const punto = (nombre, min, mas = {}) => ({ id: 'c:1', nombre, lat: 6.2, lon: -75.5, hora: ms(min), ...mas });
test('punto crítico: gana el más nuevo y se devuelve el que quedó', async () => {
    const b = baseCritico(aFilaCritico(punto('nuevo', 30)));
    const r = await guardarCriticoNuevo(b, punto('viejo', 10, { vista: ms(0) }), 'yo');
    assert.deepEqual([r.ok, r.masNuevo.nombre, b.fila.nombre], [true, 'nuevo', 'nuevo']);
    assert.equal((await guardarCriticoNuevo(b, punto('más nuevo', 40), 'yo')).masNuevo, undefined);
    assert.deepEqual([b.fila.nombre, b.fila.usuario], ['más nuevo', 'yo']);
});
test('punto crítico: nuevo se crea, y con el reloj atrasado se guarda si nadie más lo tocó', async () => {
    const b = baseCritico(null);
    assert.deepEqual(await guardarCriticoNuevo(b, punto('a', 10), 'yo'), { ok: true });
    await guardarCriticoNuevo(b, punto('b', 5, { vista: ms(10) }), 'yo');
    assert.equal(b.fila.nombre, 'b');
    assert.deepEqual([vistaCritico(null, { hora: 7 }), vistaCritico({ vista: 3 }, { hora: 7 }), vistaCritico(null, null)], [7, 3, 0]);
});
test('punto crítico: si otro lo cambia o lo crea en ese instante, se vuelve a comparar', async () => {
    const otro = aFilaCritico(punto('otro', 30));
    for (const antes of [aFilaCritico(punto('base', 0)), null]) {
        const b = baseCritico(antes, (x) => { x.fila = otro; });
        assert.equal((await guardarCriticoNuevo(b, punto('mío', 10), 'yo')).masNuevo.nombre, 'otro');
        assert.equal(b.fila.nombre, 'otro');
    }
});
test('punto crítico: un fallo de red se devuelve para que siga pendiente', async () => {
    const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ error: { message: 'Failed to fetch' }, status: 0 }) };
    const r = await guardarCriticoNuevo({ from: () => q }, punto('a', 1), 'yo');
    assert.deepEqual([r.ok, r.error.message], [false, 'Failed to fetch']);
});
