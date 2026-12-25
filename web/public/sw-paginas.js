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
// 🔔 Avisos del día (src/avisos.js): el texto llega de la función «avisos», solo con cantidades
self.addEventListener('push', function (ev) {
    var d = {};
    try { d = ev.data.json(); } catch (e) { /* sin texto */ }
    ev.waitUntil(self.registration.showNotification(d.titulo || 'Microrrutas', { body: d.cuerpo || 'Revise lo que tiene pendiente.', icon: 'icons/icono-192.png', tag: 'mi-dia', data: { abrir: d.abrir || 'mi_dia.html' } }));
});
self.addEventListener('notificationclick', function (ev) {
    ev.notification.close();
    var url = new URL(ev.notification.data && ev.notification.data.abrir || 'mi_dia.html', self.registration.scope);
    if (url.href.indexOf(self.registration.scope) !== 0) return;   // solo páginas de la app
    ev.waitUntil(self.clients.matchAll({ type: 'window' }).then(function (l) {
        var ya = l.filter(function (c) { return c.url.split('?')[0] === url.href; })[0];
        return ya ? ya.focus() : self.clients.openWindow(url.href);
    }));
});
