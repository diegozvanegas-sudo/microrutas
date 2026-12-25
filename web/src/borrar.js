// Borrar una fila y comprobar que de verdad se borró. Cuando los permisos no dejan borrar algo de otra persona, la base
// no da error: responde que borró cero filas. -> 'borrado' (o ya no estaba) · 'ajeno' (sigue ahí). Si la base falla, lanza el error.
function fallo(e) { return Object.assign(new Error(e.message || String(e)), { code: e.code }); }
export async function borrarFila(supabase, tabla, id) {
    var res = await supabase.from(tabla).delete().eq('id', id).select('id');
    if (res.error) throw fallo(res.error);
    if (res.data && res.data.length) return 'borrado';
    var ver = await supabase.from(tabla).select('id').eq('id', id);
    if (ver.error) throw fallo(ver.error);
    return ver.data && ver.data.length ? 'ajeno' : 'borrado';
}
