// Guardar un descuento no borra del almacenamiento lo que no se ha terminado de traer, falló al traerse o no se pudo reemplazar.
// Corre las funciones reales de la página con dobles de la base y del almacenamiento
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { metaDeMedios, rutasDe, sobrantes, contarFotos } from '../src/descuentos/fotosguardadas.js';

const pagina = readFileSync(new URL('../src/descuentos/main.js', import.meta.url), 'utf8').replace(/\r/g, '');
function fn(nombre) {
    const m = new RegExp('^(async )?function ' + nombre + '\\(', 'm').exec(pagina), r = pagina.slice(m.index);
    return r.slice(0, r.indexOf('\n}') + 2);
}
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const FILA = () => ({ mr: 'Z1', fotos: [{ ruta: 'f1', pie: '' }], imgActual: 'actual', imgDescontar: 'descontar' });

// bajar(ruta) → true si llega. Devuelve la página con el documento guardado abierto
function abrir(bajar) {
    const borradas = [], guardados = [], els = {};
    const $ = (id) => els[id] || (els[id] = { textContent: '', disabled: false });
    const fotosBase = { bajar: async (r) => ((await bajar(r)) ? { arrayBuffer: async () => new ArrayBuffer(1) } : null), borrar: async (l) => { borradas.push(...l); } };
    const guardado = { guardar: async (x) => { guardados.push(JSON.parse(JSON.stringify(x.filas))); return { donde: 'base', lista: [] }; } };
    const api = new Function('$', 'fotosBase', 'guardado', 'metaDeMedios', 'rutasDe', 'sobrantes', 'contarFotos', 'fila',
        `var d = { id: 'A', filas: [fila] }, medios = [{ fotos: [] }], historial = [{ id: 'A', filas: [JSON.parse(JSON.stringify(fila))] }], vezFotos = 0, guardandoDoc = false, BORRADOR = 'b';
        var URL = { createObjectURL: () => 'blob:y' };
        function leerForm() {} function toast() {} function plural(n) { return n; } function donde() {} function guardar() {} function tipo() { return { nombre: 'x' }; }
        function pintarMedios() {} function textoError(e) { return e.message; }
        var subirMedios = async () => null;
        ${fn('volverAlMapa')}
        ${fn('cargarFotosGuardadas')}
        ${fn('guardarHistorial')}
        return { volverAlMapa, cargarFotosGuardadas, guardarHistorial, medio: () => medios[0], poner: (k, v) => { medios[0][k] = v; } };`)(
        $, fotosBase, guardado, metaDeMedios, rutasDe, sobrantes, contarFotos, FILA());
    return { api, borradas, guardados };
}
const intacto = (p) => {
    assert.deepEqual(p.borradas, [], 'no se borra nada del almacenamiento');
    const f = p.guardados.at(-1)[0];
    assert.deepEqual([f.imgActual, f.imgDescontar, f.fotos.map((x) => x.ruta)], ['actual', 'descontar', ['f1']]);
};

test('guardar mientras las imágenes aún llegan conserva sus rutas', async () => {
    const p = abrir(async () => { await espera(20); return true; });
    const carga = p.api.cargarFotosGuardadas();
    await p.api.guardarHistorial();
    intacto(p);
    await carga;
    await p.api.guardarHistorial();
    intacto(p);
});
test('lo que no se pudo traer se conserva, también al guardar dos veces', async () => {
    const p = abrir(async () => false);
    await p.api.cargarFotosGuardadas();
    await p.api.guardarHistorial();
    await p.api.guardarHistorial();
    intacto(p);
});
test('si la carga se rompe a medias, lo que faltaba se conserva', async () => {
    const p = abrir(async (r) => { if (r === 'actual') throw new Error('corte'); return true; });
    await p.api.cargarFotosGuardadas().catch(() => {});
    await p.api.guardarHistorial();
    intacto(p);
});
test('una imagen nueva que no se alcanzó a subir no borra la que estaba', async () => {
    const p = abrir(async () => true);
    await p.api.cargarFotosGuardadas();
    p.api.poner('actual', { propia: true, bytes: [1] });   // «Usar otra», sin ruta porque la subida falló
    await p.api.guardarHistorial();
    intacto(p);
});
test('la imagen elegida mientras llegaba la guardada no se pisa, y al subirla reemplaza a la vieja', async () => {
    const p = abrir(async () => { await espera(10); return true; });
    const carga = p.api.cargarFotosGuardadas();
    const nueva = { propia: true, bytes: [1] };
    p.api.poner('actual', nueva);
    await carga;
    assert.equal(p.api.medio().actual, nueva);
    nueva.ruta = 'nueva';
    await p.api.guardarHistorial();
    assert.equal(p.guardados.at(-1)[0].imgActual, 'nueva');
    assert.deepEqual(p.borradas, ['actual']);
});
test('«Volver a la del mapa» sí la borra, incluso si la guardada llega después', async () => {
    const p = abrir(async () => { await espera(10); return true; });
    const carga = p.api.cargarFotosGuardadas();
    p.api.volverAlMapa(0, 'actual');
    await carga;
    await p.api.guardarHistorial();
    assert.equal(p.guardados.at(-1)[0].imgActual, '');
    assert.deepEqual(p.borradas, ['actual']);
});
