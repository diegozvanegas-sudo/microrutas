// 🔔 Avisos en el celular: activar o quitar los de este equipo (tabla avisos_equipos, 0051). El botón solo sale si hay llave
// pública (LLAVE_PUBLICA, la da scripts/activar_avisos.mjs --llaves; no es secreta) y el navegador los permite.
export var LLAVE_PUBLICA = '';
export function llaveABytes(b64) {
    var t = atob(String(b64).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(b64).length + 3) % 4));
    return Uint8Array.from(t, function (c) { return c.charCodeAt(0); });
}
export function sePuede(w, llave) { return !!llave && 'serviceWorker' in w.navigator && 'PushManager' in w && 'Notification' in w; }
// dep: { supabase, w: window, llave }
async function suscripcion(dep) { var reg = await dep.w.navigator.serviceWorker.getRegistration(); return { reg: reg, sus: reg ? await reg.pushManager.getSubscription() : null }; }
export async function estadoAvisos(dep) {
    if (!sePuede(dep.w, dep.llave)) return 'no';
    var s = (await suscripcion(dep)).sus;
    var r = await dep.supabase.from('avisos_equipos').select('direccion').eq('direccion', s ? s.endpoint : '').limit(1);
    if (r.error) return 'no';   // sin la 0051 o sin señal: no se ofrece
    return r.data.length ? 'activo' : 'apagado';
}
export async function activarAvisos(dep) {
    if ((await dep.w.Notification.requestPermission()) !== 'granted') throw new Error('El navegador no tiene permiso para avisar. Actívelo en los ajustes del sitio.');
    var x = await suscripcion(dep);
    if (!x.reg) throw new Error('La app todavía se está instalando en este equipo. Recargue e intente de nuevo.');
    var s = x.sus || await x.reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: llaveABytes(dep.llave) }), k = s.toJSON().keys;
    var r = await dep.supabase.from('avisos_equipos').insert({ direccion: s.endpoint, p256dh: k.p256dh, auth: k.auth });
    if (r.error && r.error.code === '23505') {   // la dirección quedó de otra cuenta en este mismo equipo: se pide una nueva
        await s.unsubscribe();
        throw new Error('Este equipo tenía avisos de otra cuenta y ya se quitaron. Toque otra vez para activarlos.');
    }
    if (r.error) { await s.unsubscribe(); throw r.error; }
}
export async function quitarAvisos(dep) {
    var s = (await suscripcion(dep)).sus;
    if (!s) return;
    var r = await dep.supabase.from('avisos_equipos').delete().eq('direccion', s.endpoint);
    await s.unsubscribe();   // aunque no haya señal, este equipo deja de recibir
    if (r.error) throw r.error;
}
