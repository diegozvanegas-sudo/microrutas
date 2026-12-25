// La fecha de los nombres de archivo es la del equipo, no la mundial (después de las 7 p. m. en Colombia ya sería mañana). Uso: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

test('hoy(): a las 8 p. m. del 31 de diciembre en Colombia sigue siendo el 31', () => {
    const js = `const R=Date;globalThis.Date=class extends R{constructor(...a){super(...(a.length?a:['2027-01-01T01:00:00Z']))}static now(){return R.parse('2027-01-01T01:00:00Z')}};
        const {hoy}=await import(${JSON.stringify(new URL('../src/subsanaciones/util.js', import.meta.url).href)});console.log(hoy())`;
    const salida = execFileSync(process.execPath, ['--input-type=module', '-e', js], { env: { ...process.env, TZ: 'America/Bogota' }, encoding: 'utf8' });
    assert.equal(salida.trim(), '2026-12-31');
});
test('ninguna página toma la fecha de hoy con la hora mundial', () => {
    const src = new URL('../src/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), malos = [];
    readdirSync(decodeURIComponent(src), { recursive: true }).filter((f) => /\.js$/.test(f)).forEach((f) => {
        if (/new Date\(\)\.toISOString\(\)\.slice\(0, ?10\)/.test(readFileSync(join(decodeURIComponent(src), f), 'utf8'))) malos.push(f);
    });
    assert.deepEqual(malos, []);
});
