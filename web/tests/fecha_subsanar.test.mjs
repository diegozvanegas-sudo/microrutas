// ✓ Subsanar desde la lista: pide la fecha en que se ejecutó. Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revisarFecha, pedirFecha } from '../src/subsanaciones/fecha_subsanar.js';
import { hoy, aTexto } from '../src/subsanaciones/util.js';

test('la fecha: obligatoria, real, no futura y no antes de la visita', () => {
    const h = '2026-12-28';
    assert.deepEqual(revisarFecha('2026-12-26', h, '20/12/2026'), { fecha: '26/12/2026' });
    assert.deepEqual(revisarFecha(h, h, '28/12/2026'), { fecha: '28/12/2026' });   // hoy y el mismo día de la visita
    assert.deepEqual(revisarFecha('2026-12-01', h, ''), { fecha: '01/12/2026' });
    for (const mala of ['', undefined, '2026-02-31']) assert.match(revisarFecha(mala, h, '').error, /Elija/);
    assert.match(revisarFecha('2026-12-29', h, '').error, /futura/);
    assert.match(revisarFecha('2026-12-19', h, '20/12/2026').error, /20\/12\/2026/);
});

test('la ventana: abre vacía, no sigue sin fecha y cancelar no devuelve nada', async () => {
    const els = {}, el = (id) => els[id] || (els[id] = { value: 'viejo', textContent: '', focus() {} });
    const d = Object.assign(el('dlg-fecha-sub'), { open: false, showModal() { this.open = true; }, close() { this.open = false; } });
    globalThis.document = { getElementById: el };
    const enviar = () => els['fs-form'].onsubmit({ preventDefault() {} });
    try {
        const p = pedirFecha({ titulo: 'a', boton: 'b', visita: '' });
        assert.equal(els['fs-fecha'].value, '');
        enviar();
        assert.ok(d.open && els['fs-error'].textContent);
        els['fs-hoy'].onclick(); enviar();
        assert.equal(await p, aTexto(hoy()));
        const q = pedirFecha({ titulo: 'a', boton: 'b' });
        assert.equal(els['fs-fecha'].value, '');
        els['fs-no'].onclick();
        assert.equal(await q, '');
        const e = pedirFecha({ titulo: 'a', boton: 'b' });
        d.open = false; d.onclose();   // Esc
        assert.equal(await e, '');
    } finally { delete globalThis.document; }
});
