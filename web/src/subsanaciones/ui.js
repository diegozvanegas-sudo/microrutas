// Piezas de interfaz compartidas: avisos, toast y la ventana de confirmación.

export var $ = function (id) { return document.getElementById(id); };

export function toast(msg) { var t = $('toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(function () { t.style.display = 'none'; }, 3500); }
export function aviso(html, error) { $('aviso').innerHTML = html ? '<div class="aviso' + (error ? ' error' : '') + '">' + html + '</div>' : ''; }

// Ventana de confirmación de la página (el confirm() del navegador no aparece en algunos celulares).
// Devuelve una promesa con true (aceptó) o false. Con botonNo (dos opciones): false = ese botón, null = cerró sin elegir.
// La página que no trae la ventana en su HTML la recibe aquí, la primera vez.
function ventanaConfirmar() {
    var d = document.createElement('dialog');
    d.id = 'dlg-confirmar';
    d.setAttribute('aria-labelledby', 'conf-titulo');
    d.innerHTML = '<div class="cuerpo"><h2 id="conf-titulo"></h2><p id="conf-texto"></p><div class="pie">' +
        '<button type="button" class="secundario" id="conf-no"></button><button type="button" class="peligro-fuerte" id="conf-si"></button></div></div>';
    return document.body.appendChild(d);
}
export function confirmar(titulo, texto, boton, botonNo) {
    var d = $('dlg-confirmar') || ventanaConfirmar();
    $('conf-titulo').textContent = titulo;
    $('conf-texto').textContent = texto || '';
    $('conf-si').textContent = boton || 'Aceptar';
    $('conf-no').textContent = botonNo || 'Cancelar';
    return new Promise(function (listo) {
        var fin = function (si) { $('conf-si').onclick = $('conf-no').onclick = d.onclose = null; if (d.open) d.close(); listo(si); };
        $('conf-si').onclick = function () { fin(true); };
        $('conf-no').onclick = function () { fin(false); };
        // Esc o "atrás" del celular. El aviso de cierre llega un momento después: si ya se abrió otra pregunta, no es de ella
        d.onclose = function () { if (!d.open) fin(botonNo ? null : false); };
        d.showModal();
        $('conf-no').focus();
    });
}
