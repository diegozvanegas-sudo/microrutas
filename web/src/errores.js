// Un error en palabras: qué pasó y qué hacer. Los mensajes de Supabase y de los lectores de archivos llegan en inglés.
export var EXCEL_DANIADO = 'el archivo está dañado o no es un Excel .xlsx. Ábralo en Excel, guárdelo de nuevo como .xlsx y vuelva a elegirlo';
// Falla del servidor (5xx, tiempo agotado): el mensaje en inglés no le dice nada a quien está en campo
export var SIN_RESPUESTA = 'la base de datos no respondió. Espere un momento e intente de nuevo';
export function esFallaServidor(e) {
    return /^(XX|57|53|08|PGRST00)/.test(String(e.code || '')) || e.status >= 500 || /internal server error|bad gateway|service unavailable|gateway time-?out|statement timeout/i.test(e.message || e);
}
// 502/503/504, tiempo agotado o base sin cupo ni conexión (57, 53, 08, PGRST00x): se pasa sola, se trata como falta de señal.
// El resto de las fallas del servidor (XX000, 500) es fija: ni es un rechazo del dato ni se arregla reintentando de una
export function esCaidaPasajera(e) {
    return /^(57|53|08|PGRST00)/.test(String(e.code || '')) || [502, 503, 504, 520, 521, 522, 523, 524].indexOf(e.status) !== -1 ||
        /bad gateway|service unavailable|gateway time-?out|statement timeout/i.test(e.message || e);
}
export function textoError(e) {
    if (!e) return 'error desconocido';
    var m = typeof e === 'string' ? e : String(e.message || '');
    if (e.code === 'PGRST301' || /JWT|not authenticated|invalid refresh token/i.test(m)) return 'su sesión venció. Recargue la página y vuelva a entrar';
    if (e.code === 'PGRST116' || /JSON object requested/i.test(m)) return 'ya no está en la base o lo registró otra persona';
    if (e.code === '42501' || /row-level security/i.test(m)) return 'su usuario no tiene permiso para esto';
    if (/failed to fetch|networkerror|load failed|fetch failed/i.test(m)) return 'no hay conexión. Revise la señal e intente de nuevo';
    if (/end of central directory|is this a zip|corrupted zip|end of data reached|unsupported zip|reading 'sheets'/i.test(m)) return EXCEL_DANIADO;
    if (esFallaServidor(e)) return SIN_RESPUESTA;
    // Un <script> que no se pudo descargar llega como un evento, sin mensaje
    if (!m) return e.type === 'error' ? 'no se pudo descargar. Revise la conexión a internet' : typeof e === 'object' ? 'error desconocido' : String(e);
    return m;
}
