// Colores de las cuadrillas del Mapa rápido. C1 a C10 no se mueven.
// C11 usaba el mismo azul que C1 (11 % 10 = 1). Tiene uno propio, más claro, para distinguirlo también con daltonismo.
export var COLORES_CUADRILLA = ['#16a34a', '#2563eb', '#dc2626', '#9333ea', '#ea580c', '#0891b2', '#be123c', '#4d7c0f', '#ca8a04', '#0f766e'];
export var COLOR_C11 = '#f9a8d4';

export function colorCuadrilla(c) {
    var n = Number(c);
    if (!Number.isFinite(n)) return '#64748b';
    if (n === 11) return COLOR_C11;
    return COLORES_CUADRILLA[Math.abs(n) % COLORES_CUADRILLA.length];
}

function canal(c) {
    c = c / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function luz(hex) {
    var n = parseInt(String(hex).slice(1), 16);
    return 0.2126 * canal((n >> 16) & 255) + 0.7152 * canal((n >> 8) & 255) + 0.0722 * canal(n & 255);
}
// Relación de contraste WCAG entre dos colores #rrggbb.
export function contraste(a, b) {
    var hi = Math.max(luz(a), luz(b)), lo = Math.min(luz(a), luz(b));
    return (hi + 0.05) / (lo + 0.05);
}
// Letra de la etiqueta de cuadrilla: blanca si llega a 4,5; si no, casi negra. El color del lote no cambia.
export function colorTextoCuadrilla(c) {
    var fondo = colorCuadrilla(c);
    return contraste('#ffffff', fondo) >= 4.5 ? '#ffffff' : '#111827';
}
