// Cuándo vence un PQR abierto: 15 días hábiles después de su fecha (lo fijó la interventoría el 24/12/2026), sin contar
// sábados, domingos ni festivos de Colombia. Ojo: en las visitas el sábado sí es hábil (requerimiento/listos.js).
import { esFestivo } from '../horas/distribucion.js';
export var PLAZO_PQR = 15;
function mas(f, n) { return new Date(Date.parse(f + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); }
function habil(f) { return new Date(f + 'T00:00:00Z').getUTCDay() !== 6 && !esFestivo(f); }
function dias(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5); }
export function venceEl(fecha) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fecha || '')) || isNaN(Date.parse(fecha))) return '';
    var f = fecha;
    for (var van = 0; van < PLAZO_PQR;) { f = mas(f, 1); if (habil(f)) van++; }
    return f;
}
// → { vence, lleva, resta (días calendario; negativo si ya venció), nivel: 'vencido' | 'hoy' | 'pronto' | '', texto } o null
// (respondido, trasladado o sin fecha)
export function plazoPqr(p, hoy) {
    var vence = p && (p.estado || 'abierto') === 'abierto' ? venceEl(p.fecha_pqr) : '';
    if (!vence) return null;
    var lleva = Math.max(0, dias(p.fecha_pqr, hoy)), resta = dias(hoy, vence), corta = vence.slice(8) + '/' + vence.slice(5, 7);
    return { vence: vence, lleva: lleva, resta: resta, nivel: resta < 0 ? 'vencido' : resta === 0 ? 'hoy' : resta <= 5 ? 'pronto' : '',
        texto: (lleva === 0 ? 'Llegó hoy' : 'Lleva ' + lleva + (lleva === 1 ? ' día' : ' días')) + ' · ' + (resta < 0 ? 'venció el ' + corta : resta === 0 ? 'vence hoy' : 'vence el ' + corta) };
}
// Los que vencen primero, arriba; los que no tienen fecha, al final
export function porVencer(a, b) { return (venceEl(a.fecha_pqr) || '9').localeCompare(venceEl(b.fecha_pqr) || '9'); }
