// El mapa sigue su punto (botón ◎ del Mapa rápido): se corre el trozo real de mapa_rapido.html con un mapa de mentira
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../mapa_rapido.html', import.meta.url), 'utf8');
const trozo = html.split('// --- El mapa sigue su punto')[1].split('// --- fin del mapa sigue su punto')[0];

class P {
    constructor(x, y) { this.x = x; this.y = y; }
    distanceTo(o) { return Math.hypot(this.x - o.x, this.y - o.y); }
    subtract(o) { return new P(this.x - o.x, this.y - o.y); }
    round() { return new P(Math.round(this.x), Math.round(this.y)); }
}
// Pantalla de 390 × 800 con buscador de 100: el medio de lo que se ve queda en (195, 450)
function montar() {
    const oye = {}, clases = new Set(), boton = { classList: { toggle() {} }, setAttribute() {} };
    const m = { corrido: new P(0, 0), zoom: 17, movidas: 0, fire: (n) => (oye[n] || []).slice().forEach((f) => f()) };
    const map = {
        on: (n, f) => { (oye[n] ||= []).push(f); }, once: (n, f) => { const g = () => { oye[n] = oye[n].filter((x) => x !== g); f(); }; map.on(n, g); },
        getZoom: () => m.zoom, getSize: () => new P(390, 800), latLngToContainerPoint: (l) => l.subtract(m.corrido),
        panBy: (d) => { m.movidas++; m.corrido = new P(m.corrido.x + d.x, m.corrido.y + d.y); m.fire('moveend'); }
    };
    const api = new Function('map', 'L', '$', 'document', 'movil', 'altoBarra', 'tapaFicha', 'toast', 'var miPos = null, alAbrir = false;' + trozo +
        ';return { gps: function (p) { miPos = p; moverConmigo(); }, seguir: seguirMapa, activo: function () { return siguiendo; } };')(
        map, { point: (x, y) => new P(x, y) }, () => ({ ...boton, classList: { toggle() {}, contains: () => clases.has('ficha') } }),
        { body: { classList: { contains: (c) => clases.has(c) } } }, { matches: true }, () => 100, () => 400, () => {});
    return { ...api, m, clases, donde: (p) => { const q = map.latLngToContainerPoint(p); return [q.x, q.y]; } };
}

test('seguir: sin pulsar el botón el mapa no se mueve; pulsado, usted queda en el medio', () => {
    const s = montar(), a = new P(195, 450), b = new P(260, 380);
    s.gps(a); s.gps(b);
    assert.equal(s.m.movidas, 0);
    s.seguir(true); s.gps(new P(300, 300));
    assert.deepEqual(s.donde(new P(300, 300)), [195, 450]);
    assert.equal(s.activo(), true);
});
test('seguir: el temblor del GPS estando quieto no mueve el mapa', () => {
    const s = montar();
    s.gps(new P(195, 450)); s.seguir(true);
    s.gps(new P(203, 455)); s.gps(new P(190, 444));
    assert.equal(s.m.movidas, 0);
});
test('seguir: con la ficha abierta queda en el pedazo que no tapa', () => {
    const s = montar(), p = new P(300, 300);
    s.gps(new P(195, 450)); s.seguir(true); s.clases.add('abierta').add('ficha');
    s.gps(p);
    assert.deepEqual(s.donde(p), [195, 250]);
});
test('seguir: arrastrar o irse a otra parte lo suelta; acercar no', () => {
    const s = montar();
    s.gps(new P(195, 450)); s.seguir(true);
    s.m.fire('zoomstart'); s.m.zoom = 18; s.m.corrido = new P(0, -300); s.m.fire('moveend');
    assert.equal(s.activo(), true);
    s.m.corrido = new P(900, 0); s.m.fire('moveend');
    assert.equal(s.activo(), false);
    s.m.corrido = new P(0, 0); s.seguir(true); s.m.fire('dragstart');
    assert.equal(s.activo(), false);
});
test('seguir: mientras se dibuja un lote en Manto Verde el mapa se queda quieto', () => {
    const s = montar();
    s.gps(new P(195, 450)); s.seguir(true); s.clases.add('mvd-dibujando');
    s.gps(new P(300, 300));
    assert.equal(s.m.movidas, 0);
});
