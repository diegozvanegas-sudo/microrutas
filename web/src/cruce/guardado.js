// Dónde quedan los reportes de ejecución: en la base (tabla «reportes_ejecucion», migración 0022), compartidos por todo el
// equipo, y siempre una copia en este equipo. Si la tabla todavía no existe o no hay señal, sirve con la copia del equipo
// y lo dice; cuando vuelve la base, lo que estaba solo en el equipo se sube.
//
//   var g = crearGuardado(supabase, almacen);
//   g.leer()            -> { reportes, donde: 'base' | 'equipo', aviso }
//   g.guardar(nuevos)   -> { reportes, donde, aviso }
//   g.borrar(reporte)   -> { reportes, donde, aviso }
import { unirReportes, claveReporte } from './cruce.js';
import { porPartes } from '../delta.js';

var CLAVE = 'cruce_reportes';
export var SIN_TABLA = 'Los reportes se guardan solo en este equipo: falta aplicar la migración 0022_reportes_ejecucion.sql en Supabase para verlos también en el celular y el computador.';
export var CAMBIO_OTRO = 'Otra persona cambió después un reporte que usted corrigió sin señal: quedó el de ella. Revíselo.';
export var SIN_BASE = 'Sin conexión con la base: los reportes quedan en este equipo y se suben cuando vuelva.';

export var NO_BORRADO = 'No se quitó: no se pudo borrar en la base. Revise la conexión y vuelva a intentar.';
// Nunca llegó a la base: se puede quitar aunque no haya señal
function soloAqui(r) { return !!r.pendiente && !r.enBase; }

function faltaTabla(e) { return !!e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|could not find the table/i.test(e.message || '')); }
// actualizado lo pone este equipo: la ficha del mapa baja solo lo que cambió. Si no se escribe, un reporte corregido
// se queda con la hora en que se creó y el mapa no lo ve hasta el día siguiente.
function aFila(r) { return { fecha: r.fecha, cuadrilla: r.cuad, items: r.items, texto: r.texto || '', actualizado: new Date().toISOString() }; }
function deFila(f) { return { fecha: f.fecha, cuad: String(f.cuadrilla), items: f.items || [], texto: f.texto || '' }; }

// Todos los reportes de la base, del más viejo al más nuevo (Supabase entrega 1.000 por vez). Si la base responde un error, lo lanza
export function leerReportesBase(supabase, columnas) {
    return porPartes(async function (a, b) {
        var r = await supabase.from('reportes_ejecucion').select(columnas).order('fecha').order('cuadrilla').range(a, b);
        if (r.error) throw r.error;
        return r.data;
    });
}

export function crearGuardado(supabase, almacen) {
    almacen = almacen || (typeof localStorage !== 'undefined' ? localStorage : null);
    function local() { try { return JSON.parse(almacen.getItem(CLAVE)) || []; } catch (e) { return []; } }
    function aLocal(lista) { try { almacen.setItem(CLAVE, JSON.stringify(lista)); } catch (e) { /* sin espacio: queda en la base */ } return lista; }
    function motivo(error) { return faltaTabla(error) ? SIN_TABLA : SIN_BASE; }

    async function leer() {
        var mios = local();
        if (!supabase) return { reportes: mios, donde: 'equipo', aviso: 'Sin base de datos: los reportes quedan en este equipo.' };
        try {
            var filas = await leerReportesBase(supabase, 'fecha, cuadrilla, items, texto, actualizado'), base = filas.map(deFila), hora = {}, aviso = '';
            filas.forEach(function (f) { hora[claveReporte(deFila(f))] = f.actualizado; });
            // Lo que se pegó o corrigió sin señal se sube ahora, salvo que otra persona haya cambiado ese reporte después
            var faltan = mios.filter(function (r) {
                if (!r.pendiente) return false;
                if (!(Date.parse(hora[claveReporte(r)]) > Date.parse(r.cambiado))) return true;
                aviso = CAMBIO_OTRO;
                return false;
            });
            if (faltan.length) {
                var sub = await supabase.from('reportes_ejecucion').upsert(faltan.map(aFila), { onConflict: 'fecha,cuadrilla' });
                base = unirReportes(base, sub.error ? faltan : faltan.map(function (r) { var c = Object.assign({}, r); delete c.pendiente; delete c.cambiado; delete c.enBase; return c; }));
                if (sub.error) aviso = motivo(sub.error);
            }
            return { reportes: aLocal(base), donde: 'base', aviso: aviso };
        } catch (e) { return { reportes: mios, donde: 'equipo', aviso: motivo(e) }; }
    }
    async function guardar(nuevos) {
        // enBase: la corrección de un reporte que ya está en la base (no es «solo de este equipo»)
        var antes = {};
        local().forEach(function (r) { if (!r.pendiente || r.enBase) antes[claveReporte(r)] = true; });
        var conMarca = nuevos.map(function (r) {
            return Object.assign({}, r, { pendiente: true, cambiado: new Date().toISOString() }, antes[claveReporte(r)] ? { enBase: true } : null);
        });
        if (supabase) {
            try {
                var res = await supabase.from('reportes_ejecucion').upsert(nuevos.map(aFila), { onConflict: 'fecha,cuadrilla' });
                if (!res.error) return { reportes: aLocal(unirReportes(local(), nuevos)), donde: 'base', aviso: '' };
                return { reportes: aLocal(unirReportes(local(), conMarca)), donde: 'equipo', aviso: motivo(res.error) };
            } catch (e) { return { reportes: aLocal(unirReportes(local(), conMarca)), donde: 'equipo', aviso: SIN_BASE }; }
        }
        return { reportes: aLocal(unirReportes(local(), conMarca)), donde: 'equipo', aviso: '' };
    }
    async function borrar(r) {
        var k = claveReporte(r), aviso = '', donde = supabase ? 'base' : 'equipo';
        if (supabase) {
            try {
                var res = await supabase.from('reportes_ejecucion').delete().eq('fecha', r.fecha).eq('cuadrilla', r.cuad).select('fecha');
                // Sin la tabla nada llegó a la base: se quita de aquí
                if (res.error && faltaTabla(res.error)) { donde = 'equipo'; aviso = SIN_TABLA; }
                else if (res.error) { if (!soloAqui(r)) throw new Error(NO_BORRADO); donde = 'equipo'; aviso = motivo(res.error); }
                else if (!res.data.length && !r.pendiente) throw new Error('Ese reporte lo cargó otra persona: solo ella o un administrador lo pueden borrar.');
            } catch (e) {
                if (/otra persona/.test(e.message)) throw e;
                if (!soloAqui(r)) throw new Error(NO_BORRADO);
                donde = 'equipo'; aviso = SIN_BASE;
            }
        }
        return { reportes: aLocal(local().filter(function (x) { return claveReporte(x) !== k; })), donde: donde, aviso: aviso };
    }
    return { leer: leer, guardar: guardar, borrar: borrar };
}
