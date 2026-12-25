// PQR · vencimiento (plazo.js) y lo guardado sin señal (cola.js). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { venceEl, plazoPqr, porVencer } from '../src/pqr/plazo.js';
import { queHacer, subirCola } from '../src/pqr/cola.js';
import { crearBorradores } from '../src/pqr/borrador.js';
import { sinSubir } from '../src/sin_subir.js';
import { almacen } from './ayuda_base.mjs';

test('vence a los 15 días hábiles, sin sábados, domingos ni festivos', () => {
    assert.equal(venceEl('2026-10-19'), '2026-11-10');   // lunes; en medio, el festivo del 2/11
    assert.equal(venceEl('2026-12-10'), '2027-01-04');   // salta el 25/12 y el 1/1
    assert.equal(venceEl('2026-10-17'), venceEl('2026-10-18'));   // sábado y domingo cuentan desde el lunes
    ['', null, 'ayer', '2026-13-45'].forEach((x) => assert.equal(venceEl(x), ''));
});
test('plazo: cuántos días lleva, cuándo vence y su nivel; cerrado o sin fecha no tiene', () => {
    const p = { fecha_pqr: '2026-12-10', estado: 'abierto' };
    assert.deepEqual([plazoPqr(p, '2026-12-19').texto, plazoPqr(p, '2026-12-19').nivel], ['Lleva 9 días · vence el 04/01', '']);
    assert.equal(plazoPqr(p, '2026-12-30').nivel, 'pronto');
    assert.deepEqual([plazoPqr(p, '2027-01-04').nivel, plazoPqr(p, '2027-01-05').nivel], ['hoy', 'vencido']);
    assert.match(plazoPqr(p, '2027-01-05').texto, /venció el 04\/01$/);
    ['respondido', 'trasladado', 'trasladopoda'].forEach((estado) => assert.equal(plazoPqr({ ...p, estado }, '2026-12-19'), null));
    assert.equal(plazoPqr({ estado: 'abierto' }, '2026-12-19'), null);
    assert.deepEqual([{ fecha_pqr: null }, { fecha_pqr: '2026-12-10' }, { fecha_pqr: '2026-12-01' }].sort(porVencer).map((x) => x.fecha_pqr), ['2026-12-01', '2026-12-10', null]);
});

const nuevo = (id, radicado) => ({ id, nuevo: true, subir: true, fila: { radicado, actualizado: 'x' } });
test('qué hacer: nuevo, repetido, ya subido, y uno que cambió en la base', () => {
    const base = [{ id: 'a', radicado: '441181', actualizado: '1' }];
    assert.equal(queHacer(nuevo('n', '500'), base), 'crear');
    assert.equal(queHacer(nuevo('n', ''), base), 'crear');
    assert.match(queHacer(nuevo('n', 'ID 441181'), base).aviso, /ya existe/);
    assert.equal(queHacer(nuevo('a', '441181'), base), 'ya');
    const ed = (desde, act) => ({ id: 'a', desde, fila: { actualizado: act } });
    assert.equal(queHacer(ed('1', '2'), base), 'actualizar');
    assert.equal(queHacer(ed('0', '1'), base), 'ya');
    assert.match(queHacer(ed('0', '2'), base).aviso, /cambió/);
    assert.match(queHacer({ ...ed('1', '2'), id: 'z' }, base).aviso, /ya no está/);
});
test('con la hora puesta por la base: la edición que sí había llegado no avisa; si otro la cambió, sí', () => {
    const base = [{ id: 'a', radicado: '1', queja: 'Pasto alto', respuesta: null, visita: { fecha: '2026-12-20', zona: 2 }, actualizado: '9' }];
    const ed = (fila) => ({ id: 'a', desde: '1', fila: { actualizado: '2', ...fila } });
    assert.equal(queHacer(ed({ radicado: '1', queja: 'Pasto alto', respuesta: '', visita: { zona: 2, fecha: '2026-12-20' } }), base), 'ya');
    assert.match(queHacer(ed({ radicado: '1', queja: 'Otra cosa' }), base).aviso, /cambió/);
});
test('subir: sale lo que entra, el repetido queda de borrador con aviso y sin señal no se pierde nada', async () => {
    const a = almacen(), b = crearBorradores(a), subidos = [];
    b.poner('n1', { radicado: '500' }, '', { nuevo: true, subir: true });
    b.poner('n2', { radicado: '500' }, '', { nuevo: true, subir: true });   // mismo radicado, los dos sin señal
    b.poner('', { queja: 'sin terminar' }, '', { nuevo: true });
    assert.equal(sinSubir(a).find((x) => x.href === 'pqr.html').texto, '2 PQR');
    let red = true;
    const dep = { base: [], esRed: (e) => e.red, crear: async (f) => { if (red) throw Object.assign(new Error('x'), { red: true }); subidos.push(f); return f; } };
    assert.deepEqual(await subirCola(b, dep), { subidos: 0, avisos: 0, red: true });
    assert.equal(b.lista().filter((x) => x.subir).length, 2);
    red = false;
    const r = await subirCola(b, dep);
    assert.deepEqual([r.subidos, r.avisos, subidos.length], [1, 1, 1]);
    assert.ok(subidos[0].id);
    const queda = b.lista().filter((x) => x.id);
    assert.equal(queda.length, 1); assert.equal(queda[0].subir, false); assert.match(queda[0].aviso, /ya existe/);
    assert.ok(b.de(''), 'el que está sin terminar no se toca');
    assert.equal(sinSubir(a).length, 0);
});
test('subir: si la base lo rechaza queda con el motivo; si se cambió mientras subía no se borra', async () => {
    const b = crearBorradores(almacen());
    b.poner('n1', { radicado: '1' }, '', { nuevo: true, subir: true });
    await subirCola(b, { base: [], esRed: () => false, crear: async () => { throw new Error('dato inválido'); } });
    assert.match(b.de('n1').aviso, /dato inválido/);
    b.poner('n2', { radicado: '2' }, '', { nuevo: true, subir: true });
    const viejo = b.de('n2');
    b.quitarSi({ ...viejo, t: viejo.t - 5 });
    assert.ok(b.de('n2'));
});
