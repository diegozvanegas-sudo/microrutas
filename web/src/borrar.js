// Borrar una fila y comprobar que de verdad se borró. Cuando los permisos no dejan borrar algo de otra persona, la base
// no da error: responde que borró cero filas. -> 'borrado' (o ya no estaba) · 'ajeno' (sigue ahí). Si la base falla, lanza el error.
function fallo(e) { return Object.assign(new Error(e.message || String(e)), { code: e.code }); }
// alBorrar(fila): recibe la fila completa que se borró, para «↶ Deshacer» (deshacer.js) con reponerFila
export async function borrarFila(supabase, tabla, id, alBorrar) {
    var res = await supabase.from(tabla).delete().eq('id', id).select(alBorrar ? '*' : 'id');
    if (res.error) throw fallo(res.error);
    if (res.data && res.data.length) { if (alBorrar) alBorrar(res.data[0]); return 'borrado'; }
    var ver = await supabase.from(tabla).select('id').eq('id', id);
    if (ver.error) throw fallo(ver.error);
    return ver.data && ver.data.length ? 'ajeno' : 'borrado';
}
// Vuelve a guardar una fila recién borrada, con su mismo id y su fecha -> la fila de la base
export async function reponerFila(supabase, tabla, fila) {
    var res = await supabase.from(tabla).insert(fila).select().single();
    if (res.error) throw fallo(res.error);
    return res.data;
}
