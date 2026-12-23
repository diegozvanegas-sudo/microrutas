// Auditar ZIP: rutas pegadas del PC (informe y ZIP en cualquier carpeta) y dónde deja cada cosa el motor.
// Las reglas de las rutas son las del backend (Aplicaciones/modulos/zonas_verdes/backend/zv).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limpiarRuta, ubicaciones, archivosZip, opcionesDe, tipoRuta, periodoInforme, nombreSugerido, choqueInforme, pasoSiguiente, puedeBorrar } from '../src/subsanaciones/auditoria.js';

test('auditar ZIP: los Excel de cada ZIP quedan donde los deja el motor', () => {
    const raiz = 'C:\\Users\\diego\\Documents\\Envarias\\Revisar IA reporte\\Zonas verdes';
    const a = archivosZip(raiz + '\\', { id: 4, ruta: 'C:\\ZIps a revisar\\C2.zip', modelo: 'claude-haiku-5-5' });
    assert.deepEqual(a.map((x) => x.ruta), [
        raiz + '\\salidas\\aplicacion\\lecturas\\fuente_4\\C2_zonas_verdes.xlsx',
        raiz + '\\salidas\\aplicacion\\lecturas\\fuente_4\\C2_zonas_verdes_avance_parcial.xlsx',
        raiz + '\\salidas\\aplicacion\\lecturas\\fuente_4\\C2_operacion.xlsx',
        raiz + '\\salidas\\aplicacion\\lecturas\\fuente_4\\C2_operacion_novedades',
        raiz + '\\salidas\\aplicacion\\lecturas\\fuente_4',
        'C:\\ZIps a revisar\\C2.zip',
        'C:\\ZIps a revisar\\C2_claude_plan_claude-haiku-5-5_cache.jsonl'
    ]);
    // Solo los Excel (dentro de salidas\aplicacion) se pueden bajar desde la página; las carpetas se copian
    assert.deepEqual(a.map((x) => x.descargar), [true, true, true, false, false, false, false]);
});

test('auditar ZIP: la revisión de la operación va aparte, con su modelo y su máximo (o las fotos de prueba)', () => {
    const o = { prueba: 20, modelo: 'claude-haiku-5-5', paralelo: 4, lote: 8, cuadrilla: 4, sin_enderezar: false,
        modelo_metro: 'claude-sonnet-5-5', maximo: 50, modelo_operacion: 'claude-opus-5-5', maximo_operacion: 300 };
    assert.deepEqual(opcionesDe('operacion', false, o),
        { tipo: 'operacion', modelo_operacion: 'claude-opus-5-5', paralelo: 4, sin_enderezar: false, maximo: 300 });
    assert.deepEqual(opcionesDe('operacion', true, o),
        { tipo: 'operacion', modelo_operacion: 'claude-opus-5-5', paralelo: 4, sin_enderezar: false, maximo: null, prueba: 20 });
    // La lectura y el metro siguen igual que antes (sin nada de la operación)
    assert.deepEqual(opcionesDe('lectura', true, o), { tipo: 'lectura', modelo: 'claude-haiku-5-5', paralelo: 4, lote: 8, cuadrilla: 4, sin_enderezar: false, prueba: 20 });
    assert.equal(opcionesDe('metro', false, o).maximo, 50);
    assert.equal(opcionesDe('metro', false, o).modelo_operacion, undefined);
    assert.equal(opcionesDe('lectura', false, o).adelanto, undefined);
    const con = Object.assign({}, o, { adelanto: true, programacion: 'C:\\Programacion\\2026_12_Diciembre_Programacion_CW394406_lleno.xlsx' });
    assert.equal(opcionesDe('lectura', false, con).adelanto, true);
    assert.equal(opcionesDe('lectura', false, con).programacion, con.programacion);
    assert.equal(opcionesDe('avance', false, con).adelanto, true);
    assert.equal(opcionesDe('metro', false, con).adelanto, undefined);
    assert.equal(opcionesDe('operacion', false, con).adelanto, undefined);
    const sinArchivo = Object.assign({}, o, { adelanto: true, programacion: '' });
    assert.equal(opcionesDe('lectura', false, sinArchivo).adelanto, true);
    assert.equal(opcionesDe('lectura', false, sinArchivo).programacion, undefined);
});

