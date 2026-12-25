// Un error en palabras: qué pasó y qué hacer. Los mensajes de Supabase y de los lectores de archivos llegan en inglés.
export var EXCEL_DANIADO = 'el archivo está dañado o no es un Excel .xlsx. Ábralo en Excel, guárdelo de nuevo como .xlsx y vuelva a elegirlo';
export function textoError(e) {
    if (!e) return 'error desconocido';
    var m = typeof e === 'string' ? e : String(e.message || '');
    if (e.code === 'PGRST301' || /JWT|not authenticated|invalid refresh token/i.test(m)) return 'su sesión venció. Recargue la página y vuelva a entrar';
    if (e.code === 'PGRST116' || /JSON object requested/i.test(m)) return 'ya no está en la base o lo registró otra persona';
    if (e.code === '42501' || /row-level security/i.test(m)) return 'su usuario no tiene permiso para esto';
    if (/failed to fetch|networkerror|load failed|fetch failed/i.test(m)) return 'no hay conexión. Revise la señal e intente de nuevo';
    if (/end of central directory|is this a zip|corrupted zip|end of data reached|unsupported zip|reading 'sheets'/i.test(m)) return EXCEL_DANIADO;
    // Un <script> que no se pudo descargar llega como un evento, sin mensaje
    if (!m) return e.type === 'error' ? 'no se pudo descargar. Revise la conexión a internet' : typeof e === 'object' ? 'error desconocido' : String(e);
    return m;
}
