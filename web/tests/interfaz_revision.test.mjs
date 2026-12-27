// Lo corregido en docs/REVISION_INTERFAZ.md, para que no vuelva a pasar
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { crearApi } from '../src/api.js';
import { esErrorDeRed } from '../src/subsanaciones/cola_visitas.js';
import { histogramaDistancia } from '../src/analisis/graficos.js';
import { contraste } from '../src/mapa/colores_cuadrilla.js';
import { textoError, esFallaServidor, SIN_RESPUESTA } from '../src/errores.js';
import { comoMover } from '../src/movimiento.js';
import { iniciarToastEncima } from '../src/toast_encima.js';
const leer = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const archivos = (d, fin) => readdirSync(new URL('../' + d, import.meta.url), { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => f.endsWith(fin)).map((f) => d + f);
const paginas = readdirSync(new URL('../', import.meta.url)).filter((f) => f.endsWith('.html') && f !== 'index.html');

test('todas las ventanas de todas las páginas dicen su nombre, y el id al que apuntan existe', () => {
    for (const f of paginas) {
        const t = leer(f), v = t.replace(/<!--[\s\S]*?-->/g, '').match(/<dialog[^>]*>/g) || [];
        v.forEach((d) => {
            assert.match(d, /aria-label(ledby)?="[^"]+"/, f + ' ' + d);
            const id = /aria-labelledby="([^"]+)"/.exec(d);
            if (id) assert.ok(t.includes('id="' + id[1] + '"'), f + ' ' + id[1]);
        });
    }
});
test('los pines del recorrido de PQR y «Más» abierto se leen (4,5)', () => {
    const t = leer('src/pqr/estilos.css');
    for (const c of ['hoy', 'respondido', 'trasladado', 'trasladopoda']) {
        const color = new RegExp('\\.pin-rec\\.' + c + ' \\{ background: (#[0-9a-f]{6})').exec(t)[1];
        assert.ok(contraste('#ffffff', color) >= 4.5, c + ' ' + color);
        assert.ok(t.includes('.punto.' + c + ' { background: ' + color), 'la leyenda usa el mismo color: ' + c);
    }
    const m = /\.menu-mas\[open\] > summary \{ background: (#\w{6}); color: (#\w{6})/.exec(leer('src/encabezado.css'));
    assert.ok(contraste(m[2], m[1]) >= 4.5);
});
test('ninguna sección confirma con la ventana del navegador', () => {
    for (const f of archivos('src/', '.js')) assert.doesNotMatch(leer(f).replace(/^\s*\/\/.*$/gm, ''), /(^|[^.\w]|window\.)confirm\(/m, f);
    for (const id of ['dlg-confirmar', 'conf-titulo', 'conf-texto', 'conf-si', 'conf-no']) assert.ok(leer('pqr.html').includes('id="' + id + '"'), id);
});
test('el efecto :hover solo se aplica con mouse', () => {
    for (const f of archivos('src/', '.css')) {
        leer(f).split('\n').filter((l) => l.includes(':hover')).forEach((l) => assert.match(l, /^\s*@media \(hover: hover\)/, f + ': ' + l));
        assert.doesNotMatch(leer(f), /,\s*@media/, f + ': un selector quedó partido por un @media');
    }
});
test('una falla del servidor se explica en palabras y lo demás sigue igual', () => {
    assert.match(textoError({ code: 'XX000', message: 'boom' }), /no respondió.*intente de nuevo/);
    assert.match(textoError({ code: '57014', message: 'canceling statement due to statement timeout' }), /no respondió/);
    assert.match(textoError(new Error('Bad Gateway')), /no respondió/);
    assert.equal(textoError({ code: '42501', message: 'x' }), 'su usuario no tiene permiso para esto');
    assert.equal(textoError(new Error('El archivo no tiene hojas')), 'El archivo no tiene hojas');
    assert.equal(textoError(null), 'error desconocido');
});
test('con «reducir movimiento» no se anima el desplazamiento', () => {
    const w = (m) => ({ matchMedia: () => ({ matches: m }) });
    assert.equal(comoMover(w(true)), 'auto');
    assert.equal(comoMover(w(false)), 'smooth');
    assert.equal(comoMover({}), 'smooth');
});
test('el aviso pasa a la ventana abierta y vuelve al cerrarse u ocultarse', () => {
    const cuerpo = { hijos: [], appendChild(x) { x.parentNode = cuerpo; } };
    let avisar, cerrar, abiertas = [], estilo = { display: 'none', opacity: '1' };
    const t = { dataset: {}, textContent: '', parentNode: cuerpo, classList: { contains: () => false }, attrs: {}, hasAttribute(a) { return a in this.attrs; }, setAttribute(a, v) { this.attrs[a] = v; } };
    const dlg = { matches: () => true, appendChild(x) { x.parentNode = dlg; }, addEventListener(e, f) { cerrar = f; } };
    const doc = { body: cuerpo, activeElement: null, getElementById: () => t, querySelectorAll: () => abiertas, elementFromPoint: () => null,
        defaultView: { innerWidth: 1, innerHeight: 1, getComputedStyle: () => estilo, MutationObserver: class { constructor(f) { avisar = f; } observe() {} } } };
    iniciarToastEncima(doc);
    assert.equal(t.attrs.role, 'status');
    const decir = (txt, display) => { t.textContent = txt; estilo.display = display; avisar(); };
    decir('Hola', 'block'); assert.equal(t.parentNode, cuerpo, 'sin ventana no se mueve');
    abiertas = [dlg];
    decir('Falta el lote', 'block'); assert.equal(t.parentNode, dlg);
    decir('Falta el lote', 'none'); assert.equal(t.parentNode, cuerpo, 'al ocultarse vuelve');
    decir('Otra vez', 'block'); cerrar(); assert.equal(t.parentNode, cuerpo, 'al cerrar la ventana vuelve');
    iniciarToastEncima({ getElementById: () => null });   // una página sin aviso no falla
});
test('ningún ejemplo de queja trae un teléfono que parezca real', () => {
    for (const f of ['pqr.html', 'src/pqr/plantillas.js']) assert.doesNotMatch(leer(f), /\b3(?!0{9})\d{9}\b/, f);
});
test('api.js no pierde la falla del servidor al volver a armar el error', () => {
    const t = leer('src/api.js');
    assert.match(t, /esFallaServidor\(e\)\) msg = SIN_RESPUESTA/);
    assert.equal(textoError(new Error(SIN_RESPUESTA)), SIN_RESPUESTA, 'pasa dos veces por textoError y no cambia');
    assert.equal(esFallaServidor({ code: '23505', message: 'duplicate key' }), false);
    assert.equal(esFallaServidor({ status: 503 }), true);
});
test('la barra del mapa y sus hojas no se mueven al abrirse (un segundo toque caía en otra acción)', () => {
    const css = leer('src/mapa/barra_mapa.css');
    assert.match(css, /#nav-mapa \{[^}]*position: fixed/);
    (css.match(/\.nav-b\[aria-expanded="true"\] \{[^}]*\}/g) || []).forEach((r) => assert.doesNotMatch(r, /position|transform|margin|padding|height/, r));
});
test('nadie anima el desplazamiento sin mirar «reducir movimiento»', () => {
    for (const f of archivos('src/', '.js').filter((x) => !x.endsWith('/movimiento.js'))) assert.doesNotMatch(leer(f), /behavior: ?'smooth'/, f);
});
// El mensaje en palabras había quitado la palabra «timeout», y con ella la visita dejaba de quedar en la cola del equipo
test('si la base se demora, la visita queda en la cola del equipo; un rechazo o una falla interna no', async () => {
    const con = (error) => { const q = {}; ['select', 'order', 'range', 'gte', 'eq', 'insert', 'update'].forEach((m) => { q[m] = () => q; });
        q.single = q.maybeSingle = async () => ({ data: null, error }); q.then = (a, b) => Promise.resolve({ data: null, error }).then(a, b);
        return crearApi({ auth: { getUser: async () => ({ data: { user: { id: 'yo' } } }) }, from: () => q }); };
    const falla = (error) => con(error).enviar('crear', { registro: {}, tipo: 'EJECUCIÓN' }).then(() => assert.fail('debía fallar'), (e) => e);
    const lenta = await falla({ code: '57014', message: 'canceling statement due to statement timeout' });
    assert.equal(lenta.message, SIN_RESPUESTA);
    assert.equal(esErrorDeRed(lenta), true);
    assert.equal(esErrorDeRed(await falla({ message: 'Gateway Timeout' })), true);
    assert.equal(esErrorDeRed(await falla({ code: 'XX000', message: 'Internal Server Error' })), false);
    assert.equal(esErrorDeRed(await falla({ code: '42501', message: 'permission denied' })), false);
});
test('Análisis: la zona de toque de cada barra queda sobre su barra y dentro de la gráfica', () => {
    const bins = [0, 10, 20, 30].map((d, i) => ({ desde: d, hasta: i === 3 ? null : d + 10, n: i + 1 }));
    const xs = [...histogramaDistancia('g', 't', 'a', bins, { calle: 10, calleDuda: 20 }).matchAll(/<rect x="([\d.]+)"[^>]* width="([\d.]+)"/g)].map((m) => [+m[1], +m[2]]);
    assert.equal(xs.length, 4);
    xs.forEach(([x, w], i) => { assert.ok(Math.abs(x - (44 + i * w)) < 0.01, 'barra ' + i + ' en ' + x); assert.ok(x + w <= 640.01); });
});
