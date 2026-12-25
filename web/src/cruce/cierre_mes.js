// 📄 Cierre del mes por cuadrilla: cumplimiento, visitas vencidas y descuentos en un solo cuadro, comparado con el mes anterior.
// Solo junta lo que ya calculan el Cruce, Subsanaciones y Descuentos; no guarda nada.
import { cruzar, esHecho, rotulo, diaCorto, sumarDias } from './cruce.js';
import { rangoQuincena } from '../subsanaciones/programacion.js';
import { esOp, paraDescuento } from '../subsanaciones/estado.js';
import { claveFecha } from '../subsanaciones/util.js';
import { totales } from '../descuentos/descuentos.js';
import { esAdicion } from '../descuentos/tipos.js';

function cuad(c) { return String(c == null ? '' : c).trim().replace(/^C(UADRILLA)?\s*/i, '').replace(/^0+(?=\d)/, ''); }
function porNumero(a, b) { return (a === '') - (b === '') || Number(a) - Number(b) || a.localeCompare(b); }
export function mesAnterior(mes) { var p = mes.split('-').map(Number); return p[1] === 1 ? (p[0] - 1) + '-12' : p[0] + '-' + ('0' + (p[1] - 1)).slice(-2); }
// Hasta cuándo se mide: hoy, o una semana después de cerrar el mes (lo que tarda en llegar el último reporte)
export function corteMes(prog, hoy) { var fin = sumarDias(rangoQuincena(prog, 2).hasta, 7); return hoy < fin ? hoy : fin; }

// d: { prog, reportes, visitas (registros de Subsanaciones), descuentos, hoy }
export function cierreMes(d) {
    var mes = d.prog.mes, corte = corteMes(d.prog, d.hoy), filas = {};
    function de(c) {
        c = cuad(c);
        return filas[c] || (filas[c] = { cuad: c, prog: 0, debian: 0, hechos: 0, tarde: 0, faltan: [], visitas: 0, pendientes: 0, vencidas: 0, descuentos: 0, m2: 0, adicionado: 0 });
    }
    cruzar(d.prog, d.reportes, corte).todas.forEach(function (f) {
        var x = de(f.cuad), hecho = esHecho(f.estado);
        x.prog++;
        if (hecho) x.hechos++;
        if (f.estado === 'tarde') x.tarde++;
        // Debía ir: lo que ya tenía fecha cumplida (o no trae día en el Excel y el mes ya cerró)
        if (hecho || (f.plan ? f.plan <= corte : corte < d.hoy)) { x.debian++; if (!hecho) x.faltan.push(rotulo(f) + (f.plan ? ' (' + diaCorto(f.plan) + ')' : '')); }
    });
    (d.visitas || []).forEach(function (r) {
        if (claveFecha(r['FECHA DE LA VISITA']).slice(0, 6) !== mes.replace('-', '')) return;
        var x = de(r.CUADRILLA);
        x.visitas++;
        if (r.ESTADO === 'PENDIENTE') x.pendientes++;
        if (!esOp(r) && paraDescuento(r)) x.vencidas++;
    });
    (d.descuentos || []).forEach(function (t) {
        if (String(t.fecha || '').slice(0, 7) !== mes) return;
        var ad = esAdicion(t.tipo), vistas = {};
        (t.filas || []).forEach(function (f) {
            var x = de(f.cuad), area = totales([f], ad).descontar;
            if (ad) x.adicionado += area;
            else { x.m2 += area; if (!vistas[x.cuad]) { vistas[x.cuad] = 1; x.descuentos++; } }
        });
    });
    return { mes: mes, corte: corte, abierto: corte === d.hoy, filas: Object.keys(filas).sort(porNumero).map(function (c) { return conPct(filas[c]); }) };
}
function conPct(x) { x.pct = x.debian ? Math.round(100 * x.hechos / x.debian) : null; return x; }
export function sumar(filas) {
    var t = { cuad: 'Total', faltan: [] };
    ['prog', 'debian', 'hechos', 'tarde', 'visitas', 'pendientes', 'vencidas', 'descuentos', 'm2', 'adicionado'].forEach(function (k) { t[k] = filas.reduce(function (s, x) { return s + x[k]; }, 0); });
    return conPct(t);
}
// Agrega a cada fila su cumplimiento del mes anterior (null: no había programación de ese mes) y la diferencia en puntos
export function comparar(actual, antes) {
    var de = {};
    ((antes && antes.filas) || []).forEach(function (x) { de[x.cuad] = x.pct; });
    var filas = actual.filas.map(function (x) { return conDif(Object.assign({}, x), de[x.cuad]); });
    return Object.assign({}, actual, { filas: filas, total: conDif(sumar(actual.filas), antes ? sumar(antes.filas).pct : null) });
}
function conDif(x, p) { x.antes = p == null ? null : p; x.dif = x.antes == null || x.pct == null ? null : x.pct - x.antes; return x; }
export function soloCuads(c, cuads) { return cuads && cuads.length && c ? Object.assign({}, c, { filas: c.filas.filter(function (x) { return cuads.indexOf(x.cuad) !== -1; }) }) : c; }

