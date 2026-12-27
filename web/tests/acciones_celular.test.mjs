// Acciones del mapa: antes un menú de íconos (🧰 Acciones), ahora la barra de abajo y la hoja «Más». Ningún botón se queda sin nombre.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const leer = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
test('Barra y «Más»: están las 8 acciones y todas dicen qué son', () => {
    for (const pagina of ['mapa_rapido.html', 'manto_verde.html']) {
        const t = leer(pagina), html = t.slice(t.indexOf('<nav id="nav-mapa"'), t.indexOf('</nav>', t.indexOf('<nav id="nav-mapa"'))) + t.slice(t.indexOf('id="hm-mas"'), t.indexOf('id="btn-quitar"'));
        const botones = html.match(/<(a|button)\b[^>]*>[\s\S]*?<\/\1>/g);
        assert.ok(botones.length >= 12, pagina + ': ' + botones.length);
        botones.forEach((b) => assert.ok(/aria-label="[^"]+"/.test(b) || /[A-Za-zÁ-ú]{2}/.test(b.replace(/<[^>]*>/g, '')), b));
        assert.equal(new Set(html.match(/<a [^>]*href="[^"]+"/g).map((a) => a.match(/href="([^"]+)"/)[1] + (a.match(/data-registrar="[^"]+"/) || ''))).size, html.match(/<a [^>]*href=/g).length, pagina + ': ninguna repetida');
    }
});
