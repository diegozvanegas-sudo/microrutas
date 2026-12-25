// 🌧 Lluvia de cada día en Medellín (mm), para explicar atrasos. Sale de Open-Meteo (open-meteo.com, datos CC BY 4.0), gratis y
// sin clave. Solo se manda el centro de la ciudad y las fechas: nada de lotes, cuadrillas ni de quien consulta.
// Es un dato de modelo para toda la ciudad: sirve de apoyo, no de prueba de que llovió en un lote.
var GUARDADO = 'lluvia_dias', PUNTO = 'latitude=6.25&longitude=-75.57&daily=precipitation_sum&timezone=America%2FBogota';
export var LLUVIA_FUERTE = 10;   // mm en el día
function mas(f, n) { var d = new Date(f + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
// El pronóstico guarda unos 90 días hacia atrás; lo más viejo sale del archivo
export function urlLluvia(desde, hasta, hoy) {
    return (desde < mas(hoy, -80) ? 'https://archive-api.open-meteo.com/v1/archive?' : 'https://api.open-meteo.com/v1/forecast?') + PUNTO + '&start_date=' + desde + '&end_date=' + hasta;
}
// dep: { almacen, traer(url) -> json, hoy } → { 'aaaa-mm-dd': mm } de los días que ya pasaron y hoy. Sin conexión: lo guardado
export async function lluviaDias(desde, hasta, dep) {
    var g = {}, out = {}, faltan = [];
    try { g = JSON.parse(dep.almacen.getItem(GUARDADO)) || {}; } catch (e) { /* vacío */ }
    for (var f = desde; f <= hasta && f <= dep.hoy; f = mas(f, 1)) if (typeof g[f] === 'number') out[f] = g[f]; else faltan.push(f);
    if (!faltan.length) return out;
    try {
        var d = (await dep.traer(urlLluvia(faltan[0], faltan[faltan.length - 1], dep.hoy))).daily;
        d.time.forEach(function (t, i) {
            var mm = d.precipitation_sum[i];
            if (typeof mm !== 'number') return;
            out[t] = mm;
            if (t < mas(dep.hoy, -2)) g[t] = mm;   // los últimos días todavía se corrigen: no se guardan
        });
        dep.almacen.setItem(GUARDADO, JSON.stringify(g));
    } catch (e) { /* sin señal o sin espacio: queda lo que haya */ }
    return out;
}
export function traerJson(url) {
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 8000);
    return fetch(url, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' }).then(function (r) { if (!r.ok) throw new Error('lluvia ' + r.status); return r.json(); }).finally(function () { clearTimeout(t); });
}
export function textoMm(mm) { return mm == null ? '' : mm < 0.1 ? '0' : mm < 10 ? String(Math.round(mm * 10) / 10).replace('.', ',') : String(Math.round(mm)); }
