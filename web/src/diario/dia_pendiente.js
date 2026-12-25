// Informe diario: qué queda cuando este equipo tiene algo sin subir y la base trae el mismo día.
//   local: lo de este equipo · pendiente: tiene cambios sin subir · base: { actividades, actualizado } o null
//   visto: «actualizado» de la última versión de la base que este equipo mostró ('' si nunca la vio)
//   -> { actividades, subir }
// Lo escrito aquí manda. Si la base tiene una versión que este equipo no había visto (otro equipo la cambió, o aquí se
// empezó a escribir sin señal), se juntan las dos: nada escrito se pierde. No depende del reloj del celular.
export function resolverDia(local, pendiente, base, visto) {
    var deBase = (base && base.actividades) || [];
    if (!pendiente) return { actividades: deBase.slice(), subir: false };
    var mias = (local || []).slice();
    if (base && Date.parse(base.actualizado) !== Date.parse(visto || '')) {
        mias = deBase.concat(mias.filter(function (a) { return deBase.indexOf(a) < 0; }));
    }
    return { actividades: mias, subir: true };
}
