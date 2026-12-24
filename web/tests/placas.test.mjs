// Direcciones en su sitio con las placas oficiales (public/js/placas.js + data/rapido/placas/), sin red.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { leerDatos } from '../src/subsanaciones/lotegps.js';

const PUB = new URL('../public/', import.meta.url);
const leer = (r) => fs.readFileSync(new URL(r, PUB), 'utf8');
const CAJA = [6.1, -75.75, 6.45, -75.45];

// conSenal: false = los archivos de placas no bajan. placas: false = página que no carga js/placas.js (PQR, Descuentos…)
function motor({ placas = true, conSenal = true } = {}) {
    const guardado = {}, pedidos = [];
    const ctx = {
        localStorage: { getItem: (k) => guardado[k] ?? null, setItem: (k, v) => { guardado[k] = v; } },
        fetch: () => Promise.reject(new Error('sin red')), setTimeout: () => 0, AbortController,
        document: {
            createElement: () => ({ remove() {} }),
            head: { appendChild: (s) => queueMicrotask(() => {
                pedidos.push(s.src);
                if (!conSenal || !fs.existsSync(new URL(s.src, PUB))) return s.onerror();
                vm.runInContext(leer(s.src), ctx); s.onload();
            }) }
        }
    };
    ctx.window = ctx;
    ctx.crucesCalles = leerDatos(leer('data/rapido/cruces.js'));
    vm.createContext(ctx);
    vm.runInContext(leer('js/direcciones.js'), ctx);
    if (placas) vm.runInContext(leer('js/placas.js'), ctx);
    const ubicar = (t) => ctx.ubicarDireccion(ctx.leerDireccion(t), CAJA, () => true);
    return { ubicar, pedidos, ctx };
}
const metros = (c, lat, lng) => Math.hypot((c.lat - lat) * 110574, (c.lng - lng) * 110650);
const m = motor();

test('placas: la dirección cae en su placa oficial, se escriba como se escriba', async () => {
    for (const t of ['CL 80B # 90A-36', 'Calle 80 B No. 90 A - 36', 'cl 80b 90a 36 AURES']) {
        const c = await m.ubicar(t);
        assert.ok(metros(c, 6.288784, -75.590085) < 2, t);
        assert.equal(c.exacta, true);
    }
    assert.ok(metros(await m.ubicar('CR 23 # 101C-27'), 6.290093, -75.538441) < 2);
});

test('placas: no se va a Bello ni a Itagüí cuando el mismo cruce existe allá', async () => {
    const antes = await motor({ placas: false }).ubicar('CR 49 # 69-60'), ahora = await m.ubicar('CR 49 # 69-60');
    assert.ok(metros(antes, ahora.lat, ahora.lng) > 5000);
    assert.ok(metros(ahora, 6.2665, -75.5605) < 1500);
});

test('placas: «sur» escrito o no', async () => {
    const a = await m.ubicar('CL 10 SUR # 50FF-28'), b = await m.ubicar('CL 10 # 50FF-28');
    assert.ok(a && b && a.lat < 6.22);
    assert.ok(metros(a, b.lat, b.lng) < 2);
});

test('placas: una que no existe queda entre sus vecinas y no se dice exacta', async () => {
    const c = await m.ubicar('CL 80C # 90A-45'), a = await m.ubicar('CL 80C # 90A-43');
    assert.ok(!c.exacta);
    assert.match(c.aprox, /entre las placas 43 y 49/);
    assert.ok(metros(c, a.lat, a.lng) < 10);
    const fin = await m.ubicar('CL 80C # 90A-999');
    assert.match(fin.aprox, /la más cercana/);
});

test('placas: si falta la placa, no salta a la misma vía «este», «sur» o diagonal', async () => {
    for (const [falta, vecina] of [['CL 48 # 54-108', 'CL 48 # 54-84'], ['CL 10 # 48-7', 'CL 10 # 48-85']]) {
        const c = await m.ubicar(falta), v = await m.ubicar(vecina);
        assert.equal(v.exacta, true);
        assert.ok(!c.exacta && metros(c, v.lat, v.lng) < 150, falta);
    }
});

test('placas: solo dice «otro municipio» si la vía no tiene ninguna placa en Medellín', async () => {
    const c = await m.ubicar('CL 33 # 87A-10').catch(() => null);
    assert.ok(!c || !/municipio/.test(c.aprox));
    const buscar = (t) => m.ctx.placasOficiales.buscar(m.ctx.leerDireccion(t));
    assert.equal((await buscar('CL 33 # 87A-10')).existe, true);
    assert.equal((await buscar('CQ 99 # 5-10')).existe, false);
});

test('placas: solo el cruce, sin placa, usa el de Medellín', async () => {
    const c = await m.ubicar('Carrera 49 con calle 69'), p = await m.ubicar('CR 49 # 69-60');
    assert.ok(metros(c, p.lat, p.lng) < 250);
    assert.match(c.aprox, /cruce/);
});

test('placas: una vía que no es de Medellín avisa; sin señal o sin js/placas.js todo sigue por cruces', async () => {
    const solo = motor({ placas: false }), sinSenal = motor({ conSenal: false }), t = 'CR 38 # 91-83';
    const viejo = await solo.ubicar(t), caido = await sinSenal.ubicar(t);
    assert.equal(solo.pedidos.length, 0);
    assert.deepEqual({ ...caido }, { ...viejo });
    // Sin señal no queda marcada: al volver la señal se pide otra vez
    const n = sinSenal.pedidos.length;
    await sinSenal.ubicar(t);
    assert.ok(sinSenal.pedidos.length > n);
    // Una respuesta aproximada ya guardada en el equipo no le gana a la placa oficial
    m.ctx.localStorage.setItem('direcciones_cache', JSON.stringify({ 'Calle 80B # 90A-36': { lat: 6.33, lng: -75.55, aprox: 'aproximada' } }));
    assert.equal((await m.ubicar('CL 80B # 90A-36')).exacta, true);
});

test('placas: los mapas, PQR, Descuentos y «Ubicar direcciones» cargan js/placas.js', () => {
    assert.match(fs.readFileSync(new URL('../src/subsanaciones/ubicar_ui.js', import.meta.url), 'utf8'), /cargarScript\('js\/placas\.js'\)/);
    for (const p of ['mapa_rapido.html', 'manto_verde.html', 'pqr.html', 'descuentos.html'])
        assert.match(fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8'), /js\/direcciones\.js"><\/script>\s*<script src="js\/placas\.js"/);
});
