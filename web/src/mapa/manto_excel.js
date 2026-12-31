// 🌱 Manto Verde · documento «CAMBIOS»: el Excel de programaciones PRECOODES (hoja COMPILADO, mismas columnas, orden y formato)
// con lo que se ha editado. Las columnas A a K son las oficiales: cambian la descripción (general + secciones) y la dirección;
// el área sigue siendo la del contrato. A la derecha va lo nuestro. Se prueba en tests/manto_excel.test.mjs.
import { descripcionCompleta, areaDoc, textoEstado } from './manto_lote.js';

export var OFICIALES = [['CUADRILLA', 13.1], ['MICRORRUTA', 14.7], ['LOTE', 17.1], ['DESCRIPCION', 69], ['DIRECCION', 33.9], ['AREA m2', 20], ['FRECUENCIA', 17.4],
    ['SEMANA DE EJECUCION', 24.7], ['DIA DE EJECUCION', 20.4], ['OBSERVACIONES', 60], ['AREA (m2) TOTAL CON DOBLES FRECUENCIA', 42.4]];
export var NUESTRAS = [['AREA DIBUJADA (m2)', 16], ['DIFERENCIA (%)', 14], ['SECCIONES', 12], ['ESTADO', 24], ['NOTA', 40], ['EDITADO POR', 20], ['FECHA DEL CAMBIO', 16],
    ['DESCRIPCION ORIGINAL', 60], ['DIRECCION ORIGINAL', 34]];
var TOPE = 32767;   // letras que caben en una celda

function plano(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
function dia(t) { var m = String(t || '').match(/^(\d{4})-(\d{2})-(\d{2})/); if (!m) return ''; var d = new Date(t); return isNaN(d) ? m[3] + '/' + m[2] + '/' + m[1] : String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear(); }

// La nota traía el porcentaje del día en que se escribió: se pone el de ahora, para que no contradiga a DIFERENCIA.
export function notaAlDia(nota, dif) {
    return String(nota || '').replace(/Mide \d+ % (menos|más) que la descripción/, function (t) {
        return dif === null ? t : dif ? 'Mide ' + Math.abs(dif) + ' % ' + (dif < 0 ? 'menos' : 'más') + ' que el contrato' : 'Mide lo mismo que el contrato';
    });
}
// plantilla: [{ n, mr, fila }] · lote(mr) -> { doc, texto: si el texto es el editado, editado: { quien, actualizado } | null } o null · cuad: '' = todas
// Devuelve [{ valores, cambio: { desc, dir } }]
export function filasCambios(plantilla, lote, cuad) {
    var areas = {}, filas = plantilla.slice().sort(function (a, b) { return a.n - b.n; }).filter(function (p) { return !cuad || String(p.fila[0]) === String(cuad); });
    // La segunda vuelta de un lote quincenal a veces trae el área en 0: la del contrato es la mayor
    filas.forEach(function (p) { areas[p.mr] = Math.max(areas[p.mr] || 0, Number(p.fila[5]) || 0); });
    return filas.map(function (p) {
        var v = p.fila.slice(0, 10), x = lote(p.mr), cambio = { desc: false, dir: false };
        while (v.length < 10) v.push(null);
        v.push(null);
        if (!x) return { valores: v.concat([null, null, 0, textoEstado('revisar'), '', '', '', null, null]), cambio: cambio };
        // Sin editar manda el texto del Excel oficial, no la copia del mapa
        var doc = x.texto ? x.doc : Object.assign({}, x.doc, { descripcion: String(p.fila[3] == null ? '' : p.fila[3]), direccion: String(p.fila[4] == null ? '' : p.fila[4]) });
        // 🔴 «Por definir»: lo pintado es una zona de referencia, no el lote
        var a = doc.estado === 'sin_dibujo' ? 0 : Math.round(areaDoc(doc)), c = areas[p.mr], texto = descripcionCompleta(doc);
        cambio.desc = plano(doc.descripcion) !== plano(p.fila[3]);
        cambio.dir = plano(doc.direccion) !== plano(p.fila[4]);
        if (texto.length > TOPE) texto = texto.slice(0, TOPE - 60) + '… (no cabe completo: véalo en Manto Verde)';
        v[3] = texto; v[4] = cambio.dir ? doc.direccion : p.fila[4];
        var dif = a && c ? Math.round((a - c) / c * 100) : null;
        return { valores: v.concat([a || null, dif, doc.secciones.length, textoEstado(doc.estado), notaAlDia(doc.nota, dif), x.editado ? x.editado.quien || '' : '',
            x.editado ? dia(x.editado.actualizado) : '', cambio.desc ? p.fila[3] : null, cambio.dir ? p.fila[4] : null]), cambio: cambio, editado: !!x.editado };
    });
}

export function armarLibro(ExcelJS, filas) {
    var wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('COMPILADO', { views: [{ state: 'frozen', ySplit: 1 }] }), cols = OFICIALES.concat(NUESTRAS), n = OFICIALES.length;
    var fino = { style: 'thin' }, borde = { top: fino, left: fino, bottom: fino, right: fino };
    var relleno = function (argb) { return { type: 'pattern', pattern: 'solid', fgColor: { argb: argb } }; };
    ws.columns = cols.map(function (c) { return { width: c[1] }; });
    ws.getRow(1).values = cols.map(function (c) { return c[0]; });
    ws.getRow(1).height = 30;
    cols.forEach(function (c, i) {
        var h = ws.getCell(1, i + 1);
        h.font = { name: 'Calibri', size: 10, bold: true }; h.border = borde;
        h.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        h.fill = relleno(i >= n ? 'FFCFE8D8' : [0, 6, 7, 8, 9].indexOf(i) !== -1 ? 'FFF2F2F2' : 'FFD8D8D8');
    });
    filas.forEach(function (f, k) {
        var r = ws.addRow(f.valores), alto = 1;
        f.valores.forEach(function (v, i) {
            if (i === n - 1) return;   // K solo lleva el total
            var c = r.getCell(i + 1), largo = [3, 4, 9, 15, 18, 19].indexOf(i) !== -1;
            c.font = { name: 'Calibri', size: 11 }; c.border = borde;
            c.alignment = { horizontal: largo ? 'left' : 'center', vertical: largo ? 'top' : 'middle', wrapText: true };
            if (i === 5 || i === 11) c.numFmt = '#,##0';
            if ((i === 3 && f.cambio.desc) || (i === 4 && f.cambio.dir)) c.fill = relleno('FFFFF2CC');
            if (largo && v) alto = Math.max(alto, String(v).split('\n').reduce(function (a, l) { return a + Math.max(1, Math.ceil(l.length / cols[i][1])); }, 0));
        });
        ws.getRow(k + 2).height = Math.min(409, 6 + alto * 15);
    });
    var ultima = filas.length + 1;
    ws.getCell('K2').value = { formula: 'SUM(F2:F' + ultima + ')', result: filas.reduce(function (a, f) { return a + (Number(f.valores[5]) || 0); }, 0) };
    ws.getCell('K2').numFmt = '#,##0';
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: ultima, column: cols.length } };
    return wb;
}
export function nombreArchivo(cuad, hoy) { return 'CAMBIOS_PROGRAMACIONES_BD_PRECOODES' + (cuad ? '_C' + cuad : '') + '_' + hoy + '.xlsx'; }
