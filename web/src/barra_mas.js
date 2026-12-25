// Barra fija de abajo (Requerimientos y Radicar). En el celular solo se ven las dos acciones principales y el aviso
// «Falta…» en un renglón; «⋯ Más» muestra el resto (los que llevan la clase .extra). En el computador se ve todo.
export function iniciarBarraMas(barra) {
    var btn = barra.querySelector('.barra-mas'), aviso = barra.querySelector('.sub');
    function poner(abierta) {
        barra.classList.toggle('abierta', abierta);
        btn.setAttribute('aria-expanded', String(abierta));
        btn.textContent = abierta ? '✕ Menos' : '⋯ Más';
    }
    btn.addEventListener('click', function () { poner(!barra.classList.contains('abierta')); });
    aviso.addEventListener('click', function () { poner(!barra.classList.contains('abierta')); });
    barra.addEventListener('click', function (ev) { if (ev.target.closest('.extra')) poner(false); });
    document.addEventListener('click', function (ev) { if (!barra.contains(ev.target)) poner(false); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') poner(false); });
    poner(false);
}
