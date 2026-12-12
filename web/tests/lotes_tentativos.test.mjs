// ⏳ Lotes tentativos (TENTATIVO en datos/origen/lotes_correcciones.js): propuestos y sin aceptar, no son lotes todavía
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { esTentativo, leerZonas, leerTentativos } from '../tools/lotes.mjs';

test('esTentativo: solo con el texto TENTATIVO lleno', () => {
  assert.equal(esTentativo({ properties: { TENTATIVO: 'Pendiente de aceptación' } }), true);
  assert.equal(esTentativo({ properties: { TENTATIVO: '  ' } }), false);
  assert.equal(esTentativo({ properties: { TENTATIVO: null } }), false);
  assert.equal(esTentativo({ properties: {} }), false);
  assert.equal(esTentativo({}), false);
});

test('leerZonas no trae tentativos; leerTentativos solo trae tentativos', () => {
  const zonas = leerZonas(), tent = leerTentativos();
  assert.ok(zonas.length > 1000);
  assert.ok(!zonas.some(esTentativo));
  assert.ok(tent.every(esTentativo));
  assert.equal(leerZonas({ conTentativos: true }).length, zonas.length + tent.length);
});

test('ningún tentativo queda en los lotes del mapa rápido', () => {
  const dir = path.join(import.meta.dirname, '..', 'public', 'data', 'rapido');
  const numeros = new Set(leerTentativos().map((f) => String(f.properties.No_Lote)));
  for (const f of fs.readdirSync(dir).filter((n) => /^lotes_.+\.js$/.test(n))) {
    const t = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const n of numeros) assert.ok(!t.includes('"l":' + JSON.stringify(n)), n + ' aparece en ' + f);
  }
});
