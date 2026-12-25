// Cada tabla con el disparador poner_actualizado debe tener la columna «actualizado» (0045 lo puso en pendientes, que no la tiene).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('../../supabase/migrations/', import.meta.url);
const sql = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().map((f) => readFileSync(new URL(f, dir), 'utf8').replace(/--.*$/gm, '')).join('\n');
test('la hora del cambio solo la llena la base en tablas que tienen esa columna', () => {
    const lista = sql.match(/foreach t in array array\[([^\]]+)\] loop\s+execute format\('drop trigger if exists poner_actualizado/)[1].match(/\w+/g);
    const quitadas = [...sql.matchAll(/drop trigger if exists poner_actualizado on public\.(\w+);/g)].map((m) => m[1]);
    const sin = lista.filter((t) => !quitadas.includes(t)).filter((t) => {
        const tabla = sql.match(new RegExp('create table if not exists (?:public\\.)?' + t + '\\s*\\(([\\s\\S]*?)\\n\\);'));
        return !(tabla && /\bactualizado\b/.test(tabla[1])) && !new RegExp('alter table (?:public\\.)?' + t + '\\s+add column if not exists actualizado').test(sql);
    });
    assert.deepEqual(sin, []);
    assert.equal(lista.length, 6);
});
