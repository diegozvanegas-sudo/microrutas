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
// Al guardar se juntó lo de la base con lo enviado, pero mientras tanto se pudo seguir escribiendo: a lo que hay ahora
// solo se le suma, arriba, lo que venía de la base. Nada de lo escrito se reemplaza.
export function sumarDeBase(actuales, enviada, mezclada) {
    var ya = actuales.map(function (a) { return a.trim(); });
    var traidas = mezclada.filter(function (a) { return enviada.indexOf(a) < 0 && ya.indexOf(a.trim()) < 0; });
    return traidas.concat(actuales);
}
