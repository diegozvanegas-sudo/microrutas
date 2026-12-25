// 🎤 Dictar por voz en un cuadro de texto. Usa el reconocimiento del navegador (Chrome, Edge, Safari): el audio lo procesa el
// servicio del navegador, no esta app. Donde no existe, el botón no sale y queda el micrófono del teclado.
//   ponerDictado(textarea, toast)
function motor() { return typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null; }
// Une lo que ya estaba con lo dictado: un espacio, y mayúscula al empezar o después de punto
export function unirDictado(antes, dicho) {
    dicho = String(dicho || '').trim().replace(/\s+/g, ' ');
    if (!dicho) return antes;
    var base = String(antes || '').replace(/[ \t]+$/, '');
    if (!base || /[.!?\n]$/.test(base)) dicho = dicho.charAt(0).toUpperCase() + dicho.slice(1);
    return base + (base && !/\n$/.test(base) ? ' ' : '') + dicho;
}
var ERRORES = { 'not-allowed': 'El navegador no tiene permiso para usar el micrófono. Actívelo en el candado de la dirección.', 'service-not-allowed': 'Este navegador no deja dictar aquí. Use el micrófono del teclado.',
    network: 'No hay conexión para dictar. Escriba o use el micrófono del teclado.', 'no-speech': 'No se escuchó nada. Intente de nuevo.', 'audio-capture': 'No se encontró un micrófono.' };
var activo = null;   // uno a la vez
export function ponerDictado(campo, toast) {
    var Motor = motor();
    if (!Motor || !campo || campo.dataset.dictado) return;
    campo.dataset.dictado = '1';
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'dictar'; b.title = 'Dictar por voz (el audio lo procesa el navegador)';
    function pintar(si) { b.setAttribute('aria-pressed', si); b.textContent = si ? '⏹ Parar' : '🎤 Dictar'; }
    pintar(false);
    var r = null;
    b.onclick = function (ev) {
        ev.preventDefault();   // dentro de un <label>, el toque no debe mover el cursor
        if (r) return r.stop();
        if (activo) activo.stop();
        r = activo = new Motor();
        r.lang = 'es-CO'; r.continuous = true; r.interimResults = false;
        r.onresult = function (e) {
            for (var i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) {
                campo.value = unirDictado(campo.value, e.results[i][0].transcript);
                campo.dispatchEvent(new Event('input', { bubbles: true }));
                campo.dispatchEvent(new Event('change', { bubbles: true }));
            }
        };
        r.onerror = function (e) { if (e.error !== 'aborted') toast(ERRORES[e.error] || 'No se pudo dictar. Use el micrófono del teclado.'); };
        var este = r;
        r.onend = function () { if (activo === este) activo = null; r = null; pintar(false); };
        try { r.start(); pintar(true); } catch (e) { r = activo = null; pintar(false); }
    };
    // Al cerrar la ventana donde está el cuadro, se apaga el micrófono
    var d = campo.closest('dialog');
    if (d) d.addEventListener('close', function () { if (r) r.stop(); });
    campo.insertAdjacentElement('afterend', b);
}
