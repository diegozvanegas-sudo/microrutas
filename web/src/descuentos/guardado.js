// Dónde quedan los descuentos: en la base (tabla «descuentos», migración 0027), compartidos por todo el equipo, y siempre
// una copia en este equipo. Si la tabla todavía no existe o no hay señal, sirve con la copia del equipo y lo dice; cuando
// vuelve la base, lo que estaba solo en el equipo se sube. Las fotos y las imágenes no se guardan (son pesadas): el dibujo
// del área sí, así que las imágenes del mapa se vuelven a armar solas al abrir un descuento.
//
//   var g = crearGuardado(supabase, almacen);
//   g.leer()          -> { lista, donde: 'base' | 'equipo', aviso }
//   g.guardar(d)      -> { lista, donde, aviso }
//   g.borrar(id)      -> { lista, donde, aviso }
import { aFila, deFila } from './descuentos.js';
import { borrarFila } from '../borrar.js';
import { plan as planDelta, aplicar as aplicarDelta, porPartes } from '../delta.js';

var CLAVE = 'descuentos_lista';
var MARCA = 'descuentos_marca';
// La tabla la ve todo el equipo y al salir no se borra la copia: la marca no depende de la cuenta.
var USUARIO = 'todos';
export var SIN_TABLA = 'Los descuentos se guardan solo en este equipo: falta aplicar la migración 0027_descuentos.sql en Supabase para verlos en el celular y en otros computadores.';
export var CAMBIO_OTRO = 'Otra persona cambió después un descuento que usted corrigió sin señal: quedó el de ella. Revíselo.';
export var SIN_BASE = 'Sin conexión con la base: los descuentos quedan en este equipo y se suben cuando vuelva.';

function faltaTabla(e) { return !!e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|could not find the table/i.test(e.message || '')); }
function porFecha(a, b) { return String(b.fecha || '').localeCompare(String(a.fecha || '')) || String(b.actualizado || '').localeCompare(String(a.actualizado || '')); }

export function crearGuardado(supabase, almacen) {
    almacen = almacen || (typeof localStorage !== 'undefined' ? localStorage : null);
    var pudoGuardar = true;
    function local() { try { return JSON.parse(almacen.getItem(CLAVE)) || []; } catch (e) { return []; } }
    function aLocal(lista) { try { almacen.setItem(CLAVE, JSON.stringify(lista)); } catch (e) { pudoGuardar = false; /* sin espacio: queda en la base */ } return lista.slice().sort(porFecha); }
    function hoy() { var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
    function leerMarca() { try { return JSON.parse(almacen.getItem(MARCA)) || null; } catch (e) { return null; } }
    function guardarMarca(m) {
        try {
            if (m) almacen.setItem(MARCA, JSON.stringify(m));
            else if (typeof almacen.removeItem === 'function') almacen.removeItem(MARCA);
        } catch (e) { /* sin espacio: la próxima vez se baja todo */ }
    }
    function motivo(error) { return faltaTabla(error) ? SIN_TABLA : SIN_BASE; }
    function unir(lista, d) { return lista.filter(function (x) { return x.id !== d.id; }).concat([d]); }

    // Si la copia es de hoy, la base manda solo lo nuevo; una vez al día, todo (así se ve lo borrado).
    // Lo pendiente de subir se manda igual. La marca solo avanza si la copia quedó guardada.
    async function leer() {
        var mios = local();
        if (!supabase) return { lista: aLocal(mios), donde: 'equipo', aviso: 'Sin base de datos: los descuentos quedan en este equipo.' };
        try {
            var dia = hoy(), marca = leerMarca(), p = planDelta(marca, USUARIO, dia, mios);
            var filas = await porPartes(async function (a, b) {
                var q = supabase.from('descuentos').select('*').order('actualizado').order('id').range(a, b);
                if (!p.completo) q = q.gte('actualizado', p.desde);
                var res = await q;
                if (res.error) throw res.error;
                return res.data;
            });
            var llegaron = filas.map(deFila);
            var ap = aplicarDelta(mios, llegaron, p.completo, marca, USUARIO, dia, 'id');
            var base = ap.filas, deBase = {}, aviso = '';
            llegaron.forEach(function (d) { deBase[d.id] = d; });
            // Lo corregido sin señal manda sobre lo de la base, salvo que otra persona lo haya cambiado después
            var faltan = mios.filter(function (d) {
                if (!d.pendiente) return false;
                var b = deBase[d.id];
                // visto: la hora de la base cuando se abrió. Compararla no depende del reloj de este equipo
                if (!b || (d.visto ? Date.parse(b.actualizado) === Date.parse(d.visto) : !(Date.parse(b.actualizado) > Date.parse(d.actualizado)))) return true;
                aviso = CAMBIO_OTRO;
                return false;
            });
            if (faltan.length) {
                var sub = await supabase.from('descuentos').upsert(faltan.map(aFila), { onConflict: 'id' });
                faltan.forEach(function (d) { var c = Object.assign({}, d); if (!sub.error) { delete c.pendiente; delete c.visto; } base = unir(base, c); });
                if (sub.error) aviso = motivo(sub.error);
            }
            pudoGuardar = true;
            var lista = aLocal(base);
            guardarMarca(pudoGuardar ? ap.marca : null);
            return { lista: lista, donde: 'base', aviso: aviso };
        } catch (e) { return { lista: aLocal(mios), donde: 'equipo', aviso: motivo(e) }; }
    }
    async function guardar(d) {
        var fila = aFila(d), copia = Object.assign(deFila(fila), { creado: d.creado || new Date().toISOString() });
        var antes = local().find(function (x) { return x.id === d.id; });
        var visto = antes && (antes.pendiente ? antes.visto : antes.actualizado);
        if (visto) copia.visto = visto;
        if (supabase) {
            try {
                var res = await supabase.from('descuentos').upsert(fila, { onConflict: 'id' }).select().single();
                if (!res.error) return { lista: aLocal(unir(local(), deFila(res.data))), donde: 'base', aviso: '' };
                return { lista: aLocal(unir(local(), Object.assign(copia, { pendiente: true }))), donde: 'equipo', aviso: motivo(res.error) };
            } catch (e) { return { lista: aLocal(unir(local(), Object.assign(copia, { pendiente: true }))), donde: 'equipo', aviso: SIN_BASE }; }
        }
        delete copia.visto;
        return { lista: aLocal(unir(local(), copia)), donde: 'equipo', aviso: '' };
    }
    async function borrar(id) {
        var resto = local().filter(function (x) { return x.id !== id; });
        if (supabase) {
            var como = '';
            try { como = await borrarFila(supabase, 'descuentos', id); }
            catch (e) { if (!faltaTabla(e)) throw new Error('No se pudo borrar en la base: ' + e.message); }
            if (como === 'ajeno') throw new Error('Lo creó otra persona: solo ella o un administrador lo pueden borrar.');
        }
        return { lista: aLocal(resto), donde: supabase ? 'base' : 'equipo', aviso: '' };
    }
    return { leer: leer, guardar: guardar, borrar: borrar };
}