test('auditar ZIP: la ruta pegada se limpia (comillas de «Copiar como ruta», espacios, file:///)', () => {
    const r = 'C:\\Users\\diego\\Documents\\Envarias\\novedades reportadas\\ZIps a revisar\\INFORME_1_15_NOVIEMBRE 2026 CC.xlsx';
    assert.equal(limpiarRuta('"' + r + '"'), r);
    assert.equal(limpiarRuta('  ' + r + '\n'), r);
    assert.equal(limpiarRuta(r), r);
    assert.equal(limpiarRuta('file:///C:/Users/diego/Documents/ZIps%20a%20revisar/C2.zip'), 'C:\\Users\\diego\\Documents\\ZIps a revisar\\C2.zip');
    assert.equal(limpiarRuta(''), '');
    assert.equal(limpiarRuta(null), '');
});

test('auditar ZIP: dónde quedan el informe, la caché al lado del ZIP, las lecturas, el exportado y las revisiones', () => {
    const raiz = 'C:\\Users\\diego\\Documents\\Envarias\\Revisar IA reporte\\Zonas verdes';
    const q = { id: 3, nombre: 'Q1 NOVIEMBRE · C2', informe: 'C:\\ZIps a revisar\\INFORME_1_15_NOVIEMBRE 2026 CC.xlsx',
        fuentes: [{ id: 4, ruta: 'C:\\ZIps a revisar\\C2.zip', modelo: 'claude-haiku-5-5' }] };
    const u = ubicaciones(raiz + '\\', q, { carpeta_fotos: raiz + '\\entradas\\fotos' });
    const ruta = (texto) => (u.find((x) => x.que.indexOf(texto) !== -1) || {}).ruta;
    assert.equal(ruta('Informe de lotes'), q.informe);
    assert.equal(ruta('Lo leído por Claude'), 'C:\\ZIps a revisar\\C2_claude_plan_claude-haiku-5-5_cache.jsonl');
    assert.equal(ruta('Excel de las lecturas'), raiz + '\\salidas\\aplicacion\\lecturas\\fuente_4');
    // Mismo nombre de carpeta que el backend: re.sub(r"[^\w.-]+", "_", nombre).strip("_")
    assert.equal(ruta('Excel exportado'), raiz + '\\salidas\\aplicacion\\Q1_NOVIEMBRE_C2');
    assert.equal(ruta('Revisiones'), raiz + '\\datos\\zonasverdes.db');
    assert.equal(ruta('ZIP subidos'), raiz + '\\entradas\\fotos');
    assert.equal(ruta('Informes subidos'), raiz + '\\entradas\\informes');
    // Sin quincena: solo lo general
    assert.deepEqual(ubicaciones(raiz, null).map((x) => x.ruta), [raiz + '\\datos\\zonasverdes.db', raiz + '\\entradas\\fotos', raiz + '\\entradas\\informes']);
    // Nombre sin letras: carpeta quincena_<id>
    assert.equal(ubicaciones(raiz, { id: 9, nombre: ' · ', informe: 'x.xlsx', fuentes: [] }).find((x) => /exportado/.test(x.que)).ruta, raiz + '\\salidas\\aplicacion\\quincena_9');
});

test('tipoRuta: ZIP, carpeta (con o sin barra, con puntos en el nombre) y archivos que no sirven', () => {
    assert.equal(tipoRuta('C:\\Fotos\\C2.zip'), 'zip');
    assert.equal(tipoRuta('C:\\Fotos\\C2.ZIP'), 'zip');
    assert.equal(tipoRuta('C:\\Fotos\\C2'), 'carpeta');
    assert.equal(tipoRuta('C:\\Fotos\\C2\\'), 'carpeta');
    assert.equal(tipoRuta('C:\\Users\\diego\\Downloads\\C2'), 'carpeta');
    assert.equal(tipoRuta('C:\\Fotos\\Cuadrilla 4 nov.16-30'), 'carpeta');
    assert.equal(tipoRuta('C:\\Fotos\\INFORME_16_30.xlsx'), 'otro');
    assert.equal(tipoRuta('C:\\Fotos\\foto.jpg'), 'otro');
    assert.equal(tipoRuta('C:\\'), 'otro');
    assert.equal(tipoRuta(''), 'otro');
});

