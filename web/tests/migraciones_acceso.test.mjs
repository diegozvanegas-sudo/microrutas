// Microrrutas y Rutina comparten las cuentas: toda tabla de Microrrutas debe pedir acceso a la app (0025, 0043) o estar
// aquí como pública a propósito. Lee las migraciones del repositorio, no la base.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const DIR = new URL('../../supabase/migrations/', import.meta.url);
const sql = fs.readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort().map((f) => fs.readFileSync(new URL(f, DIR), 'utf8')).join('\n').replace(/--.*$/gm, '');
// El mapa las lee sin sesión
const PUBLICAS = ['items', 'lotes', 'microrrutas', 'recordatorios'];
// Sin permiso directo para nadie: solo se usan con funciones
const CERRADAS = ['accesos', 'instalacion'];

test('migraciones: toda tabla pide acceso a Microrrutas o es pública a propósito', () => {
    const tablas = [...new Set([...sql.matchAll(/create table (?:if not exists )?public\.(\w+)/gi)].map((m) => m[1]))];
    const listas = [...sql.matchAll(/foreach t in array array\[([^\]]+)\] loop([\s\S]*?)end loop/gi)].filter((m) => /as restrictive[\s\S]*entra_microrutas/.test(m[2]));
    const con = new Set(listas.flatMap((m) => [...m[1].matchAll(/'(\w+)'/g)].map((x) => x[1])));
    assert.ok(tablas.length > 30 && con.size > 20);
    assert.deepEqual(tablas.filter((t) => !con.has(t) && !PUBLICAS.includes(t) && !CERRADAS.includes(t)), []);
    for (const t of CERRADAS) assert.match(sql, new RegExp('revoke all on public\\.' + t + ' from public, anon, authenticated'));
});

test('migraciones: todo archivo de Storage de la app pide acceso a Microrrutas', () => {
    const buckets = [...new Set([...sql.matchAll(/insert into storage\.buckets[^;]*?values\s*\(\s*'([\w-]+)'/gi)].map((m) => m[1]))];
    const ultima = sql.slice(sql.lastIndexOf('create policy "solo con acceso a microrrutas" on storage.objects')).split(';')[0];
    assert.ok(buckets.length >= 4);
    for (const b of buckets) assert.equal(ultima.split(`'${b}'`).length - 1, 2, b);   // en using y en with check
});

test('WhatsApp: enviar pide acceso a Microrrutas, no solo tener sesión', () => {
    const f = fs.readFileSync(new URL('../../supabase/functions/whatsapp/index.ts', import.meta.url), 'utf8');
    const control = f.indexOf("rpc('entra_microrutas')");
    assert.ok(control > f.indexOf('auth.getUser()') && control < f.indexOf("case 'enviarTexto'"));
});
