// Informe diario · lo escrito sin señal no se pierde (web/src/diario/dia_pendiente.js). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolverDia } from '../src/diario/dia_pendiente.js';

const A = '2026-12-24T10:00:00.000Z', base = (actividades, actualizado) => ({ actividades, actualizado: actualizado || A });

test('sin nada pendiente manda la base, también si está vacía o no hay fila', () => {
    assert.deepEqual(resolverDia(['vieja'], false, base(['A']), A), { actividades: ['A'], subir: false });
    assert.deepEqual(resolverDia(['vieja'], false, null, ''), { actividades: [], subir: false });
});
test('lo escrito aquí sin señal gana sobre la versión que ya se había visto, y se sube', () => {
    assert.deepEqual(resolverDia(['A', 'NUEVA'], true, base(['A']), A), { actividades: ['A', 'NUEVA'], subir: true });
    assert.deepEqual(resolverDia(['A2'], true, base(['A'], '2026-12-24T10:00:00+00:00'), A).actividades, ['A2']);   // la misma hora escrita distinto
    assert.deepEqual(resolverDia(['NUEVA'], true, null, ''), { actividades: ['NUEVA'], subir: true });
    assert.deepEqual(resolverDia([], true, base(['A']), A).actividades, []);   // se quitaron todas
});
test('si la base cambió en otro equipo, se juntan sin repetir', () => {
    assert.deepEqual(resolverDia(['A', 'MIA'], true, base(['A', 'DEL PC'], '2026-12-24T12:00:00Z'), A).actividades, ['A', 'DEL PC', 'MIA']);
});
test('si se empezó a escribir sin haber visto lo de la base, no se borra lo que había allá', () => {
    assert.deepEqual(resolverDia(['MIA'], true, base(['DEL PC']), '').actividades, ['DEL PC', 'MIA']);
    assert.deepEqual(resolverDia(['MIA'], true, base(['DEL PC'])).actividades, ['DEL PC', 'MIA']);
});
