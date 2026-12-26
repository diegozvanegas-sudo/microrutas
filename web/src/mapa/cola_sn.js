// ✅ Sin novedad de LV/RyT y de tramos tocado en el mapa sin señal: queda en este equipo hasta que la base lo acepta.
// Clave aparte de las colas de ✅ Revisión y 🚶 Tramos (esas páginas las guardan en memoria y pisarían lo del mapa).
// Lo suben el mapa, Revisión y Tramos, la que se abra primero con señal: { 'rev:<id>' | 'tramo:<id>': { tabla, fila } }
import { esErrorDeRed } from '../subsanaciones/cola_visitas.js';
export var CLAVE_SN = 'mapa_sn_cola';
var TABLA = { rev: 'revisiones', tramo: 'tramos_revisar' };
function leer(almacen) { try { return JSON.parse(almacen.getItem(CLAVE_SN)) || {}; } catch (e) { return {}; } }
function escribir(almacen, c) {
    try { if (Object.keys(c).length) almacen.setItem(CLAVE_SN, JSON.stringify(c)); else almacen.removeItem(CLAVE_SN); return true; } catch (e) { return false; }
}
// que: 'rev' | 'tramo' → true si cupo
export function ponerSN(almacen, que, fila) { var c = leer(almacen); c[que + ':' + fila.id] = { fila: fila, t: Date.now() }; return escribir(almacen, c); }
export function quitarSN(almacen, que, id) { var c = leer(almacen); delete c[que + ':' + id]; return escribir(almacen, c); }
export function enSN(almacen, que, id) { return !!leer(almacen)[que + ':' + id]; }
export function filasSN(almacen, que) { var c = leer(almacen); return Object.keys(c).filter(function (k) { return k.indexOf(que + ':') === 0; }).map(function (k) { return c[k].fila; }); }
var subiendo = false;
// → { subidas: [{ que, fila }], error: el último rechazo de la base ('' si ninguno) }. Lo que no entra se queda en el equipo
export async function subirSN(almacen, supabase, usuarioId) {
    var r = { subidas: [], error: '' }, c = leer(almacen), ks = Object.keys(c);
    if (subiendo || !ks.length || !supabase || !usuarioId) return r;
    subiendo = true;
    try {
        for (var i = 0; i < ks.length; i++) {
            var que = ks[i].split(':')[0], t = c[ks[i]].t, fila = Object.assign({}, c[ks[i]].fila, que === 'tramo' ? { usuario: usuarioId } : {}), res;
            try { res = await supabase.from(TABLA[que]).upsert(fila, { onConflict: 'id' }).select().single(); } catch (e) { res = { error: e }; }
            if (res.error && res.status && !res.error.status) res.error.status = res.status;
            if (res.error) { if (esErrorDeRed(res.error)) break; r.error = res.error.message || String(res.error); continue; }
            var ya = leer(almacen);
            if (ya[ks[i]] && ya[ks[i]].t === t) { delete ya[ks[i]]; escribir(almacen, ya); }
            r.subidas.push({ que: que, fila: res.data || fila });
        }
    } finally { subiendo = false; }
    return r;
}
