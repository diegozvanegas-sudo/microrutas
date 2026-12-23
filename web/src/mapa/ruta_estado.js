// Estado de la visita en la pre-ruta y la fecha del Excel. La página del mapa las llama; no pintan nada.
import { fechaPlan } from '../subsanaciones/programacion.js';

// PENDIENTE se ve ámbar (falta subsanar). CERRADO, gris. Lo demás ya está revisado.
export function estadoDeVisita(e) {
    return e === 'PENDIENTE' ? 'subsanar' : e === 'CERRADO' ? 'cerrado' : 'hecho';
}

// Quincena del calendario: del 1 al 15, o del 16 al último día. Al empezar la siguiente, el lote vuelve a su color.
export function inicioQuincena(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() <= 15 ? 1 : 16);
}

// La misma regla que fechaPlan. Si el Excel no trae semana o día, no hay fecha.
export function fechaProgramada(mes, semana, dia) {
    if (semana == null || dia == null) return '';
    return fechaPlan(mes, semana, dia);
}
