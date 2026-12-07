// Antes de responder un PQR: que la respuesta no salga con espacios sin llenar («[fecha del corte]», «[ID]»…) ni con
// fechas imposibles. Solo lee; la pantalla decide qué bloquea (errores) y qué solo avisa (avisos).
//
//   revisarRespuesta(d, propuestas, respuesta, hoy) -> { errores: [{ campo, texto }], avisos: [{ campo, texto }] }
//     d: datos() de la pantalla; propuestas: armarRespuestas(d); respuesta: el texto final; hoy: aaaa-mm-dd
//     campo: id del cuadro que hay que llenar (para marcarlo y llevar el cursor)

// Espacios que dejan las plantillas cuando falta el dato → qué cuadro llenar
export var HUECOS = {
    '[fecha del corte]': { campo: 'v-corte', texto: 'Falta la FECHA DEL CORTE: la respuesta dice cuándo se cortó.' },
    '[fecha de la visita]': { campo: 'v-visita', texto: 'Falta la FECHA DE LA VISITA.' },
    '[ID]': { campo: 'f-id', texto: 'Falta el ID (radicado) del PQR.' },
};
// Cualquier texto entre corchetes es un espacio sin llenar ([fecha], [nombre], [dirección]…)
var CORCHETES = /\[[^\]\n]{1,60}\]/g;

export function huecosDe(texto) { return String(texto || '').match(CORCHETES) || []; }

function dias(a, b) { return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5); }
var FECHA = /^\d{4}-\d\d-\d\d$/;

export function revisarRespuesta(d, propuestas, respuesta, hoy) {
    d = d || {};
    var errores = [], avisos = [], vistos = {};
    function error(campo, texto) { if (!vistos[texto]) { vistos[texto] = 1; errores.push({ campo: campo, texto: texto }); } }
    function aviso(campo, texto) { if (!vistos[texto]) { vistos[texto] = 1; avisos.push({ campo: campo, texto: texto }); } }

    if (!String(d.id || '').replace(/\D/g, '')) error('f-id', HUECOS['[ID]'].texto);
    // Lo que la plantilla de este resultado necesita: si una propuesta deja el espacio, el dato falta (aunque la respuesta
    // final se haya escrito a mano)
    (propuestas || []).forEach(function (p) {
        huecosDe(p.texto).forEach(function (h) { if (HUECOS[h]) error(HUECOS[h].campo, HUECOS[h].texto); });
    });
    var texto = String(respuesta || '').trim();
    if (!texto) error('respuesta', 'Falta la respuesta final: toque «Usar esta» en una propuesta.');
    huecosDe(texto).forEach(function (h) {
        if (HUECOS[h]) error(HUECOS[h].campo, HUECOS[h].texto);
        error('respuesta', 'La respuesta final tiene un espacio sin llenar: ' + h + '. Llene el dato arriba y vuelva a tocar «Usar esta», o corríjalo a mano.');
    });

    // Fechas que no pueden ser
    var nombres = { fechaCorte: ['v-corte', 'FECHA DEL CORTE'], fechaVisita: ['v-visita', 'FECHA DE LA VISITA'], fechaCorregido: ['v-corregido', 'SE CORRIGIÓ / SE PAGÓ EL'] };
    if (FECHA.test(hoy || '')) Object.keys(nombres).forEach(function (k) {
        if (FECHA.test(d[k] || '') && d[k] > hoy) error(nombres[k][0], 'La ' + nombres[k][1] + ' (' + d[k] + ') es posterior a hoy: revísela.');
    });
    // «Ya estaba ejecutado»: el corte fue antes de la visita (o ese día)
    if (d.resultado === 'ejecutado' && FECHA.test(d.fechaCorte || '') && FECHA.test(d.fechaVisita || '') && d.fechaCorte > d.fechaVisita)
        error('v-corte', 'La FECHA DEL CORTE es posterior a la visita, pero el resultado dice «Ya estaba ejecutado»: revise la fecha o el resultado.');
    // Contra la fecha del PQR (d.fechaPqr, la de la queja): «Ya estaba ejecutado» = cortado antes de la queja (o ese día);
    // si se cortó después, el resultado es «Se ejecutó después de la queja». Y la visita no puede ser anterior a la queja
    if (FECHA.test(d.fechaPqr || '')) {
        if (d.resultado === 'ejecutado' && FECHA.test(d.fechaCorte || '') && d.fechaCorte > d.fechaPqr)
            error('v-corte', 'La FECHA DEL CORTE (' + d.fechaCorte + ') es posterior a la fecha del PQR (' + d.fechaPqr + '), pero el resultado dice «Ya estaba ejecutado»: si se cortó después de la queja, elija «Se ejecutó después de la queja»; si no, corrija la fecha.');
        if (FECHA.test(d.fechaVisita || '') && d.fechaVisita < d.fechaPqr)
            error('v-visita', 'La FECHA DE LA VISITA (' + d.fechaVisita + ') es anterior a la fecha del PQR (' + d.fechaPqr + '): la visita es por la queja, revise las dos fechas.');
    }
    // Avisos (no bloquean): un corte muy viejo suele ser un error de año o de mes
    if (FECHA.test(d.fechaCorte || '') && FECHA.test(d.fechaVisita || '') && dias(d.fechaCorte, d.fechaVisita) > 45)
        aviso('v-corte', 'La FECHA DEL CORTE es de más de 45 días antes de la visita: confirme que el año y el mes estén bien.');
    if (!String(d.direccion || '').trim() && d.resultado !== 'sindireccion') aviso('f-direccion', 'Sin DIRECCIÓN: la respuesta dirá «la dirección de su solicitud».');
    return { errores: errores, avisos: avisos };
}
