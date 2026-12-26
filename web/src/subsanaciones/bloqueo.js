// Un segundo Esc cierra el <dialog> aunque se anule «cancel»: se ataja desde la tecla
export function atajarEsc(doc, ocupado) {
    doc.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && ocupado()) ev.preventDefault(); }, true);
}
// Mientras una ventana guarda no se puede cerrar (× , Cancelar y Esc): al responder la base cerraría lo que se abrió después.
// poner() se puede repetir para volver a contar el tope. El tope es la salida si la base no responde nunca: a los 45 s se
// deja cerrar otra vez; quien guarda debe comprobar que la ventana sigue siendo la misma antes de cerrarla o escribir en ella.
export function bloqueoCierre(dlg, botones, opciones) {
    var o = opciones || {}, doc = o.doc || document, puesto = false, reloj = null;
    function fijar(si) {
        puesto = si;
        botones.forEach(function (b) { b.disabled = si; });
        clearTimeout(reloj);
        reloj = si ? setTimeout(function () { fijar(false); if (o.tarde) o.tarde(); }, o.tope || 45000) : null;
    }
    dlg.addEventListener('cancel', function (ev) { if (puesto) ev.preventDefault(); });
    atajarEsc(doc, function () { return puesto; });
    return { poner: function () { fijar(true); }, quitar: function () { fijar(false); }, puesto: function () { return puesto; } };
}
