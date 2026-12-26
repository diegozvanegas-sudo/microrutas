// El aviso de abajo (#toast) siempre a la vista. Una ventana abierta con showModal() tapa todo lo de la página: el aviso
// salía detrás («Indique la microrruta o el lote» no se veía y parecía que Guardar no hacía nada). Mientras se ve el aviso se
// pasa a la ventana de encima, y al ocultarse o cerrarse la ventana vuelve a su sitio. Cada página sigue con su propio toast().
export function iniciarToastEncima(doc) {
    var d = doc || document, t = d.getElementById('toast');
    if (!t || t.dataset.encima) return;
    t.dataset.encima = '1';
    if (!t.hasAttribute('role')) t.setAttribute('role', 'status');
    var w = d.defaultView;
    function visible() { var s = w.getComputedStyle(t); return t.classList.contains('ver') || (s.display !== 'none' && s.opacity !== '0'); }
    function volver() { if (t.parentNode !== d.body) d.body.appendChild(t); }
    // La de encima: la que tiene el cursor o la que se ve en el centro (puede haber una confirmación sobre otra ventana)
    function ventana() {
        var abiertas = Array.prototype.filter.call(d.querySelectorAll('dialog[open]'), function (x) { return x.matches(':modal'); });
        if (abiertas.length < 2) return abiertas[0] || null;
        var e = d.elementFromPoint(w.innerWidth / 2, w.innerHeight / 2), foco = d.activeElement;
        var v = (foco && foco.closest('dialog[open]')) || (e && e.closest('dialog[open]'));
        return abiertas.indexOf(v) !== -1 ? v : abiertas[abiertas.length - 1];
    }
    function acomodar() {
        var v = t.textContent && visible() ? ventana() : null;
        if (!v) return volver();
        if (t.parentNode === v) return;
        v.appendChild(t);
        v.addEventListener('close', volver, { once: true });
    }
    new w.MutationObserver(acomodar).observe(t, { attributes: true, attributeFilter: ['class', 'style'], childList: true, characterData: true, subtree: true });
}
