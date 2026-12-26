// Desplazamiento animado, salvo que el equipo tenga puesto «reducir movimiento»
export function comoMover(w) {
    var v = w || window;
    return v.matchMedia && v.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}
