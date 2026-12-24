// 🌱 Manto Verde, paso 1 (desde web/): node tools/manto_verde/exportar.mjs <carpeta temporal>
// Deja c4.json (polígonos de la cuadrilla 4 por microrruta) y todos.json (los de todas, para no pintar dos veces lo mismo).
import fs from 'node:fs';
import path from 'node:path';
import { leerZonas } from '../lotes.mjs';
const dir = process.argv[2];
if (!dir) { console.log('Uso: node tools/manto_verde/exportar.mjs <carpeta temporal>'); process.exit(1); }
fs.mkdirSync(path.join(dir, 'man'), { recursive: true });
const c4 = {}, zonas = leerZonas().filter((f) => f.geometry);
for (const { properties: p, geometry: g } of zonas) if (String(p.CUADRILLA) === '4') (c4[p.Microruta] ??= []).push({ fid: p.fid, aprox: p.APROX || '', g });
fs.writeFileSync(path.join(dir, 'c4.json'), JSON.stringify(c4));
fs.writeFileSync(path.join(dir, 'todos.json'), JSON.stringify(zonas.filter((f) => !f.properties.APROX).map((f) => [f.properties.Microruta, f.properties.CUADRILLA, f.geometry])));
