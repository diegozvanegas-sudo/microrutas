// 🚴 Ciclovía de la Avenida El Poblado (domingos y festivos), para la guía dominical y su vista en el mapa.
// Horario, extremos y distancia: PDF del INDER «Horarios y trayectos Ciclovías 2025» (enlazado por medellin.travel en octubre
// de 2026). Trazado: OpenStreetMap (ODbL), relación 15765416, bajado el 27/12/2026: 53 puntos, norte → sur, la calzada que se cierra.
export var CICLOVIA = {
    nombre: 'Ciclovía Avenida El Poblado', desde: 'Premium Plaza', hasta: 'La Frontera', horario: '7:00 a. m. a 1:00 p. m.', km: '5,3',
    calzada: 'La que va de norte a sur',
    g: [-75569887,6229844,117,-673,69,-772,414,-1381,37,-265,-40,-3357,-43,-751,-14,-150,-80,-333,-29,-275,-49,-1756,-308,-1438,-133,-858,-43,-469,-37,-942,-15,-3658,-21,-518,-36,-327,-62,-267,-149,-473,-956,-2558,-65,-251,-111,-855,-156,-695,-51,-350,12,-264,186,-1021,-7,-255,-55,-341,-280,-1155,-648,-1975,-122,-256,-993,-1732,-943,-1802,-125,-331,-242,-1007,-114,-295,-194,-288,-242,-252,-660,-610,-143,-162,-123,-191,-63,-147,-38,-115,-17,-146,-8,-356,88,-1070,-16,-248,-59,-338,-307,-830,-1148,-3795,-1338,-3283,-259,-434]
};
// Días en que el INDER avisó que no hay ciclovía (22/12/2026). Se agregan aquí cuando avise otros
export var SIN_CICLOVIA = ['2026-12-25', '2027-01-01'];
// Lo que se dice en la guía para ese día
export function textoCiclovia(dia) {
    return SIN_CICLOVIA.indexOf(dia) !== -1 ? '⚠ Ese día no hay ciclovía, según el INDER.'
        : 'De ' + CICLOVIA.desde + ' a ' + CICLOVIA.hasta + ' (' + CICLOVIA.km + ' km). El INDER la tiene de ' + CICLOVIA.horario;
}
