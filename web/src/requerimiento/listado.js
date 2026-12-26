// Listado de requerimientos: en la base (tabla requerimientos, 0049) con copia en este equipo. Sin la tabla o sin señal,
// sigue funcionando solo con la copia, como antes.
//   var l = crearListado({ supabase, leer, guardar })   leer() / guardar(lista): la copia del equipo (req_historial)
//   l.lista() · l.poner(fila) -> false si no cupo en el equipo · await l.quitar(id) · await l.sincronizar() -> { donde, avisos }
// En la fila: pendiente = falta subirla · visto = hora de la base cuando se bajó (no depende del reloj del equipo)
import { porPartes } from '../delta.js';
import { borrarFila } from '../borrar.js';
import { textoError } from '../errores.js';

var TOPE = 200;   // en este equipo; la base los guarda todos
var MARCAS = ['pendiente', 'visto', 'quien', 'usuario', 'estado', 'creado', 'id'];
function faltaTabla(e) { return e.code === 'PGRST205' || e.code === '42P01'; }
export function aFila(x) {
    var datos = Object.assign({}, x);
    MARCAS.forEach(function (k) { delete datos[k]; });
    return { id: x.id, datos: datos, estado: x.estado || 'Borrador' };
}
export function deFila(r) {
    return Object.assign({}, r.datos, { id: r.id, estado: r.estado, creado: r.creado, visto: r.actualizado, quien: r.quien || '', usuario: r.usuario || null });
}
function porCreado(a, b) { return String(b.creado || '').localeCompare(String(a.creado || '')); }
// Junta la copia del equipo con lo que llegó de la base -> { lista, subir, avisos }
// Lo que nunca subió, sube. Lo corregido aquí sube si nadie más lo cambió; si lo cambiaron, quedan los dos.
export function juntar(local, base, nuevoId) {
    var deBase = {}, lista = base.slice(), subir = [], avisos = 0;
    base.forEach(function (b) { deBase[b.id] = b; });
    local.forEach(function (x) {
        var b = deBase[x.id];
        if (!x.pendiente && x.visto) return;                   // ya estaba en la base: manda ella (y si la borraron, no vuelve)
        if (b && x.visto !== b.visto) {
            if (JSON.stringify(plano(aFila(x))) === JSON.stringify(plano(aFila(b)))) return;   // la subida anterior sí había llegado
            x = Object.assign({}, x, { id: nuevoId(), asunto: '(Copia de este equipo) ' + (x.asunto || '') });
            delete x.visto;
            avisos++;
        } else if (b) lista = lista.filter(function (y) { return y !== b; });
        x = Object.assign({}, x, { pendiente: true });
        lista.push(x);
        subir.push(x);
    });
    return { lista: lista.sort(porCreado), subir: subir, avisos: avisos };
}
// jsonb no conserva el orden de las claves ni la hora de la última modificación importa para saber si es lo mismo
function plano(v) {
    if (Array.isArray(v)) return v.map(plano);
    if (!v || typeof v !== 'object') return v == null ? null : v;
    return Object.keys(v).filter(function (k) { return k !== 'modificado' && v[k] != null; }).sort().map(function (k) { return [k, plano(v[k])]; });
}
export function idNuevo() { return 'R' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

export function crearListado(dep) {
    var filas = dep.leer(), donde = 'equipo', enCurso = null;
    // En el equipo caben 200: primero lo que falta por subir, luego lo más nuevo. Sin la base no se recorta nada pendiente
    function copia() {
        var faltan = filas.filter(function (x) { return x.pendiente; });
        var resto = filas.filter(function (x) { return !x.pendiente; }).slice(0, Math.max(0, TOPE - faltan.length));
        return dep.guardar(faltan.concat(resto).sort(porCreado));
    }
    async function subir(x) {
        var res = await dep.supabase.from('requerimientos').upsert(aFila(x), { onConflict: 'id' }).select().single();
        if (res.error) throw res.error;
        var r = deFila(res.data);
        filas = filas.map(function (y) {
            if (y.id !== x.id) return y;
            // Se corrigió mientras subía: sigue pendiente, sobre la versión que acaba de quedar
            return y === x ? r : Object.assign({}, y, { visto: r.visto, quien: r.quien, usuario: r.usuario });
        });
    }
    async function correr() {
        if (!dep.supabase) return { donde: donde, avisos: 0, error: '' };
        try {
            var base = (await porPartes(async function (a, b) {
                var res = await dep.supabase.from('requerimientos').select('*').order('creado', { ascending: false }).order('id').range(a, b);
                if (res.error) throw res.error;
                return res.data;
            })).map(deFila);
            var j = juntar(filas, base, idNuevo);
            filas = j.lista;
            donde = 'base';
            // Uno que falla no frena los demás: queda pendiente y se devuelve el motivo
            var fallo = null;
            for (var i = 0; i < j.subir.length; i++) {
                try { await subir(j.subir[i]); } catch (e) { if (faltaTabla(e)) throw e; fallo = fallo || e; }
            }
            copia();
            return { donde: donde, avisos: j.avisos, error: fallo ? textoError(fallo) : '' };
        } catch (e) {
            // Sin la tabla no hay a dónde subir: no se marca como pendiente (al existir, sube lo que nunca subió)
            if (faltaTabla(e)) { donde = 'equipo'; filas = filas.map(function (x) { x = Object.assign({}, x); if (!x.visto) delete x.pendiente; return x; }); }
            copia();
            return { donde: donde, avisos: 0, error: faltaTabla(e) ? '' : textoError(e) };
        }
    }
    function sincronizar() {
        // Si se guardó algo mientras subía, se da otra vuelta
        if (enCurso) return enCurso.then(function (r) { return filas.some(function (x) { return x.pendiente; }) && !r.error ? sincronizar() : r; });
        enCurso = correr().finally(function () { enCurso = null; });
        return enCurso;
    }
    return {
        lista: function () { return filas; },
        donde: function () { return donde; },
        sincronizar: sincronizar,
        poner: function (fila) {
            var i = filas.findIndex(function (x) { return x.id === fila.id; }), antes = filas;
            var ya = antes[i] || {};
            fila = Object.assign({}, fila, { pendiente: true });
            ['visto', 'quien', 'usuario'].forEach(function (k) { if (ya[k]) fila[k] = ya[k]; });
            filas = i === -1 ? [fila].concat(filas) : filas.map(function (x, k) { return k === i ? fila : x; });
            if (copia()) return true;
            filas = antes;
            return false;
        },
        // Lo que ya está en la base se borra allá primero: sin señal o si es de otra persona, no se quita de aquí
        quitar: async function (id) {
            var x = filas.find(function (y) { return y.id === id; });
            if (x && x.visto && await borrarFila(dep.supabase, 'requerimientos', id) === 'ajeno') throw new Error('Lo hizo otra persona: solo ella o el administrador lo pueden borrar');
            filas = filas.filter(function (y) { return y.id !== id; });
            copia();
        }
    };
}
