import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fijarItems } from '../src/subsanaciones/estado.js';
import {
    esLocal, idLocal, esErrorDeRed, encolar, mezclar, confirmar, filaPendiente, pendientes, tomar, subirPendientes, fusionar
} from '../src/subsanaciones/cola_visitas.js';

fijarItems(['PLATEO', 'BORDEO'], []);

function alta(id, obs, t) {
    return {
        accion: 'crear', id: id, tipo: 'EJECUCIÓN', t: t, pendiente: true,
        registro: { MICRORRUTA: 'Z1CC0001', LOTE: '10', 'FECHA DE LA VISITA': '2026-12-23', 'OBSERVACIONES NOVEDADES': obs || '', PLATEO: obs ? 'NO' : 'SI', BORDEO: 'SI', TIPO: 'EJECUCIÓN' }
    };
}

test('cola: un alta sin red queda en la lista con id local y el estado calculado', () => {
    var id = idLocal(1000);
    assert.equal(esLocal(id), true);
    var cola = encolar([], alta(id, '', 1000));
    var m = mezclar([], cola, null);
    assert.equal(m.registros.length, 1);
    assert.equal(m.registros[0].ID, id);
    assert.equal(m.registros[0].ESTADO, 'SIN NOVEDAD');
    assert.equal(m.registros[0].LOCAL, true);
    assert.equal(m.registros[0]['FECHA DE LA VISITA'], '23/12/2026');
    assert.equal(pendientes(m.cola), 1);
    var conNo = filaPendiente(alta(id, 'falta plateo', 1000), '');
    assert.equal(conNo.ESTADO, 'PENDIENTE');
});

test('cola: editar el alta local reemplaza la operación, no agrega otra', () => {
    var id = idLocal(1000);
    var cola = encolar(encolar([], alta(id, '', 1000)), alta(id, 'maleza', 2000));
    assert.equal(cola.length, 1);
    assert.equal(cola[0].t, 2000);
    assert.equal(cola[0].accion, 'crear');
    assert.equal(mezclar([], cola, null).registros[0].ESTADO, 'PENDIENTE');
});

test('cola: borrar un alta local la quita y no deja operación', () => {
    var id = idLocal(1000);
    var cola = encolar(encolar([], alta(id, '', 1000)), { accion: 'eliminar', id: id, t: 3000 });
    assert.equal(cola.length, 0);
    assert.equal(mezclar([{ ID: id, LOCAL: true }], cola, null).registros.length, 0);
});

test('cola: una actualización hecha después de salir la lectura no la pisa la base', () => {
    var servidor = [{ ID: 'SUB-00001', LOTE: '10', ESTADO: 'PENDIENTE', PLATEO: 'NO', BORDEO: 'SI', 'OBSERVACIONES NOVEDADES': 'vieja', 'FECHA DE LA VISITA': '23/12/2026' }];
    var cola = encolar([], {
        accion: 'actualizar', id: 'SUB-00001', t: 5000, tipo: 'EJECUCIÓN',
        registro: { ID: 'SUB-00001', LOTE: '10', PLATEO: 'SI', BORDEO: 'SI', 'OBSERVACIONES NOVEDADES': '', 'FECHA DE LA VISITA': '23/12/2026', TIPO: 'EJECUCIÓN' }
    });
    var vieja = mezclar(servidor, cola, 4000);
    assert.equal(vieja.registros.length, 1);
    assert.equal(vieja.registros[0].ESTADO, 'SUBSANADO');
    assert.equal(vieja.registros[0].LOCAL, true);
    assert.equal(pendientes(vieja.cola), 1);
});

test('cola: al confirmar el alta, el id local se cambia por el de la base', () => {
    var id = idLocal(1000);
    var cola = confirmar(encolar([], alta(id, '', 1000)), id, { ID: 'SUB-00009', LOTE: '10', ESTADO: 'SIN NOVEDAD', 'FECHA DE LA VISITA': '23/12/2026' });
    assert.equal(cola[0].pendiente, false);
    assert.equal(cola[0].id, 'SUB-00009');
    var enCamino = mezclar([], cola, 1000);
    assert.equal(enCamino.registros[0].ID, 'SUB-00009');
    assert.equal(enCamino.registros[0].LOCAL, undefined);
    var fresca = mezclar([{ ID: 'SUB-00009', ESTADO: 'SIN NOVEDAD' }], cola, 2000);
    assert.equal(fresca.cola.length, 0);
    assert.equal(fresca.registros[0].ID, 'SUB-00009');
});