test('periodoInforme y nombreSugerido: el período sale del nombre del informe', () => {
    const p = periodoInforme('C:\\x\\INFORME_16_30_NOVIEMBRE_2026_CC.xlsx');
    assert.deepEqual([p.q, p.desde, p.hasta, p.mes, p.anio, p.texto], [2, 16, 30, 11, 2026, 'días 16-30 de noviembre 2026']);
    assert.equal(periodoInforme('INFORME_1_15_NOVIEMBRE 2026 CC.xlsx').q, 1);
    assert.equal(periodoInforme('INFORME_15_31_OCTUBRE 2026 CC.xlsx').q, 2);
    assert.equal(periodoInforme('LOTES_EJECUTADOS_CW394406_Q1_OCT_2026.xlsx').texto, 'quincena 1 de octubre 2026');
    assert.equal(periodoInforme('informe_raro.xlsx'), null);
    assert.equal(nombreSugerido('INFORME_16_30_NOVIEMBRE_2026_CC.xlsx'), 'Q2 noviembre 2026');
    assert.equal(nombreSugerido('INFORME_1_15_DICIEMBRE 2026 CC.xlsx'), 'Q1 diciembre 2026');
    assert.equal(nombreSugerido('otro.xlsx'), '');
});

test('choqueInforme: avisa si el nombre y el informe no son del mismo período', () => {
    assert.match(choqueInforme('Q1 C1', 'INFORME_16_30_NOVIEMBRE_2026_CC.xlsx'), /dice Q1.*días 16-30/);
    assert.equal(choqueInforme('Q1 C1', 'INFORME_1_15_NOVIEMBRE 2026 CC.xlsx'), '');
    assert.match(choqueInforme('Q2 octubre 2026', 'INFORME_16_30_NOVIEMBRE_2026_CC.xlsx'), /dice octubre/);
    assert.equal(choqueInforme('Q2 noviembre 2026', 'INFORME_16_30_NOVIEMBRE_2026_CC.xlsx'), '');
    assert.equal(choqueInforme('Cuadrilla 4', 'informe_raro.xlsx'), '');
});

test('pasoSiguiente: qué hacer con cada ZIP según su estado', () => {
    assert.equal(pasoSiguiente({}, 20).primero, 'prueba');
    assert.match(pasoSiguiente({}, 20).txt, /Probar con 20 fotos/);
    assert.equal(pasoSiguiente({ estado: 'CORRIENDO' }).txt, '');
    assert.match(pasoSiguiente({ estado: 'TERMINADA', tipo: 'lectura', comando: 'python x.py C2.zip --prueba 20' }).txt, /Prueba lista/);
    assert.match(pasoSiguiente({ estado: 'TERMINADA', tipo: 'lectura', comando: 'python x.py C2.zip' }).txt, /paso 2/);
    assert.match(pasoSiguiente({ estado: 'DETENIDA' }).txt, /Seguir leyendo/);
    assert.equal(pasoSiguiente({ estado: 'LIMITE' }).primero, 'lectura');
});

test('puedeBorrar: solo sin revisiones y sin lectura corriendo', () => {
    assert.equal(puedeBorrar({ revisiones: 0, fuentes: [{}] }).si, true);
    assert.equal(puedeBorrar({ revisiones: 2, fuentes: [] }).si, false);
    assert.match(puedeBorrar({ revisiones: 1, fuentes: [] }).por, /1 revisión/);
    assert.equal(puedeBorrar({ revisiones: 0, fuentes: [{}] }, true).si, false);
    // Motor viejo (no dice cuántas revisiones): solo si no tiene fotos
    assert.equal(puedeBorrar({ fuentes: [] }).si, true);
    assert.match(puedeBorrar({ fuentes: [{}] }).por, /Reinicie el motor/);
    assert.equal(puedeBorrar(null).si, false);
});
