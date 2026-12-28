// Barra de herramientas del Mapa rápido, hoja «Ruta» y zoom rápido
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resumen, siguiente, htmlRuta, htmlSinRuta } from '../src/mapa/ruta_lista.js';
import { guardado, acelerarProyeccion } from '../src/mapa/proyeccion.js';

const leer = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const P = (v, est, lat, visto = true, n = 1) => ({ v, est, lat, lng: 0, visto, n, cuad: '2' });
const dist = (a, b) => Math.abs(a.lat - b.lat);

test('resumen: solo faltan las que nadie ha visitado', () => {
    const r = resumen([P('1', 'pendiente', 1), P('2', 'vencido', 2), P('3', 'hecho', 3), P('4', 'subsanar', 4), P('5', 'cerrado', 5), P('6', 'curso', 6)]);
    assert.deepEqual(r, { total: 6, faltan: 2, van: 4, conEstado: true });
    assert.deepEqual(resumen([]), { total: 0, faltan: 0, van: 0, conEstado: false });
    assert.equal(resumen([P('1', '', 1), P('2', '', 2)]).conEstado, false);
});

test('siguiente: la más cercana que falta, primero las que se ven, sin rebotar', () => {
    const a = P('1', 'pendiente', 0), b = P('2', 'pendiente', 1), c = P('3', 'vencido', 5);
    const oculta = P('4', 'vencido', 0.1, false), hecha = P('5', 'hecho', 0.01);
    const r = [a, b, c, oculta, hecha];
    assert.equal(siguiente(r, a, dist).v, '2', 'ni la revisada ni la oculta, aunque estén más cerca');
    assert.equal(siguiente(r, b, dist, { 1: true }).v, '3', 'no vuelve a la 1');
    assert.equal(siguiente([a, b], b, dist, { 1: true }).v, '1', 'si ya se miraron todas, vuelve a empezar');
    assert.equal(siguiente([a, oculta], a, dist).v, '4', 'si solo quedan ocultas, una de esas');
    assert.equal(siguiente([a, hecha], a, dist), null);
    assert.equal(siguiente([a, { ...b, lat: null }], a, dist), null, 'sin sitio en el mapa no se puede ir');
});

test('hoja Ruta: lista lo que falta con su número, aparta lo oculto y no mete HTML ajeno', () => {
    const d = {
        paradas: [P('532', 'pendiente', 1, true, 1), P('<b>', 'vencido', 2, false, ''), P('9', 'hecho', 3)],
        cuads: [{ c: '2', nombre: 'C2', color: '#f00', n: 2, on: true }, { c: '4', nombre: 'C4', color: '#0f0', n: 1, on: false }],
        textos: { pendiente: 'Por revisar', vencido: 'Fuera de plazo' }
    };
    const h = htmlRuta(d);
    assert.match(h, /data-parada="532"[\s\S]*?>1<[\s\S]*?Lote 532[\s\S]*?Por revisar/);
    assert.match(h, /No se ven por el filtro \(1\)/);
    assert.ok(!h.includes('Lote 9') && !h.includes('<b>'));
    assert.match(h, /data-ley-cuad="4" aria-pressed="false"/);
    assert.match(htmlRuta({ ...d, paradas: [P('9', 'hecho', 3)] }), /No falta ninguno/);
    assert.ok(!htmlRuta({ ...d, cuads: d.cuads.slice(0, 1) }).includes('data-ley-cuad'), 'con una sola cuadrilla no hay nada que filtrar');
    assert.ok(htmlSinRuta(true).includes('data-armar') && !htmlSinRuta(false).includes('data-armar'));
});

