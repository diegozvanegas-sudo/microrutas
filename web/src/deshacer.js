// «↶ Deshacer» después de borrar: un aviso abajo, unos segundos. deshacer() vuelve a guardar lo borrado.
//   ofrecerDeshacer('PQR 441181 eliminado', async function () { … })
// dentro: la ventana abierta donde va el aviso (una ventana modal tapa lo demás). Devuelve cómo retirarlo antes de tiempo.
import { textoError } from './errores.js';
var SEGUNDOS = 8, caja = null, reloj = null;
function quitar() { clearTimeout(reloj); if (caja) caja.remove(); caja = null; }
export function ofrecerDeshacer(texto, deshacer, dentro) {
    quitar();
    var c = caja = document.createElement('div');
    c.className = 'aviso-deshacer';
    c.setAttribute('role', 'status');
    var t = document.createElement('span'), b = document.createElement('button');
    t.textContent = texto;
    b.type = 'button';
    b.textContent = '↶ Deshacer';
    b.onclick = async function () {
        clearTimeout(reloj);
        b.disabled = true;
        b.textContent = 'Recuperando…';
        try { await deshacer(); if (caja === c) quitar(); }
        catch (e) {
            // Sin señal, por ejemplo: queda el botón para intentarlo otra vez
            t.textContent = 'No se recuperó: ' + textoError(e) + '.';
            b.disabled = false; b.textContent = '↶ Intentar otra vez';
            reloj = setTimeout(function () { if (caja === c) quitar(); }, SEGUNDOS * 2000);
        }
    };
    c.append(t, b);
    (dentro || document.body).appendChild(c);
    reloj = setTimeout(function () { if (caja === c) quitar(); }, SEGUNDOS * 1000);
    return function () { if (caja === c) quitar(); };
}