export function textoDifMes(x) { return x.dif == null ? '—' : x.dif === 0 ? 'igual' : (x.dif > 0 ? '▲ ' : '▼ ') + Math.abs(x.dif) + ' pts'; }
var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function nombreMes(mes) { return MESES[Number(mes.slice(5)) - 1] + ' de ' + mes.slice(0, 4); }
function dmy(f) { return f.slice(8, 10) + '/' + f.slice(5, 7) + '/' + f.slice(0, 4); }

// Dos hojas para descargarHojas (subsanaciones/excel.js)
export function hojasCierre(c) {
    var hoja = function (nombre, cab, filas, anchos, largas, negrita) {
        var fondo = cab.map(function () { return ''; }), ajustar = cab.map(function (x, i) { return largas.indexOf(i) !== -1; });
        return { nombre: nombre, cab: cab, fondoCab: cab.map(function () { return 'FFD9EAD3'; }), anchos: anchos, miles: cab.map(function (x) { return /m²/.test(x); }),
            filas: filas.map(function (v, i) { return { v: v, fondo: negrita && i === filas.length - 1 ? cab.map(function () { return 'FFF1F5F9'; }) : fondo, ajustar: ajustar }; }) };
    };
    var celdas = function (x) { return [x.cuad === 'Total' ? 'Total' : x.cuad ? 'C' + x.cuad : 'Sin cuadrilla', x.prog, x.debian, x.hechos, x.tarde, x.debian - x.hechos, x.pct == null ? '' : x.pct, x.antes == null ? '' : x.antes, textoDifMes(x), x.visitas, x.pendientes, x.vencidas, x.descuentos, Math.round(x.m2), Math.round(x.adicionado)]; };
    var faltan = [];
    c.filas.forEach(function (x) { x.faltan.forEach(function (t) { var m = t.match(/^(.*?)(?: \((.*)\))?$/); faltan.push([x.cuad ? 'C' + x.cuad : 'Sin cuadrilla', m[1], m[2] || '']); }); });
    var hojas = [hoja('Cierre ' + c.mes, ['Cuadrilla', 'Programados', 'Debían ir al ' + dmy(c.corte), 'Ejecutados', 'De esos, tarde', 'Sin ejecutar', 'Cumplimiento %', 'Mes anterior %', 'Diferencia', 'Visitas', 'Pendientes por subsanar', 'Con plazo vencido', 'Descuentos', 'Área descontada m²', 'Área adicionada m²'],
        c.filas.concat([c.total]).map(celdas), [14, 13, 14, 12, 12, 12, 15, 15, 13, 10, 14, 13, 13, 16, 16], [], true)];
    if (faltan.length) hojas.push(hoja('Sin ejecutar', ['Cuadrilla', 'Lote o microrruta', 'Le tocaba'], faltan, [14, 24, 16], []));
    return hojas;
}
export function textoCierreMes(c) {
    return ['📄 *Cierre de ' + nombreMes(c.mes) + '*' + (c.abierto ? ' (va al ' + dmy(c.corte) + ')' : '')].concat(c.filas.concat([c.total]).map(function (x) {
        var s = [x.hechos + ' de ' + x.debian + (x.pct == null ? '' : ' (' + x.pct + ' %' + (x.dif ? ', ' + textoDifMes(x) : '') + ')')];
        if (x.vencidas) s.push(x.vencidas + (x.vencidas === 1 ? ' visita vencida' : ' visitas vencidas'));
        if (x.m2) s.push(Math.round(x.m2).toLocaleString('es-CO') + ' m² descontados');
        return (x.cuad === 'Total' ? '*Total*' : x.cuad ? '*C' + x.cuad + '*' : '*Sin cuadrilla*') + ': ' + s.join(' · ');
    })).join('\n');
}