test('zoom rápido: da los mismos puntos que Leaflet, y se recalcula si la línea cambia', () => {
    const R = 6378137, k = 0.5 / (Math.PI * R);
    class LatLng { constructor(a, b) { this.lat = a; this.lng = b; } }
    class Point { constructor(x, y) { this.x = x; this.y = y; } }
    const cero = (l) => {
        const s = Math.sin(l.lat * Math.PI / 180), x = R * l.lng * Math.PI / 180, y = R * Math.log((1 + s) / (1 - s)) / 2;
        return [256 * (k * x + 0.5), 256 * (-k * y + 0.5)];
    };
    let cuentas = 0;
    const map = {
        z: 15, o: { x: 0, y: 0 },
        project(l, z) { cuentas++; const [x, y] = cero(l); return new Point(x * 2 ** z, y * 2 ** z); },
        getZoom() { return this.z; }, getZoomScale: (a, b) => 2 ** (a - b), getPixelOrigin() { return this.o; }
    };
    const normal = function (ll, res, b) {
        if (!(ll[0] instanceof LatLng)) return ll.forEach((x) => this._projectLatlngs(x, res, b));
        res.push(ll.map((l) => { const p = map.project(l, map.z), q = new Point(Math.round(p.x) - map.o.x, Math.round(p.y) - map.o.y); b.extend(q); return q; }));
    };
    const caja = () => ({ a: [Infinity, Infinity, -Infinity, -Infinity], extend(p) { this.a = [Math.min(this.a[0], p.x), Math.min(this.a[1], p.y), Math.max(this.a[2], p.x), Math.max(this.a[3], p.y)]; } });
    const L = { LatLng, Point, Polyline: function () {} };
    L.Polyline.prototype._projectLatlngs = normal;
    const forma = [[new LatLng(6.271, -75.569), new LatLng(6.2715, -75.5684), new LatLng(6.2702, -75.5671)], [new LatLng(6.25, -75.6), new LatLng(6.2501, -75.6003)]];
    const correr = (f, z, o) => { map.z = z; map.o = o; const res = [], b = caja(); f.call({ _map: map, _projectLatlngs: f }, forma, res, b); return [JSON.parse(JSON.stringify(res)), b.a]; };
    acelerarProyeccion(L, map);
    const rapido = L.Polyline.prototype._projectLatlngs;
    for (const z of [12, 15, 17, 21]) { const o = { x: 1000 * z, y: 77 }; assert.deepEqual(correr(rapido, z, o), correr(normal, z, o), 'zoom ' + z); }
    cuentas = 0;
    correr(rapido, 18, { x: 0, y: 0 });
    assert.equal(cuentas, 0, 'en otro zoom no repite las cuentas');
    forma[1].push(new LatLng(6.26, -75.61));
    assert.deepEqual(correr(rapido, 18, { x: 0, y: 0 }), correr(normal, 18, { x: 0, y: 0 }), 'con un punto nuevo');
    assert.equal(guardado(forma[1], map).length, 6);
});

test('la barra: todo con nombre, lo de campo a la mano y sin perder ninguna herramienta', () => {
    for (const pagina of ['mapa_rapido.html', 'manto_verde.html']) {
        const t = leer(pagina), nav = t.match(/<nav id="nav-mapa"[\s\S]*?<\/nav>/)[0];
        const mas = t.match(/id="hm-mas"[\s\S]*?id="btn-quitar"[^>]*>[\s\S]*?<\/button>/)[0];
        assert.equal(nav.match(/class="nav-b/g).length, 5, pagina);
        for (const x of ['Capas', 'Ruta', 'Subsanar', 'Hallazgo', 'Más']) assert.ok(nav.includes('>' + x + '</span>'), pagina + ' ' + x);
        assert.match(nav, /href="subsanaciones\.html"[^>]*>[\s\S]*?>Subsanar</, pagina);
        for (const x of ['data-registrar="buenas"', 'data-h="foto"', 'href="pqr.html"', 'id="btn-foto"', 'id="btn-pin"', 'data-h="ajustes"', 'id="btn-completo"', 'Quitar todo']) assert.ok(mas.includes(x), pagina + ' ' + x);
        assert.match(t, /↶ Deshacer/, 'Quitar todo se puede deshacer');
        const flota = t.slice(t.indexOf('<div id="flota"'), t.indexOf('<nav id="nav-mapa"')).match(/<button[^>]*>/g);
        assert.ok(flota.length >= 4);
        flota.forEach((b) => assert.match(b, /aria-label="[^"]+"/));
    }
    assert.match(leer('src/mapa/barra_mapa.css'), /#leyenda \.ley-chip \{[^}]*min-height: 40px/);
});

test('Manto Verde sigue sin el selector de modo, y todo cambio de fondo pasa por ponerFondo', () => {
    // barra_mapa.css carga después de manto.css: con el mismo peso ganaba y el selector volvía a salir
    assert.match(leer('src/mapa/manto.css'), /#hoja-capas #chips \.modo-mapa \{ display: none; \}/);
    assert.match(leer('mapa_rapido.html'), /a === 'ver-orto'\) ponerFondo\('orto'\)/);
});
