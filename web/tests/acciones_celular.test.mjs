// Menú 🧰 Acciones del mapa en el celular: abierto muestra solo íconos, y cada botón conserva su nombre para lectores de pantalla.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const leer = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
test('Acciones abierto en el celular: sin texto, y ningún botón se queda sin nombre', () => {
    assert.match(leer('src/mapa/pagina.css'), /\.herramientas\.con-nombre\.abierta \.h-txt \{ display: none; \}/);
    for (const pagina of ['mapa_rapido.html', 'manto_verde.html']) {
        const t = leer(pagina), i = t.indexOf('class="acc-abrir"'), html = t.slice(t.lastIndexOf('div.innerHTML', i), t.indexOf("hn('nota', 'PQR')", i));
        const botones = html.match(/<a href=[^>]*>/g);
        assert.equal(botones.length, 8, pagina);
        botones.forEach((b) => assert.match(b, /aria-label="[^"]+"/));
    }
});