test('cola: un error de la base no es de red; uno de fetch sí', () => {
    assert.equal(esErrorDeRed({ red: false, message: 'No existe el registro SUB-1' }), false);
    assert.equal(esErrorDeRed({ name: 'TypeError', message: 'Failed to fetch' }), true);
    assert.equal(esErrorDeRed({ message: 'JWT expired' }), false);
});

test('cola: subir confirma la que sale bien y deja pendiente la que la base rechaza', async () => {
    var id = idLocal(1000);
    var cola = tomar(encolar([], alta(id, '', 1000)), 50);
    assert.equal(cola[0].subiendo, 50);
    var ocupada = tomar(cola, 60);
    assert.equal(ocupada[0].subiendo, 50);
    var res = await subirPendientes(cola, 50, async function () {
        return { registro: { ID: 'SUB-00002', ESTADO: 'SIN NOVEDAD' } };
    });
    assert.equal(res.subidas[0].ok, true);
    assert.equal(res.cola[0].id, 'SUB-00002');
    assert.equal(res.cola[0].pendiente, false);

    var mala = tomar(encolar([], { accion: 'actualizar', id: 'SUB-00003', t: 9, registro: { ID: 'SUB-00003' } }), 70);
    var rej = await subirPendientes(mala, 70, async function () { throw { red: false, message: 'No existe el registro SUB-00003' }; });
    assert.equal(rej.subidas[0].ok, false);
    assert.equal(rej.subidas[0].red, false);
    assert.equal(rej.cola[0].pendiente, true);
    assert.equal(rej.cola[0].registro.ID, 'SUB-00003');
});

test('cola: subir no borra lo que el mapa u otra pestaña dejó mientras tanto (F-003)', () => {
    const a = { accion: 'crear', id: 'LOCAL-1', registro: { LOTE: '1' }, t: 10, pendiente: true, subiendo: 50 };
    const b = { accion: 'crear', id: 'LOCAL-2', registro: { LOTE: '2' }, t: 20, pendiente: true, subiendo: 0 };
    const q = fusionar([a, b], [a], [{ id: 'LOCAL-1', ok: true, registro: { ID: 'SUB-9', LOTE: '1' } }]);
    assert.deepEqual(q.map((o) => [o.id, o.pendiente]), [['SUB-9', false], ['LOCAL-2', true]]);
    // Sin señal: la que se intentó queda libre para el próximo intento
    assert.equal(fusionar([a, b], [a], [{ id: 'LOCAL-1', ok: false, red: true }])[0].subiendo, 0);
});

test('cola: lo que se corrige o se borra mientras sube sigue pendiente, con el id de la base', () => {
    const enviada = { accion: 'crear', id: 'LOCAL-1', registro: { LOTE: '1', OBS: 'vieja' }, t: 10, pendiente: true, subiendo: 50 };
    const ok = [{ id: 'LOCAL-1', ok: true, registro: { ID: 'SUB-9', LOTE: '1' } }];
    const q = fusionar([{ ...enviada, registro: { LOTE: '1', OBS: 'nueva' }, t: 11, subiendo: 0 }], [enviada], ok);
    assert.deepEqual([q[0].accion, q[0].id, q[0].pendiente, q[0].registro.OBS], ['actualizar', 'SUB-9', true, 'nueva']);
    // Una de la base que se borró mientras subía su cambio: se borra después
    const cambio = { accion: 'actualizar', id: 'SUB-3', registro: {}, t: 10, pendiente: true, subiendo: 50 };
    const borrada = fusionar([{ accion: 'eliminar', id: 'SUB-3', t: 12, pendiente: true, subiendo: 0 }], [cambio], [{ id: 'SUB-3', ok: true, registro: { ID: 'SUB-3' } }]);
    assert.deepEqual([borrada[0].accion, borrada[0].id, borrada[0].pendiente], ['eliminar', 'SUB-3', true]);
    // Una que ya no está en la cola no vuelve a aparecer
    assert.deepEqual(fusionar([], [enviada], ok), []);
});
