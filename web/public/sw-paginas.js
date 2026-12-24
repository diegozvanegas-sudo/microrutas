// La usa el service worker (vite.config.js): una página guardada solo sirve si su CSS sigue en la caché.
// Si no, el celular abría el HTML viejo (el despliegue ya borró ese archivo) y el mapa salía sin estilos.
function paginaGuardadaSirve(cachedResponse) {
    if (!cachedResponse) return null;
    return cachedResponse.clone().text().then(function (html) {
        var m = html.match(/href="(\.\/assets\/[^"]+\.css)"/);
        if (!m) return cachedResponse;
        var cssUrl = new URL(m[1], self.registration.scope).href;
        return caches.match(cssUrl).then(function (hit) { return hit ? cachedResponse : null; });
    }).catch(function () { return null; });
}
