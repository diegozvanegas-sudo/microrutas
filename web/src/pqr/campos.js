// Qué queda en cada campo cuando cambia el texto de la queja (PQR). Sin nada de la página, para probarlo con npm test.
//
//   camposDe(leido, actuales, automaticos, { guardado, escribiendo }) -> { valores, automaticos }
//
// Lo que se llenó solo sigue al texto; lo escrito a mano y lo ya guardado nunca se pisa ni se borra.
// guardado: el PQR ya está en la base. escribiendo: se está corrigiendo la queja a mano (no llegó una foto ni un texto pegado).
export var CAMPOS_LEIDOS = ['id', 'fecha', 'nombre', 'telefono', 'direccion', 'barrio'];

export function camposDe(leido, actuales, automaticos, op) {
    leido = leido || {}; actuales = actuales || {}; automaticos = automaticos || {}; op = op || {};
    var valores = {}, autos = {};
    // Una queja corta («El andén sucio») parece un nombre: solo se toma si el texto trae otro dato del ciudadano
    var hayDatos = !!(leido.id || leido.telefono || leido.direccion || leido.fecha);
    CAMPOS_LEIDOS.forEach(function (k) {
        var actual = String(actuales[k] || ''), nuevo = String(leido[k] || ''), auto = automaticos[k];
        if (k === 'nombre' && !hayDatos) nuevo = '';
        var esAuto = !!auto && auto === actual;
        var cambia = op.guardado && op.escribiendo ? false : !actual.trim() || esAuto;
        valores[k] = cambia ? nuevo : actual;
        if (cambia && nuevo) autos[k] = nuevo;
        else if (!cambia && esAuto) autos[k] = auto;
    });
    return { valores: valores, automaticos: autos };
}
