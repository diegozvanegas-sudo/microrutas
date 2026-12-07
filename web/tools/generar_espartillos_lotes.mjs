// Datos de los espartillos para la pre-ruta de Subsanaciones (reporte «Espartillo · Cuadrilla 2 · 05_17_ES_0121 …»).
// Sale de la capa Espartillos del mapa rápido con la misma cuenta de 🌾 Espartillos (armarLista): dirección, descripción,
// área sumada de sus piezas, zona EMV, comuna y un punto dentro de la pieza más grande.
// Uso (en web/): node tools/generar_espartillos_lotes.mjs   → public/data/espartillos_lotes.js
// Volver a correrlo cuando cambie la capa (data/rapido/capa_espartillos.js).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerDatos } from '../src/subsanaciones/lotegps.js';
import { armarLista } from '../src/espartillos/espartillos.js';

const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAPIDO = path.join(WEB, 'public', 'data', 'rapido');
const capa = (n) => leerDatos(fs.readFileSync(path.join(RAPIDO, 'capa_' + n + '.js'), 'utf8'));

const lista = armarLista({ espartillos: capa('espartillos'), zonas: capa('zonas'), comunas: capa('comunas') }, null);
const salida = {};
lista.filas.forEach((f) => {
    if (!f.dibujo || !/^\d{2}_[A-Z0-9]{2}_ES_\d{3,5}$/.test(f.codigo)) return;
    salida[f.codigo] = { d: f.dir, desc: f.desc, area: f.area, z: f.zona, com: f.comuna, c: f.lat == null ? null : [f.lat, f.lon] };
});
const n = Object.keys(salida).length;
const texto = '// Espartillos para la pre-ruta de Subsanaciones: código → d (dirección), desc, area, z (zona), com (comuna), c [lat, lon].\n' +
    '// Generado con tools/generar_espartillos_lotes.mjs desde la capa Espartillos del mapa rápido, no editar a mano.\n' +
    'var espartillosLotes = ' + JSON.stringify(salida) + ';\n';
fs.writeFileSync(path.join(WEB, 'public', 'data', 'espartillos_lotes.js'), texto);
const sinPunto = Object.keys(salida).filter((k) => !salida[k].c).length;
console.log(n + ' espartillos (' + sinPunto + ' sin punto) · ' + Math.round(texto.length / 1024) + ' KB → public/data/espartillos_lotes.js');
